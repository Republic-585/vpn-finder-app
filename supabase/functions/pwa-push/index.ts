import * as WebPush from "npm:@portable/web-push@0.1.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const APP_URL = "https://republic-585.github.io/vpn-finder-app/";
const BOT_URL = "https://t.me/vpn_view_bot";
const VAPID_SUBJECT = "https://github.com/Republic-585/vpn-finder-app";
const encoder = new TextEncoder();
const allowedOrigin = "https://republic-585.github.io";
const allowedPushHosts = new Set([
  "web.push.apple.com",
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "push.services.mozilla.com",
]);
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "content-type, apikey, authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
function getCredentials(): { key: string; authorization?: string } | null {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (typeof keys.default === "string" && keys.default) return { key: keys.default };
  } catch {}
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return legacy ? { key: legacy, authorization: `Bearer ${legacy}` } : null;
}
function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function toHex(bytes: Uint8Array) {
  return [...bytes].map(value => value.toString(16).padStart(2, "0")).join("");
}
async function sha256(value: string) {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}
function randomToken(bytes = 24) {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}
async function db(path: string, method = "GET", body?: unknown, prefer?: string) {
  const credentials = getCredentials();
  if (!credentials || !SUPABASE_URL) throw new Error("Push database is not configured");
  const response = await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: credentials.key,
      ...(credentials.authorization ? { Authorization: credentials.authorization } : {}),
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    console.error("PWA push database request failed", method, path, response.status);
    throw new Error("Push database request failed");
  }
  return result;
}
async function ensureVapidKeys() {
  const current = await db("web_push_vapid_keys?select=public_key,private_key&id=eq.true&limit=1");
  if (Array.isArray(current) && current[0]?.public_key && current[0]?.private_key) return current[0];
  const generated = await WebPush.generateVapidKeys();
  await db("web_push_vapid_keys?on_conflict=id", "POST", {
    id: true,
    public_key: generated.publicKey,
    private_key: generated.privateKey,
  }, "resolution=ignore-duplicates,return=minimal");
  const saved = await db("web_push_vapid_keys?select=public_key,private_key&id=eq.true&limit=1");
  if (!Array.isArray(saved) || !saved[0]?.public_key || !saved[0]?.private_key) {
    throw new Error("VAPID key initialization failed");
  }
  return saved[0];
}
async function getPreferences(telegramId: number) {
  const rows = await db(`notification_preferences?select=support_replies_enabled,news_enabled,important_enabled&telegram_id=eq.${telegramId}&limit=1`);
  const row = Array.isArray(rows) ? rows[0] ?? {} : {};
  return {
    support_replies_enabled: row.support_replies_enabled !== false,
    news_enabled: row.news_enabled !== false,
    important_enabled: row.important_enabled !== false,
  };
}
function isInternalRequest(req: Request) {
  const credentials = getCredentials();
  if (!credentials) return false;
  const apiKey = req.headers.get("apikey") ?? "";
  const authorization = req.headers.get("authorization") ?? "";
  return constantTimeEqual(apiKey, credentials.key) ||
    Boolean(credentials.authorization && constantTimeEqual(authorization, credentials.authorization));
}
function validPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 4096) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (allowedPushHosts.has(url.hostname) || url.hostname.endsWith(".notify.windows.com"));
  } catch {
    return false;
  }
}
function normalizeSubscription(value: any) {
  if (!value || !validPushEndpoint(value.endpoint)) return null;
  const p256dh = value.keys?.p256dh;
  const auth = value.keys?.auth;
  if (typeof p256dh !== "string" || typeof auth !== "string" || !p256dh || !auth ||
      p256dh.length > 256 || auth.length > 128) return null;
  const expiration = Number(value.expirationTime);
  return {
    endpoint: value.endpoint,
    p256dh,
    auth,
    expiration_time: Number.isFinite(expiration) && expiration > 0 ? Math.trunc(expiration) : null,
  };
}
async function getLinkRow(token: string) {
  if (!/^[0-9a-f]{48}$/i.test(token)) return null;
  const tokenHash = await sha256(token);
  const now = encodeURIComponent(new Date().toISOString());
  const rows = await db(`web_push_link_tokens?select=token_hash,telegram_id,claimed_at,consumed_at,expires_at&token_hash=eq.${tokenHash}&expires_at=gt.${now}&consumed_at=is.null&limit=1`);
  return Array.isArray(rows) ? rows[0] ?? null : null;
}
async function getManagedSubscription(token: string) {
  if (!/^[0-9a-f]{64}$/i.test(token)) return null;
  const tokenHash = await sha256(token);
  const rows = await db(`web_push_subscriptions?select=id,telegram_id,endpoint,p256dh,auth,expiration_time,manage_token_hash&manage_token_hash=eq.${tokenHash}&limit=1`);
  return Array.isArray(rows) ? rows[0] ?? null : null;
}
async function savePreferences(telegramId: number, enabled: boolean) {
  const preferences = {
    support_replies_enabled: enabled,
    news_enabled: enabled,
    important_enabled: enabled,
  };
  await db("notification_preferences?on_conflict=telegram_id", "POST", {
    telegram_id: telegramId,
    ...preferences,
    updated_at: new Date().toISOString(),
  }, "resolution=merge-duplicates,return=minimal");
  return preferences;
}
async function storeSubscription(telegramId: number, subscription: any, manageTokenHash: string) {
  const normalized = normalizeSubscription(subscription);
  if (!normalized) throw new Error("Invalid push subscription");
  const row = {
    telegram_id: telegramId,
    endpoint: normalized.endpoint,
    p256dh: normalized.p256dh,
    auth: normalized.auth,
    expiration_time: normalized.expiration_time,
    manage_token_hash: manageTokenHash,
    user_agent: (subscription.userAgent ?? "").toString().slice(0, 300) || null,
    updated_at: new Date().toISOString(),
  };
  await db("web_push_subscriptions?on_conflict=endpoint", "POST", row, "resolution=merge-duplicates,return=minimal");
  return normalized;
}
async function sendPush(body: Record<string, any>, req: Request) {
  if (!isInternalRequest(req)) return { delivered: false, reason: "forbidden" };
  const telegramId = Number(body.telegram_id);
  const category = String(body.category ?? "");
  if (!Number.isSafeInteger(telegramId) || telegramId <= 0 ||
      !["support_replies_enabled", "news_enabled", "important_enabled"].includes(category)) {
    return { delivered: false, reason: "invalid" };
  }
  const preferences = await getPreferences(telegramId);
  if (preferences[category as keyof typeof preferences] !== true) return { delivered: false, reason: "disabled" };
  const subscriptions = await db(`web_push_subscriptions?select=id,endpoint,p256dh,auth,expiration_time&telegram_id=eq.${telegramId}`);
  if (!Array.isArray(subscriptions) || !subscriptions.length) return { delivered: false, reason: "no_subscription" };
  const vapid = await ensureVapidKeys();
  const title = String(body.title ?? "Finder").slice(0, 80);
  const message = String(body.body ?? "").slice(0, 220);
  const requestedUrl = String(body.navigate ?? APP_URL);
  const navigate = requestedUrl.startsWith(APP_URL) ? requestedUrl : APP_URL;
  const payload = JSON.stringify({
    web_push: 8030,
    notification: {
      title,
      lang: "ru",
      dir: "ltr",
      body: message,
      tag: `finder-${crypto.randomUUID()}`,
      navigate,
      silent: false,
      icon: APP_URL + "assets/images/category-icons/vpn-shield.png",
      badge: APP_URL + "assets/images/category-icons/vpn-shield.png",
      app_badge: "1",
    },
  });
  let delivered = false;
  let attempted = false;
  for (const row of subscriptions) {
    try {
      const result = await WebPush.send({
        subscription: {
          endpoint: row.endpoint,
          expirationTime: row.expiration_time,
          keys: { p256dh: row.p256dh, auth: row.auth },
        },
        payload,
        vapid: {
          subject: VAPID_SUBJECT,
          publicKey: vapid.public_key,
          privateKey: vapid.private_key,
        },
        ttl: 3600,
        urgency: "high",
      });
      if (result.kind === "gone") {
        await db(`web_push_subscriptions?id=eq.${row.id}`, "DELETE");
      } else {
        delivered = true;
        attempted = true;
        await db(`web_push_subscriptions?id=eq.${row.id}`, "PATCH", {
          last_success_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, "return=minimal");
      }
    } catch (error) {
      const status = Number((error as any)?.status ?? (error as any)?.statusCode);
      if (!Number.isFinite(status) || status >= 500) attempted = true;
      console.warn("PWA push delivery failed", error instanceof Error ? error.message : "unknown");
    }
  }
  return { delivered, attempted };
}
Deno.serve(async req => {
  const origin = req.headers.get("origin");
  if (origin && origin !== allowedOrigin) return json({ ok: false, error: "Origin not allowed" }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  let body: Record<string, any>;
  try { body = await req.json(); } catch { return json({ ok: false, error: "Invalid request" }, 400); }
  const action = String(body.action ?? "");

  try {
    if (action === "config") {
      const keys = await ensureVapidKeys();
      return json({ ok: true, public_key: keys.public_key });
    }
    if (action === "create_link") {
      const token = randomToken(24);
      const tokenHash = await sha256(token);
      const now = new Date();
      await db(`web_push_link_tokens?expires_at=lt.${encodeURIComponent(now.toISOString())}`, "DELETE");
      await db("web_push_link_tokens", "POST", {
        token_hash: tokenHash,
        expires_at: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
      }, "return=minimal");
      return json({
        ok: true,
        link_token: token,
        bot_url: `${BOT_URL}?start=push_${token}`,
        expires_in: 600,
      });
    }
    if (action === "link_status") {
      const token = String(body.link_token ?? "");
      const row = await getLinkRow(token);
      return json({ ok: true, claimed: Boolean(row?.telegram_id && row.claimed_at), expired: !row });
    }
    if (action === "subscribe") {
      const token = String(body.link_token ?? "");
      const row = await getLinkRow(token);
      if (!row?.telegram_id || !row.claimed_at || row.consumed_at) {
        return json({ ok: false, error: "Telegram link is not confirmed or has expired" }, 409);
      }
      const normalized = normalizeSubscription(body.subscription);
      if (!normalized) return json({ ok: false, error: "Invalid push subscription" }, 400);
      const manageToken = randomToken(32);
      const manageHash = await sha256(manageToken);
      await storeSubscription(Number(row.telegram_id), body.subscription, manageHash);
      await db(`web_push_link_tokens?token_hash=eq.${row.token_hash}`, "PATCH", {
        consumed_at: new Date().toISOString(),
      }, "return=minimal");
      return json({ ok: true, manage_token: manageToken });
    }
    if (action === "status") {
      const token = String(body.manage_token ?? "");
      const row = await getManagedSubscription(token);
      if (!row) return json({ ok: false, error: "Subscription not found" }, 404);
      return json({ ok: true, subscribed: true, preferences: await getPreferences(Number(row.telegram_id)) });
    }
    if (action === "set_preferences") {
      const token = String(body.manage_token ?? "");
      const row = await getManagedSubscription(token);
      if (!row) return json({ ok: false, error: "Subscription not found" }, 404);
      if (typeof body.enabled !== "boolean") return json({ ok: false, error: "Invalid preference value" }, 400);
      return json({ ok: true, preferences: await savePreferences(Number(row.telegram_id), body.enabled) });
    }
    if (action === "enable") {
      const token = String(body.manage_token ?? "");
      const row = await getManagedSubscription(token);
      if (!row) return json({ ok: false, error: "Subscription not found" }, 404);
      const normalized = normalizeSubscription(body.subscription);
      if (!normalized) return json({ ok: false, error: "Invalid push subscription" }, 400);
      if (row.endpoint !== normalized.endpoint) {
        await db(`web_push_subscriptions?id=eq.${row.id}`, "DELETE");
      }
      await storeSubscription(Number(row.telegram_id), body.subscription, row.manage_token_hash);
      return json({ ok: true });
    }
    if (action === "remove") {
      const token = String(body.manage_token ?? "");
      const row = await getManagedSubscription(token);
      if (!row) return json({ ok: true });
      await db(`web_push_subscriptions?id=eq.${row.id}`, "DELETE");
      return json({ ok: true });
    }
    if (action === "send") {
      if (!isInternalRequest(req)) return json({ ok: false, error: "Forbidden" }, 403);
      const result = await sendPush(body, req);
      return json({ ok: true, ...result });
    }
    return json({ ok: false, error: "Unknown action" }, 400);
  } catch (error) {
    console.error("PWA push request failed", action, error instanceof Error ? error.message : "unknown");
    return json({ ok: false, error: "PWA push request failed" }, 502);
  }
});