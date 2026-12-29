// VPN Finder Mini App two-way support inbox.
// All reads and writes are server-side after Telegram initData verification.
const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const OWNER_TELEGRAM_ID = "7838131644";
const LEGACY_PROVIDER_CHAT_ID = 1932110514;
const encoder = new TextEncoder();
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}
function hex(buffer: ArrayBuffer) {
  return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function equal(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function hmac(keyBytes: Uint8Array, message: string) {
  const keyData = new ArrayBuffer(keyBytes.byteLength);
  new Uint8Array(keyData).set(keyBytes);
  const key = await crypto.subtle.importKey("raw", keyData, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", key, encoder.encode(message));
}
async function verifyInitData(raw: string): Promise<Record<string, string> | null> {
  if (!raw || raw.length > 16_384 || !BOT_TOKEN) return null;
  const params = new URLSearchParams(raw);
  const values: Record<string, string> = {};
  for (const [key, value] of params.entries()) {
    if (Object.prototype.hasOwnProperty.call(values, key)) return null;
    values[key] = value;
  }
  const hash = values.hash ?? "";
  const authDate = Number(values.auth_date);
  const now = Math.floor(Date.now() / 1000);
  if (!/^[a-f0-9]{64}$/i.test(hash) || !Number.isSafeInteger(authDate) ||
      authDate > now + 60 || now - authDate > 86_400) return null;
  const check = Object.keys(values).filter(k => k !== "hash").sort().map(k => `${k}=${values[k]}`).join("\n");
  const secret = await hmac(encoder.encode("WebAppData"), BOT_TOKEN);
  const expected = hex(await hmac(new Uint8Array(secret), check));
  return equal(expected, hash.toLowerCase()) ? values : null;
}
function getCredentials(): { key: string; authorization?: string } | null {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (typeof keys.default === "string" && keys.default) return { key: keys.default };
  } catch {}
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return legacy ? { key: legacy, authorization: `Bearer ${legacy}` } : null;
}
async function rest(path: string, init: RequestInit = {}) {
  const credentials = getCredentials();
  if (!credentials || !SUPABASE_URL) throw new Error("Database credentials unavailable");
  return await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: credentials.key,
      ...(credentials.authorization ? { Authorization: credentials.authorization } : {}),
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}
function safeString(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function getUser(data: Record<string, string>) {
  try {
    const user = JSON.parse(data.user ?? "");
    return Number.isSafeInteger(user.id) && user.id > 0 ? user : null;
  } catch { return null; }
}
async function getThreadByUser(telegramId: number) {
  const response = await rest(`support_threads?select=*&telegram_id=eq.${telegramId}&limit=1`);
  if (!response.ok) throw new Error("Thread lookup failed");
  const rows = await response.json();
  return rows[0] ?? null;
}
async function getMessages(threadId: string, telegramId: number) {
  const response = await rest(`support_messages?select=id,sender,body,created_at,deleted_at,deleted_by&thread_id=eq.${encodeURIComponent(threadId)}&order=created_at.asc&limit=300`);
  if (!response.ok) throw new Error("Messages lookup failed");
  let messages = await response.json();
  if (!messages.length) return messages;
  const ids = messages.map((message: any) => message.id).join(",");
  const [reactionsResponse, hiddenResponse] = await Promise.all([
    rest(`support_message_reactions?select=message_id,telegram_id,reaction&message_id=in.(${ids})`),
    rest(`support_message_hidden?select=message_id&telegram_id=eq.${telegramId}&message_id=in.(${ids})`)
  ]);
  // Ancillary reactions/personal-hide lookups must never make the entire
  // conversation disappear if their endpoint is temporarily unavailable.
  const hiddenIds = hiddenResponse.ok
    ? new Set((await hiddenResponse.json()).map((row: any) => row.message_id))
    : new Set<string>();
  messages = messages.filter((message: any) => !hiddenIds.has(message.id));
  const byMessage = new Map<string, any>();
  const reactionRows = reactionsResponse.ok ? await reactionsResponse.json() : [];
  for (const reaction of reactionRows) {
    const entry = byMessage.get(reaction.message_id) ?? { counts: {}, mine: null };
    entry.counts[reaction.reaction] = (entry.counts[reaction.reaction] || 0) + 1;
    if (Number(reaction.telegram_id) === telegramId) entry.mine = reaction.reaction;
    byMessage.set(reaction.message_id, entry);
  }
  return messages.map((message: any) => {
    const entry = byMessage.get(message.id) ?? { counts: {}, mine: null };
    return { ...message, reactions: entry.counts, my_reaction: entry.mine };
  });
}
async function updateThread(threadId: string, values: Record<string, unknown>) {
  const response = await rest(`support_threads?id=eq.${encodeURIComponent(threadId)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify(values),
  });
  if (!response.ok) throw new Error("Thread update failed");
}
async function findAuthorizedMessage(userId: number, isAdmin: boolean, threadIdValue: unknown, messageIdValue: unknown) {
  const messageId = safeString(messageIdValue, 64);
  if (!/^[0-9a-f-]{36}$/i.test(messageId)) return { error: "Invalid message" };
  let threadId = "";
  if (isAdmin) {
    threadId = safeString(threadIdValue, 64);
    if (!/^[0-9a-f-]{36}$/i.test(threadId)) return { error: "Invalid thread" };
    const threadResponse = await rest(`support_threads?select=id&id=eq.${encodeURIComponent(threadId)}&limit=1`);
    if (!threadResponse.ok) throw new Error("Thread lookup failed");
    if (!(await threadResponse.json()).length) return { error: "Thread not found" };
  } else {
    const thread = await getThreadByUser(userId);
    if (!thread) return { error: "Thread not found" };
    threadId = thread.id;
  }
  const response = await rest(`support_messages?select=id,sender,deleted_at&thread_id=eq.${encodeURIComponent(threadId)}&id=eq.${encodeURIComponent(messageId)}&limit=1`);
  if (!response.ok) throw new Error("Message lookup failed");
  const message = (await response.json())[0];
  return message ? { threadId, message } : { error: "Message not found" };
}
async function insertMessage(threadId: string, sender: "user" | "admin", body: string) {
  const response = await rest("support_messages", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ thread_id: threadId, sender, body }),
  });
  if (!response.ok) throw new Error("Message insert failed");
  const rows = await response.json();
  return rows[0];
}
async function createOrGetThread(user: Record<string, any>) {
  const telegramId = user.id as number;
  const existing = await getThreadByUser(telegramId);
  if (existing) return existing;
  const response = await rest("support_threads?on_conflict=telegram_id", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify({
      telegram_id: telegramId,
      username: safeString(user.username, 64) || null,
      first_name: safeString(user.first_name, 80) || null,
      last_name: safeString(user.last_name, 80) || null,
    }),
  });
  if (!response.ok) throw new Error("Thread create failed");
  const rows = await response.json();
  return rows[0] ?? await getThreadByUser(telegramId);
}

async function logSecurityEvent(req: Request, eventType: string, reason: string, severity = "warning") {
  try {
    const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
    const ipHash = ip && BOT_TOKEN ? hex(await hmac(encoder.encode(BOT_TOKEN), ip)) : null;
    const response = await rest("security_events", {
      method: "POST", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ event_type: eventType, severity, endpoint: "miniapp-inbox", ip_hash: ipHash, reason }),
    });
    if (!response.ok) console.warn("Security event logging unavailable", response.status);
  } catch { console.warn("Security event logging unavailable"); }
}


const RATE_LIMIT_MODE: "observe" | "enforce" = "observe";
const RATE_LIMIT_THRESHOLD = 90;
async function observeSourceRate(req: Request): Promise<boolean> {
  try {
    const source = req.headers.get("cf-connecting-ip")
      || req.headers.get("x-real-ip")
      || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      || "";
    if (!source || !BOT_TOKEN) return true;
    const sourceHash = hex(await hmac(encoder.encode(BOT_TOKEN), `vpn-finder-rate:${source}`));
    
    const response = await rest("rpc/monitoring_rate_limit_hit", {
      method: "POST",
      body: JSON.stringify({ p_endpoint: "miniapp-inbox", p_key_hash: sourceHash, p_window_seconds: 60, p_limit: RATE_LIMIT_THRESHOLD })
    });
    if (!response.ok) { console.warn("Source rate observer unavailable", response.status); return true; }
    const result = await response.json().catch(() => null);
    if (result?.over_limit === true && result?.should_alert === true) {
      await logSecurityEvent(req, "request_rate_limit_observed",
        `Source exceeded ${RATE_LIMIT_THRESHOLD} requests per 60 seconds on miniapp-inbox; observation mode, no requests blocked.`, "info");
    }
    return RATE_LIMIT_MODE === "enforce" ? result?.over_limit !== true : true;
  } catch (error) {
    console.warn("Source rate observer failed open", error instanceof Error ? error.message : "unknown");
    return true;
  }
}

async function getNotificationPreferences(telegramId: number) {
  const response = await rest(`notification_preferences?select=support_replies_enabled,news_enabled,important_enabled&telegram_id=eq.${telegramId}&limit=1`);
  if (!response.ok) throw new Error("Notification preferences lookup failed");
  const rows = await response.json();
  const row = rows[0] ?? {};
  return {
    support_replies_enabled: row.support_replies_enabled !== false,
    news_enabled: row.news_enabled !== false,
    important_enabled: row.important_enabled !== false,
  };
}
async function saveNotificationPreferences(telegramId: number, values: Record<string, boolean>) {
  const current = await getNotificationPreferences(telegramId);
  const next = { ...current, ...values };
  const response = await rest("notification_preferences?on_conflict=telegram_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({ telegram_id: telegramId, ...next, updated_at: new Date().toISOString() }),
  });
  if (!response.ok) throw new Error("Notification preferences save failed");
  return next;
}
async function sendPwaPushNotification(telegramId: number, message: string) {
  const credentials = getCredentials();
  if (!credentials || !SUPABASE_URL) return false;
  try {
    const response = await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/pwa-push`, {
      method: "POST",
      headers: {
        apikey: credentials.key,
        ...(credentials.authorization ? { Authorization: credentials.authorization } : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "send",
        telegram_id: telegramId,
        category: "support_replies_enabled",
        title: "VPN Finder",
        body: `Вам ответили в поддержке VPN Finder.\n\n${message.slice(0, 170)}`,
        navigate: "https://republic-585.github.io/vpn-finder-app/?screen=support",
      }),
    });
    const result = await response.json().catch(() => null);
    return response.ok && result?.ok === true && (result.delivered === true || result.attempted === true);
  } catch (error) {
    console.warn("PWA support notification unavailable", error instanceof Error ? error.message : "unknown");
    return false;
  }
}

async function sendSupportReplyNotification(telegramId: number, message: string) {
  if (!BOT_TOKEN) return;
  let disableNotification = false;
  try {
    const preferences = await getNotificationPreferences(telegramId);
    disableNotification = !preferences.support_replies_enabled;
  } catch {
    // If preferences cannot be read, preserve the default enabled delivery.
  }
  if (!disableNotification && await sendPwaPushNotification(telegramId, message)) return;
  try {
    const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: telegramId,
        text: `Вам ответили в поддержке VPN Finder.\\n\\n${message}`,
        disable_web_page_preview: true,
        disable_notification: disableNotification,
      }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) console.warn("Support reply Telegram notification was not delivered");
  } catch (error) {
    console.warn("Support reply Telegram notification failed", error instanceof Error ? error.message : "unknown");
  }
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  if (!(await observeSourceRate(req))) return json({ ok: false, error: "Too many requests" }, 429);
  if (!BOT_TOKEN || !SUPABASE_URL || !getCredentials()) return json({ ok: false, error: "Inbox is not configured" }, 503);
  let body: Record<string, any>;
  try { body = await req.json(); } catch { return json({ ok: false, error: "Invalid request" }, 400); }
  const data = typeof body.initData === "string" ? await verifyInitData(body.initData) : null;
  if (!data) { if (typeof body.initData === "string" && body.initData.length) await logSecurityEvent(req, "auth_invalid_initdata", "Telegram initData signature or age check failed"); return json({ ok: false, error: "Telegram authorization is invalid or expired" }, 401); }
  const user = getUser(data);
  if (!user) return json({ ok: false, error: "Invalid Telegram user" }, 401);
  const isAdmin = String(user.id) === OWNER_TELEGRAM_ID;
  const action = safeString(body.action, 40);

  try {
    // Keep the existing VPN-provider submission flow working.
    if (body.kind === "provider") {
      const fields = body.fields && typeof body.fields === "object" ? body.fields : {};
      const name = safeString(fields.serviceName, 100);
      const website = safeString(fields.website, 300);
      const description = safeString(fields.description, 1500);
      const contact = safeString(fields.contact, 150);
      let safeUrl = "";
      try { const parsed = new URL(website); if (parsed.protocol === "https:") safeUrl = parsed.href; } catch {}
      if (!name || !safeUrl || !description || !contact) return json({ ok: false, error: "Invalid provider form" }, 400);
      const text = `ЗАЯВКА НА ДОБАВЛЕНИЕ VPN\n\nService: ${name}\nWebsite: ${safeUrl}\nDescription: ${description}\nContact: ${contact}\n\nTelegram ID: ${user.id}`;
      const sent = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: LEGACY_PROVIDER_CHAT_ID, text }),
      });
      const sentResult = await sent.json().catch(() => null);
      if (!sent.ok || !sentResult?.ok) return json({ ok: false, error: "Provider delivery failed" }, 502);
      return json({ ok: true });
    }

    if (action === "notification_settings_get") {
      const preferences = await getNotificationPreferences(user.id);
      return json({ ok: true, preferences });
    }

    if (action === "notification_settings_update") {
      const allowed = ["support_replies_enabled", "news_enabled", "important_enabled"];
      const updates: Record<string, boolean> = {};
      for (const key of allowed) {
        if (Object.prototype.hasOwnProperty.call(body, key)) {
          if (typeof body[key] !== "boolean") return json({ ok: false, error: "Invalid notification preference" }, 400);
          updates[key] = body[key];
        }
      }
      if (!Object.keys(updates).length) return json({ ok: false, error: "No notification preferences supplied" }, 400);
      const preferences = await saveNotificationPreferences(user.id, updates);
      return json({ ok: true, preferences });
    }

    if (action === "unread_count") {
      if (isAdmin) {
        const response = await rest("support_threads?select=admin_unread_count&admin_unread_count=gt.0&limit=1000");
        if (!response.ok) throw new Error("Unread count lookup failed");
        const rows = await response.json();
        const count = rows.reduce((total: number, row: any) => total + Number(row.admin_unread_count || 0), 0);
        return json({ ok: true, count });
      }
      const thread = await getThreadByUser(user.id);
      const count = thread?.user_unread ? Math.max(1, Number(thread.user_unread_count || 0)) : 0;
      return json({ ok: true, count });
    }

    if (action === "list") {
      if (!isAdmin) { await logSecurityEvent(req, "admin_access_denied", "Non-owner attempted an admin-only support action"); return json({ ok: false, error: "Forbidden" }, 403); }
      const response = await rest("support_threads?select=id,telegram_id,username,first_name,last_name,last_message_at,last_sender,admin_unread,admin_unread_count,user_unread&order=last_message_at.desc&limit=100");
      if (!response.ok) throw new Error("Inbox list failed");
      const threads = await response.json();
      if (threads.length) {
        const ids = threads.map((thread: any) => thread.id).join(",");
        const messagesResponse = await rest(`support_messages?select=thread_id,sender,body,created_at,deleted_at&thread_id=in.(${ids})&order=created_at.desc&limit=100`);
        if (!messagesResponse.ok) throw new Error("Inbox preview lookup failed");
        const latestByThread = new Map<string, any>();
        for (const message of await messagesResponse.json()) {
          if (!latestByThread.has(message.thread_id)) latestByThread.set(message.thread_id, message);
        }
        for (const thread of threads) {
          const latest = latestByThread.get(thread.id) ?? null;
          thread.last_message = latest?.deleted_at ? { ...latest, body: "Сообщение удалено" } : latest;
        }
      }
      return json({ ok: true, threads });
    }

    if (action === "get") {
      let thread;
      if (isAdmin) {
        const threadId = safeString(body.thread_id, 64);
        if (!/^[0-9a-f-]{36}$/i.test(threadId)) return json({ ok: false, error: "Invalid thread" }, 400);
        const response = await rest(`support_threads?select=*&id=eq.${encodeURIComponent(threadId)}&limit=1`);
        if (!response.ok) throw new Error("Thread lookup failed");
        thread = (await response.json())[0] ?? null;
        if (!thread) return json({ ok: false, error: "Thread not found" }, 404);
        const adminReadAt = new Date().toISOString();
        await updateThread(thread.id, {
          admin_unread: false,
          admin_unread_count: 0,
          admin_last_read_at: adminReadAt,
        });
        thread.admin_last_read_at = adminReadAt;
      } else {
        thread = await getThreadByUser(user.id);
        if (!thread) return json({ ok: true, thread: null, messages: [] });
        const userReadAt = new Date().toISOString();
        await updateThread(thread.id, {
          user_unread: false,
          user_unread_count: 0,
          user_last_read_at: userReadAt,
        });
        thread.user_last_read_at = userReadAt;
      }
      let profile = null;
      if (isAdmin && thread.telegram_id) {
        const profileResponse = await rest("telegram_profiles?select=first_name,last_name,username,photo_url,profile_url&telegram_id=eq." + encodeURIComponent(thread.telegram_id) + "&limit=1");
        if (profileResponse.ok) {
          const profiles = await profileResponse.json();
          profile = profiles[0] ?? null;
        }
      }
      return json({ ok: true, thread: isAdmin ? { ...thread, profile } : thread, messages: await getMessages(thread.id, user.id) });
    }

    if (action === "delete") {
      const found = await findAuthorizedMessage(user.id, isAdmin, body.thread_id, body.message_id);
      if (found.error) return json({ ok: false, error: found.error }, found.error === "Message not found" || found.error === "Thread not found" ? 404 : 400);
      if (!isAdmin && found.message.sender !== "user") { await logSecurityEvent(req, "message_access_denied", "User attempted to delete a message not authored by them"); return json({ ok: false, error: "Forbidden" }, 403); }
      if (found.message.deleted_at) return json({ ok: false, error: "Message already deleted" }, 400);
      const response = await rest(`support_messages?id=eq.${encodeURIComponent(found.message.id)}&thread_id=eq.${encodeURIComponent(found.threadId)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ body: "Сообщение удалено", deleted_at: new Date().toISOString(), deleted_by: user.id }),
      });
      if (!response.ok) throw new Error("Message delete failed");
      return json({ ok: true });
    }

    if (action === "delete_for_me") {
      const found = await findAuthorizedMessage(user.id, isAdmin, body.thread_id, body.message_id);
      if (found.error) return json({ ok: false, error: found.error }, found.error === "Message not found" || found.error === "Thread not found" ? 404 : 400);
      if (found.message.deleted_at) return json({ ok: false, error: "Message already deleted" }, 400);
      const response = await rest("support_message_hidden?on_conflict=message_id,telegram_id", {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify({ message_id: found.message.id, telegram_id: user.id }),
      });
      if (!response.ok) throw new Error("Message hide failed");
      return json({ ok: true });
    }

    if (action === "edit") {
      const found = await findAuthorizedMessage(user.id, isAdmin, body.thread_id, body.message_id);
      if (found.error) return json({ ok: false, error: found.error }, found.error === "Message not found" || found.error === "Thread not found" ? 404 : 400);
      const expectedSender = isAdmin ? "admin" : "user";
      if (found.message.sender !== expectedSender) {
        await logSecurityEvent(req, "message_access_denied", "User attempted to edit a message not authored by them");
        return json({ ok: false, error: "Forbidden" }, 403);
      }
      if (found.message.deleted_at) return json({ ok: false, error: "Deleted messages cannot be edited" }, 400);
      const message = safeString(body.message, 3000);
      if (!message) return json({ ok: false, error: "Message is required" }, 400);
      const response = await rest(`support_messages?id=eq.${encodeURIComponent(found.message.id)}&thread_id=eq.${encodeURIComponent(found.threadId)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ body: message }),
      });
      if (!response.ok) throw new Error("Message edit failed");
      return json({ ok: true });
    }

    if (action === "react") {
      const found = await findAuthorizedMessage(user.id, isAdmin, body.thread_id, body.message_id);
      if (found.error) return json({ ok: false, error: found.error }, found.error === "Message not found" || found.error === "Thread not found" ? 404 : 400);
      if (found.message.deleted_at) return json({ ok: false, error: "Deleted messages cannot be reacted to" }, 400);
      const reaction = safeString(body.reaction, 8);
      const allowedReactions = ["👍", "❤️", "🔥", "😂", "😍", "😢", "👎", "🎉"];
      if (!allowedReactions.includes(reaction)) return json({ ok: false, error: "Invalid reaction" }, 400);
      const currentResponse = await rest(`support_message_reactions?select=id,reaction&message_id=eq.${encodeURIComponent(found.message.id)}&telegram_id=eq.${user.id}&limit=1`);
      if (!currentResponse.ok) throw new Error("Reaction lookup failed");
      const current = (await currentResponse.json())[0] ?? null;
      if (current?.reaction === reaction) {
        const removeResponse = await rest(`support_message_reactions?message_id=eq.${encodeURIComponent(found.message.id)}&telegram_id=eq.${user.id}`, {
          method: "DELETE",
          headers: { Prefer: "return=minimal" },
        });
        if (!removeResponse.ok) throw new Error("Reaction remove failed");
      } else {
        const saveResponse = await rest("support_message_reactions?on_conflict=message_id,telegram_id", {
          method: "POST",
          headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({ message_id: found.message.id, telegram_id: user.id, reaction }),
        });
        if (!saveResponse.ok) throw new Error("Reaction save failed");
      }
      return json({ ok: true });
    }

    if (action === "send") {
      if (isAdmin) return json({ ok: false, error: "Use reply for administrator messages" }, 400);
      const message = safeString(body.message, 3000);
      if (!message) return json({ ok: false, error: "Message is required" }, 400);
      const thread = await createOrGetThread(user);
      await insertMessage(thread.id, "user", message);
      await updateThread(thread.id, {
        username: safeString(user.username, 64) || null,
        first_name: safeString(user.first_name, 80) || null,
        last_name: safeString(user.last_name, 80) || null,
        updated_at: new Date().toISOString(),
        last_message_at: new Date().toISOString(),
        last_sender: "user",
        admin_unread: true,
        user_unread: false,
        user_unread_count: 0,
      });
      return json({ ok: true, thread_id: thread.id });
    }

    if (action === "reply") {
      if (!isAdmin) { await logSecurityEvent(req, "admin_access_denied", "Non-owner attempted to reply in the support inbox"); return json({ ok: false, error: "Forbidden" }, 403); }
      const threadId = safeString(body.thread_id, 64);
      const message = safeString(body.message, 3000);
      if (!/^[0-9a-f-]{36}$/i.test(threadId) || !message) return json({ ok: false, error: "Invalid message" }, 400);
      const check = await rest(`support_threads?select=id,telegram_id,user_unread,user_unread_count&id=eq.${encodeURIComponent(threadId)}&limit=1`);
      if (!check.ok) throw new Error("Thread lookup failed");
      const existingThread = (await check.json())[0];
      if (!existingThread) return json({ ok: false, error: "Thread not found" }, 404);
      await insertMessage(threadId, "admin", message);
      const nextUserUnreadCount = Math.max(existingThread.user_unread ? 1 : 0, Number(existingThread.user_unread_count || 0)) + 1;
      await updateThread(threadId, {
        updated_at: new Date().toISOString(),
        last_message_at: new Date().toISOString(),
        last_sender: "admin",
        user_unread: true,
        user_unread_count: nextUserUnreadCount,
        admin_unread: false,
      });
      await sendSupportReplyNotification(Number(existingThread.telegram_id), message);
      return json({ ok: true });
    }
    return json({ ok: false, error: "Unknown action" }, 400);
  } catch (error) {
    console.error("Mini App inbox error", error);
    await logSecurityEvent(req, "service_error", "Support inbox request failed");
    return json({ ok: false, error: "Inbox request failed" }, 502);
  }
});
