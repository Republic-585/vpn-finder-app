// VPN Finder Telegram bot webhook
// Secrets required: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET
// Optional: MINI_APP_URL (HTTPS URL of the published Telegram Mini App)

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
const MINI_APP_URL = Deno.env.get("MINI_APP_URL") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const encoder = new TextEncoder();
const MAX_AUTH_AGE_SECONDS = 24 * 60 * 60;
const ADMIN_CHAT_ID = 1932110514;
const CONTACT_PROMPT = "Напишите ваше сообщение, ответим в ближайшее время прямо тут";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-telegram-setup-key",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

async function telegram(method: string, payload: Record<string, unknown>) {
  const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) {
    console.error("Telegram API request failed", method, response.status);
    throw new Error("Telegram API request failed");
  }
  return result;
}

async function sendMessage(chatId: number, text: string, extra: Record<string, unknown> = {}) {
  await telegram("sendMessage", { chat_id: chatId, text, ...extra });
}


function getSupabaseCredentials(): { apiKey: string; authorization?: string } | null {
  try { const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"); if (typeof keys.default === "string" && keys.default) return { apiKey: keys.default }; } catch { /* legacy fallback */ }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return legacy ? { apiKey: legacy, authorization: `Bearer ${legacy}` } : null;
}
async function hmac(keyBytes: Uint8Array, message: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return await crypto.subtle.sign("HMAC", key, encoder.encode(message));
}
function toHex(buffer: ArrayBuffer): string { return [...new Uint8Array(buffer)].map(byte => byte.toString(16).padStart(2, "0")).join(""); }
async function validateInitData(raw: string): Promise<Record<string, string> | null> {
  if (!raw || raw.length > 16_384 || !BOT_TOKEN) return null;
  const params = new URLSearchParams(raw); const values: Record<string, string> = {};
  for (const [key, value] of params.entries()) { if (Object.prototype.hasOwnProperty.call(values, key)) return null; values[key] = value; }
  const receivedHash = values.hash ?? ""; if (!/^[a-f0-9]{64}$/i.test(receivedHash)) return null;
  const authDate = Number(values.auth_date); const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || authDate > now + 60 || now - authDate > MAX_AUTH_AGE_SECONDS) return null;
  const checkString = Object.keys(values).filter(key => key !== "hash").sort().map(key => `${key}=${values[key]}`).join("\n");
  const secret = await hmac(encoder.encode("WebAppData"), BOT_TOKEN);
  const expected = toHex(await hmac(new Uint8Array(secret), checkString));
  return constantTimeEqual(expected, receivedHash.toLowerCase()) ? values : null;
}
async function supabaseRequest(path: string, method = "GET", body?: unknown, prefer?: string) {
  const credentials = getSupabaseCredentials(); if (!credentials || !SUPABASE_URL) throw new Error("Supabase credentials unavailable");
  const response = await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/rest/v1/${path}`, {
    method, headers: { apikey: credentials.apiKey, ...(credentials.authorization ? { Authorization: credentials.authorization } : {}),
      "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) { console.error("Supabase request failed", method, path, response.status); throw new Error("Supabase request failed"); }
  return data;
}

async function isSupportReplyNotificationEnabled(telegramId: number): Promise<boolean> {
  try {
    const rows = await supabaseRequest(`notification_preferences?select=support_replies_enabled&telegram_id=eq.${telegramId}&limit=1`);
    return !Array.isArray(rows) || !rows.length || rows[0].support_replies_enabled !== false;
  } catch {
    return true;
  }
}
async function sendPwaPushNotification(telegramId: number, message: string, category = "support_replies_enabled") {
  const credentials = getSupabaseCredentials();
  if (!credentials || !SUPABASE_URL) return false;
  try {
    const response = await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/pwa-push`, {
      method: "POST",
      headers: {
        apikey: credentials.apiKey,
        ...(credentials.authorization ? { Authorization: credentials.authorization } : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "send",
        telegram_id: telegramId,
        category,
        title: "VPN Finder",
        body: `Вам ответили в поддержке VPN Finder.\n\n${message.slice(0, 170)}`,
        navigate: "https://republic-585.github.io/vpn-finder-app/",
      }),
    });
    const result = await response.json().catch(() => null);
    return response.ok && result?.ok === true && (result.delivered === true || result.attempted === true);
  } catch (error) {
    console.warn("PWA support notification unavailable", error instanceof Error ? error.message : "unknown");
    return false;
  }
}

async function logSecurityEvent(req: Request, eventType: string, reason: string, severity = "warning") {
  try {
    const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
    const ipHash = ip && BOT_TOKEN ? toHex(await hmac(encoder.encode(BOT_TOKEN), ip)) : null;
    await supabaseRequest("security_events", "POST", { event_type: eventType, severity, endpoint: "telegram-bot", ip_hash: ipHash, reason: reason.slice(0, 240) }, "return=minimal");
  } catch { console.warn("Security event logging unavailable"); }
}
async function logServiceFailure(req: Request, reason: string) {
  await logSecurityEvent(req, "service_error", reason, "warning");
}

async function createSupportInvoice(body: Record<string, unknown>): Promise<Response> {
  if (typeof body.initData !== "string") return json({ ok: false, error: "Telegram authorization is required" }, 400);
  const values = await validateInitData(body.initData);
  if (!values) return json({ ok: false, error: "Telegram authorization is invalid or expired" }, 401);
  let user: Record<string, unknown>;
  try { user = JSON.parse(values.user ?? ""); } catch { return json({ ok: false, error: "Telegram user data is invalid" }, 400); }
  const telegramId = user.id;
  if (typeof telegramId !== "number" || !Number.isSafeInteger(telegramId) || telegramId <= 0) return json({ ok: false, error: "Telegram user ID is invalid" }, 400);
  const amount = body.amount;
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 1 || amount > 100000) return json({ ok: false, error: "Сумма должна быть от 1 до 100 000 Stars" }, 400);
  const profile = await supabaseRequest(`telegram_profiles?select=telegram_id&telegram_id=eq.${telegramId}`);
  if (!Array.isArray(profile) || profile.length === 0) return json({ ok: false, error: "Сначала откройте профиль в VPN Finder" }, 409);
  const invoicePayload = crypto.randomUUID();
  await supabaseRequest("support_payments", "POST", { telegram_id: telegramId, amount, currency: "XTR", invoice_payload: invoicePayload, status: "pending" }, "return=minimal");
  const invoice = await telegram("createInvoiceLink", {
    title: "Друг VPN Finder", description: "Цифровой значок «Друг VPN Finder» в поддержку проекта",
    payload: invoicePayload, currency: "XTR", prices: [{ label: "Друг VPN Finder", amount }],
  });
  return json({ ok: true, invoice_url: invoice.result });
}

async function validateMusicRequest(initData: unknown): Promise<number | null> {
  if (typeof initData !== "string") return null;
  const values = await validateInitData(initData);
  if (!values) return null;
  try {
    const user = JSON.parse(values.user ?? "");
    return typeof user.id === "number" && Number.isSafeInteger(user.id) && user.id > 0 ? user.id : null;
  } catch { return null; }
}
async function signedMusicUrl(userId: number, fileId: string, kind: "audio" | "thumbnail"): Promise<string> {
  const expires = Math.floor(Date.now() / 1000) + 10 * 60;
  const payload = "profile-audio|" + userId + "|" + fileId + "|" + kind + "|" + expires;
  const signature = toHex(await hmac(encoder.encode(BOT_TOKEN), payload));
  const url = new URL(SUPABASE_URL.replace(/\/$/, "") + "/functions/v1/telegram-bot");
  url.searchParams.set("music_stream", "1");
  url.searchParams.set("uid", String(userId));
  url.searchParams.set("fid", fileId);
  url.searchParams.set("kind", kind);
  url.searchParams.set("exp", String(expires));
  url.searchParams.set("sig", signature);
  return url.toString();
}
async function getProfileAudios(body: Record<string, unknown>): Promise<Response> {
  const userId = await validateMusicRequest(body.initData);
  if (!userId) return json({ ok: false, error: "Telegram authorization is invalid or expired" }, 401);
  if (!BOT_TOKEN) return json({ ok: false, error: "Telegram bot is not configured" }, 503);
  const response = await telegram("getUserProfileAudios", { user_id: userId, offset: 0, limit: 100 });
  const result = response?.result ?? {};
  const audios = Array.isArray(result.audios) ? result.audios : [];
  const items = await Promise.all(audios.map(async (audio: Record<string, any>) => {
    const fileId = typeof audio.file_id === "string" ? audio.file_id : "";
    const size = Number(audio.file_size ?? 0);
    const thumbnailId = typeof audio.thumbnail?.file_id === "string" ? audio.thumbnail.file_id : "";
    return {
      file_unique_id: typeof audio.file_unique_id === "string" ? audio.file_unique_id : "",
      title: typeof audio.title === "string" && audio.title.trim() ? audio.title.trim() : (audio.file_name || "Без названия"),
      performer: typeof audio.performer === "string" ? audio.performer : "",
      duration: Number.isFinite(Number(audio.duration)) ? Number(audio.duration) : 0,
      file_size: size,
      mime_type: typeof audio.mime_type === "string" ? audio.mime_type : "audio/mpeg",
      playable: Boolean(fileId) && (!size || size <= 20_000_000),
      stream_url: fileId && (!size || size <= 20_000_000) ? await signedMusicUrl(userId, fileId, "audio") : "",
      thumbnail_url: thumbnailId ? await signedMusicUrl(userId, thumbnailId, "thumbnail") : "",
    };
  }));
  return json({ ok: true, total_count: Number(result.total_count ?? items.length), audios: items });
}
async function streamProfileAudio(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const userId = Number(url.searchParams.get("uid"));
  const fileId = url.searchParams.get("fid") ?? "";
  const kind = url.searchParams.get("kind") === "thumbnail" ? "thumbnail" : "audio";
  const expires = Number(url.searchParams.get("exp"));
  const signature = url.searchParams.get("sig") ?? "";
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(userId) || userId <= 0 || !fileId || fileId.length > 2048 ||
      !Number.isSafeInteger(expires) || expires < now || expires > now + 11 * 60 ||
      !/^[a-f0-9]{64}$/i.test(signature)) {
    return json({ ok: false, error: "Music link is invalid or expired" }, 403);
  }
  const payload = "profile-audio|" + userId + "|" + fileId + "|" + kind + "|" + expires;
  const expected = toHex(await hmac(encoder.encode(BOT_TOKEN), payload));
  if (!constantTimeEqual(expected, signature.toLowerCase())) return json({ ok: false, error: "Music link is invalid or expired" }, 403);
  const fileInfo = await telegram("getFile", { file_id: fileId });
  const file = fileInfo?.result;
  if (!file?.file_path) return json({ ok: false, error: "Telegram file is unavailable" }, 404);
  if (Number(file.file_size ?? 0) > 20_000_000) return json({ ok: false, error: "This track exceeds Telegram Bot API download limit" }, 413);
  const upstreamUrl = "https://api.telegram.org/file/bot" + BOT_TOKEN + "/" + file.file_path;
  const range = req.headers.get("range");
  const upstream = await fetch(upstreamUrl, {
    headers: range ? { Range: range } : {},
    signal: AbortSignal.timeout(30_000),
  });
  if (!upstream.ok && upstream.status !== 206) return json({ ok: false, error: "Telegram audio could not be loaded" }, 502);
  const headers = new Headers(corsHeaders);
  headers.set("Content-Type", kind === "thumbnail" ? (upstream.headers.get("content-type") || "image/jpeg") : (upstream.headers.get("content-type") || "audio/mpeg"));
  headers.set("Cache-Control", "private, max-age=60");
  headers.set("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");
  for (const name of ["content-length", "content-range"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set("Content-Disposition", "inline");
  return new Response(upstream.body, { status: upstream.status, headers });
}

async function answerPreCheckout(query: Record<string, any>) {
  const payload = String(query.invoice_payload ?? "");
  const rows = payload ? await supabaseRequest(`support_payments?select=telegram_id,amount,currency,status,created_at&invoice_payload=eq.${encodeURIComponent(payload)}`) : [];
  const order = Array.isArray(rows) ? rows[0] : null;
  const fresh = order && Date.now() - new Date(order.created_at).getTime() < 24 * 60 * 60 * 1000;
  const valid = Boolean(order && fresh && order.status === "pending" && Number(order.telegram_id) === Number(query.from?.id) &&
    Number(order.amount) === Number(query.total_amount) && order.currency === query.currency && query.currency === "XTR");
  await telegram("answerPreCheckoutQuery", { pre_checkout_query_id: query.id, ok: valid, ...(!valid ? { error_message: "Счёт недействителен или истёк. Создайте новый." } : {}) });
}
async function recordSuccessfulPayment(message: Record<string, any>) {
  const payment = message.successful_payment;
  if (!payment || payment.currency !== "XTR" || typeof message.from?.id !== "number") return;
  const payload = String(payment.invoice_payload ?? "");
  const rows = payload ? await supabaseRequest(`support_payments?select=id,telegram_id,amount,status&invoice_payload=eq.${encodeURIComponent(payload)}`) : [];
  const order = Array.isArray(rows) ? rows[0] : null;
  if (!order || Number(order.telegram_id) !== Number(message.from.id) || Number(order.amount) !== Number(payment.total_amount)) {
    console.error("Successful Stars payment did not match a support order"); return;
  }
  if (order.status === "paid") return;
  const updated = await supabaseRequest(`support_payments?invoice_payload=eq.${encodeURIComponent(payload)}&status=eq.pending`, "PATCH", {
    status: "paid", telegram_payment_charge_id: String(payment.telegram_payment_charge_id ?? ""),
    provider_payment_charge_id: String(payment.provider_payment_charge_id ?? ""), paid_at: new Date().toISOString(),
  }, "return=representation");
  if (!Array.isArray(updated) || updated.length === 0) return;
  await supabaseRequest(`telegram_profiles?telegram_id=eq.${Number(message.from.id)}`, "PATCH", {
    is_supporter: true, supporter_since: new Date().toISOString(),
  }, "return=minimal");
  const confirmationText = "Спасибо за поддержку VPN Finder! ⭐\\n\\nТебе присвоен значок «Друг VPN Finder». Он появится в профиле приложения.";
  const routedToPwa = await sendPwaPushNotification(Number(message.from.id), confirmationText, "important_enabled");
  await sendMessage(message.chat.id, confirmationText, { disable_notification: routedToPwa });
}

async function registerCommands() {
  await telegram("setMyCommands", {
    commands: [
      { command: "start", description: "Открыть" },
      { command: "contact", description: "Связаться" },
    ],
  });
}

async function setupWebhook(req: Request): Promise<Response> {
  if (!WEBHOOK_SECRET || !BOT_TOKEN || !SUPABASE_URL) {
    return json({ ok: false, error: "Required secrets are not configured" }, 503);
  }
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON" }, 400);
  }
  if (body.action !== "setWebhook") return json({ ok: false, error: "Unknown setup action" }, 400);

  const webhookUrl = `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/telegram-bot`;
  const webhookResult = await telegram("setWebhook", {
    url: webhookUrl,
    secret_token: WEBHOOK_SECRET,
    allowed_updates: ["message", "pre_checkout_query"],
    drop_pending_updates: false,
  });
  await registerCommands();
  return json({ ok: true, webhook: webhookResult.result, commands: "registered" });
}

async function setDefaultMiniAppMenuButton() {
  if (!MINI_APP_URL) throw new Error("MINI_APP_URL is not configured");
  const url = new URL(MINI_APP_URL);
  if (url.protocol !== "https:") throw new Error("MINI_APP_URL must use HTTPS");
  await telegram("setChatMenuButton", {
    menu_button: {
      type: "web_app",
      text: "VPN Finder",
      web_app: { url: url.toString() },
    },
  });
}

const menuButtonSetup = (async () => {
  if (WEBHOOK_SECRET && SUPABASE_URL) {
    await telegram("setWebhook", {
      url: `${SUPABASE_URL}/functions/v1/telegram-bot`,
      secret_token: WEBHOOK_SECRET,
      allowed_updates: ["message", "pre_checkout_query"],
      drop_pending_updates: false,
    });
  }
  await registerCommands();
  try { await setDefaultMiniAppMenuButton(); } catch (error) {
    console.error("Telegram menu button setup failed", error instanceof Error ? error.message : "unknown error");
  }
  const current = await telegram("getChatMenuButton", {});
  return current.result;
})().catch((error) => {
  console.error("Telegram bot setup failed", error instanceof Error ? error.message : "unknown error");
  return null;
});

function displayName(user: Record<string, any>): string {
  return [user.first_name, user.last_name].filter(Boolean).join(" ") || "Без имени";
}


const RATE_LIMIT_MODE: "observe" | "enforce" = "observe";
const RATE_LIMIT_THRESHOLD = 300;
async function observeSourceRate(req: Request): Promise<boolean> {
  try {
    const source = req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
    if (!source || !BOT_TOKEN) return true;
    const sourceHash = toHex(await hmac(encoder.encode(BOT_TOKEN), `vpn-finder-rate:${source}`));
    const result = await supabaseRequest("rpc/monitoring_rate_limit_hit", "POST", {
      p_endpoint: "telegram-bot", p_key_hash: sourceHash, p_window_seconds: 60, p_limit: RATE_LIMIT_THRESHOLD
    });
    if (result?.over_limit === true && result?.should_alert === true) {
      await logSecurityEvent(req, "request_rate_limit_observed",
        `Source exceeded ${RATE_LIMIT_THRESHOLD} requests per 60 seconds on telegram-bot; observation mode, no requests blocked.`, "info");
    }
    return RATE_LIMIT_MODE === "enforce" ? result?.over_limit !== true : true;
  } catch (error) {
    console.warn("Source rate observer failed open", error instanceof Error ? error.message : "unknown");
    return true;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (req.method === "GET" && new URL(req.url).searchParams.get("music_stream") === "1") {
    try { return await streamProfileAudio(req); }
    catch (error) {
      console.error("Telegram profile audio stream failed", error instanceof Error ? error.message : "unknown error");
      return json({ ok: false, error: "Не удалось воспроизвести музыку Telegram" }, 502);
    }
  }

  if (req.method === "GET") {
    const menuButton = await menuButtonSetup;
    return json({ ok: true, service: "vpn-finder-telegram-bot", menu_button: menuButton });
  }

  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  if (!(await observeSourceRate(req))) return json({ ok: false, error: "Too many requests" }, 429);
  if (!BOT_TOKEN) return json({ ok: false, error: "Bot token is not configured" }, 503);
  if (!WEBHOOK_SECRET) return json({ ok: false, error: "Webhook secret is not configured" }, 503);

  let incomingBody: Record<string, unknown> | null = null;
  if (req.headers.get("content-type")?.includes("application/json")) {
    try { incomingBody = await req.clone().json(); } catch { incomingBody = null; }
  }
  if (incomingBody?.action === "getProfileAudios") {
    try { return await getProfileAudios(incomingBody); }
    catch (error) {
      console.error("Telegram profile audio lookup failed", error instanceof Error ? error.message : "unknown error");
      return json({ ok: false, error: "Не удалось получить музыку профиля Telegram" }, 502);
    }
  }

  if (incomingBody?.action === "createSupportInvoice") {
    try { return await createSupportInvoice(incomingBody); }
    catch { await logServiceFailure(req, "Support invoice creation failed"); return json({ ok: false, error: "Не удалось создать счёт. Попробуйте ещё раз." }, 502); }
  }

  const setupKey = req.headers.get("x-telegram-setup-key") ?? "";
  if (constantTimeEqual(setupKey, WEBHOOK_SECRET)) {
    try {
      return await setupWebhook(req);
    } catch {
      await logServiceFailure(req, "Telegram webhook setup failed");
      return json({ ok: false, error: "Webhook setup failed; check Telegram bot configuration" }, 502);
    }
  }

  const suppliedSecret = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!constantTimeEqual(suppliedSecret, WEBHOOK_SECRET)) {
    await logSecurityEvent(req, "webhook_invalid_secret", "Telegram webhook secret header validation failed");
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  let update: Record<string, any>;
  try {
    update = await req.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON" }, 400);
  }

  if (update.pre_checkout_query) {
    try { await answerPreCheckout(update.pre_checkout_query); return json({ ok: true, pre_checkout_answered: true }); }
    catch { await logServiceFailure(req, "Pre-checkout payment validation failed"); return json({ ok: false, error: "Could not validate payment" }, 502); }
  }
  const message = update.message;
  if (!message?.chat?.id || typeof message.chat.id !== "number") return json({ ok: true, ignored: true });
  if (message.chat.type !== "private") return json({ ok: true, ignored: true });

  if (message.successful_payment) {
    try { await recordSuccessfulPayment(message); return json({ ok: true, payment_recorded: true }); }
    catch { await logServiceFailure(req, "Successful Stars payment processing failed"); return json({ ok: false, error: "Could not record payment" }, 502); }
  }
  const text = typeof message.text === "string" ? message.text.trim() : "";
  const command = text.split(/\s+/)[0].split("@")[0].toLowerCase();

  try {
    // Admin replies directly to the forwarded user's message; the reply is relayed by the bot.
    if (
      message.chat.id === ADMIN_CHAT_ID &&
      message.reply_to_message?.forward_origin?.type === "user" &&
      typeof message.reply_to_message.forward_origin.sender_user?.id === "number"
    ) {
      const recipientId = message.reply_to_message.forward_origin.sender_user.id;
      if (text) {
        const notificationsEnabled = await isSupportReplyNotificationEnabled(recipientId);
        const routedToPwa = notificationsEnabled ? await sendPwaPushNotification(recipientId, text) : false;
        await sendMessage(recipientId, text, { disable_notification: !notificationsEnabled || routedToPwa });
        await sendMessage(ADMIN_CHAT_ID, routedToPwa ? "Ответ отправлен пользователю. Push направлен через Finder." : "Ответ отправлен пользователю.");
      } else {
        await sendMessage(ADMIN_CHAT_ID, "Пока можно отправлять ответы только текстом.");
      }
      return json({ ok: true, relayed: true });
    }

    if (command === "/start") {
      const pushLink = text.match(/^\/start(?:@\w+)?\s+push_([0-9a-f]{48})$/i);
      if (pushLink) {
        const user = message.from ?? {};
        if (typeof user.id !== "number" || !Number.isSafeInteger(user.id) || user.id <= 0) {
          await sendMessage(message.chat.id, "Не удалось определить Telegram-аккаунт. Попробуйте ещё раз.");
          return json({ ok: true });
        }
        const now = new Date().toISOString();
        const tokenHash = toHex(await crypto.subtle.digest("SHA-256", encoder.encode(pushLink[1])));
        const profileUpdate: Record<string, unknown> = {
          telegram_id: user.id,
          first_name: typeof user.first_name === "string" ? user.first_name.slice(0, 80) : "Finder user",
          updated_at: now,
          last_seen_at: now,
        };
        if (typeof user.username === "string") profileUpdate.username = user.username.slice(0, 64);
        if (typeof user.last_name === "string") profileUpdate.last_name = user.last_name.slice(0, 80);
        if (typeof user.language_code === "string") profileUpdate.language_code = user.language_code.slice(0, 12);
        await supabaseRequest("telegram_profiles?on_conflict=telegram_id", "POST", profileUpdate, "resolution=merge-duplicates,return=minimal");
        const pending = await supabaseRequest(`web_push_link_tokens?select=token_hash&token_hash=eq.${tokenHash}&expires_at=gt.${encodeURIComponent(now)}&claimed_at=is.null&consumed_at=is.null&limit=1`);
        if (!Array.isArray(pending) || !pending.length) {
          await sendMessage(message.chat.id, "Ссылка для подключения Finder устарела. Вернитесь в приложение и создайте новую.");
          return json({ ok: true, push_link_expired: true });
        }
        const claimed = await supabaseRequest(`web_push_link_tokens?token_hash=eq.${tokenHash}&claimed_at=is.null&consumed_at=is.null`, "PATCH", {
          telegram_id: user.id,
          claimed_at: now,
        }, "return=representation");
        if (!Array.isArray(claimed) || !claimed.length) {
          await sendMessage(message.chat.id, "Не удалось подтвердить связь. Создайте новую ссылку в Finder.");
          return json({ ok: true, push_link_claim_failed: true });
        }
        await sendMessage(message.chat.id, "Finder связан с этим Telegram-аккаунтом. Вернитесь в установленное приложение Finder и снова включите уведомления.");
        return json({ ok: true, push_link_claimed: true });
      }
      try {
        await setDefaultMiniAppMenuButton();
      } catch (error) {
        console.error("Telegram menu button setup failed", error instanceof Error ? error.message : "unknown error");
      }
      await sendMessage(
        message.chat.id,
        "Добро пожаловать в VPN Finder!\n\nСобрали для вас лучшие VPN-сервисы.\n\nСравнивайте тарифы и выбирайте подходящий вариант.\n\n⤵️"
      );
      return json({ ok: true });
    }

    if (command === "/contact") {
      await sendMessage(message.chat.id, CONTACT_PROMPT, {
        reply_markup: { force_reply: true, selective: true, input_field_placeholder: "Ваше сообщение" },
      });
      return json({ ok: true });
    }

    // A user's message is accepted only as a reply to the bot's contact prompt.
    if (message.reply_to_message?.from?.is_bot && message.reply_to_message?.text === CONTACT_PROMPT) {
      const user = message.from ?? {};
      const userId = user.id;
      if (typeof userId !== "number") return json({ ok: true, ignored: true });

      await telegram("forwardMessage", {
        chat_id: ADMIN_CHAT_ID,
        from_chat_id: message.chat.id,
        message_id: message.message_id,
      });

      const username = user.username ? `@${user.username}` : "не указан";
      const profile = `tg://user?id=${userId}`;
      await sendMessage(
        ADMIN_CHAT_ID,
        `Обращение по рекламе\nИмя: ${displayName(user)}\nTelegram: ${username}\nID: ${userId}\nПрофиль: ${profile}\n\nОтветьте реплаем на пересланное сообщение — бот доставит ответ пользователю.`
      );
      await sendMessage(message.chat.id, "Сообщение отправлено. Ответ придёт сюда.");
      return json({ ok: true, contact_sent: true });
    }

    return json({ ok: true });
  } catch {
    await logServiceFailure(req, "Telegram support message delivery failed");
    return json({ ok: false, error: "Message delivery failed" }, 502);
  }
});
