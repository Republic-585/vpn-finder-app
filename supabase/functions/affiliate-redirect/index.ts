// Shared Telegram Mini App initData verification helpers.
const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const encoder = new TextEncoder();
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(data: unknown, status = 200, extra: HeadersInit = {}) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...corsHeaders, ...extra, "Content-Type": "application/json; charset=utf-8" },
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
  // Copy into a dedicated ArrayBuffer to satisfy WebCrypto BufferSource typings.
  const keyData = new ArrayBuffer(keyBytes.byteLength);
  new Uint8Array(keyData).set(keyBytes);
  const key = await crypto.subtle.importKey("raw", keyData, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", key, encoder.encode(message));
}
async function verifyInitData(raw: string): Promise<Record<string,string> | null> {
  if (!raw || raw.length > 16384 || !BOT_TOKEN) return null;
  const params = new URLSearchParams(raw);
  const values: Record<string,string> = {};
  for (const [k,v] of params.entries()) {
    if (Object.prototype.hasOwnProperty.call(values,k)) return null;
    values[k] = v;
  }
  const hash = values.hash ?? "";
  const authDate = Number(values.auth_date);
  const now = Math.floor(Date.now()/1000);
  if (!/^[a-f0-9]{64}$/i.test(hash) || !Number.isSafeInteger(authDate) ||
      authDate > now + 60 || now - authDate > 86400) return null;
  const check = Object.keys(values).filter(k => k !== "hash").sort().map(k => `${k}=${values[k]}`).join("\n");
  const secret = await hmac(encoder.encode("WebAppData"), BOT_TOKEN);
  const expected = hex(await hmac(new Uint8Array(secret), check));
  return equal(expected, hash.toLowerCase()) ? values : null;
}
function supabaseKey() {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (typeof keys.default === "string" && keys.default) return { key: keys.default, authorization: "" };
  } catch {}
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return legacy ? { key: legacy, authorization: `Bearer ${legacy}` } : null;
}
async function rest(path: string, init: RequestInit = {}) {
  const credentials = supabaseKey();
  if (!credentials || !SUPABASE_URL) throw new Error("Supabase service credentials unavailable");
  const response = await fetch(`${SUPABASE_URL.replace(/\/$/,"")}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: credentials.key,
      ...(credentials.authorization ? { Authorization: credentials.authorization } : {}),
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  return response;
}

async function logSecurityEvent(req: Request, eventType: string, reason: string, severity = "warning") {
  try {
    const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
    const ipHash = ip && BOT_TOKEN ? hex(await hmac(encoder.encode(BOT_TOKEN), ip)) : null;
    await rest("security_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ event_type: eventType, severity, endpoint: "affiliate-redirect", ip_hash: ipHash, reason: reason.slice(0, 240) }) });
  } catch { console.warn("Security event logging unavailable"); }
}

function telegramUser(data: Record<string,string>) {
  try {
    const user = JSON.parse(data.user ?? "");
    return Number.isSafeInteger(user.id) && user.id > 0 ? user : null;
  } catch { return null; }
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const RATE_LIMIT_MODE: "observe" | "enforce" = "observe";
const RATE_LIMIT_THRESHOLD = 40;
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
      body: JSON.stringify({ p_endpoint: "affiliate-redirect", p_key_hash: sourceHash, p_window_seconds: 60, p_limit: RATE_LIMIT_THRESHOLD })
    });
    if (!response.ok) { console.warn("Source rate observer unavailable", response.status); return true; }
    const result = await response.json().catch(() => null);
    if (result?.over_limit === true && result?.should_alert === true) {
      await logSecurityEvent(req, "request_rate_limit_observed",
        `Source exceeded ${RATE_LIMIT_THRESHOLD} requests per 60 seconds on affiliate-redirect; observation mode, no requests blocked.`, "info");
    }
    return RATE_LIMIT_MODE === "enforce" ? result?.over_limit !== true : true;
  } catch (error) {
    console.warn("Source rate observer failed open", error instanceof Error ? error.message : "unknown");
    return true;
  }
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok",{headers:corsHeaders});
  if (req.method !== "POST") return json({ok:false,error:"Method not allowed"},405);
  if (!(await observeSourceRate(req))) return json({ ok: false, error: "Too many requests" }, 429);
  try {
  let body: Record<string,unknown>;
  try { body = await req.json(); } catch { return json({ok:false,error:"Invalid JSON"},400); }
  const data = typeof body.initData === "string" ? await verifyInitData(body.initData) : null;
  const user = data ? telegramUser(data) : null;
  if (!user) { if (typeof body.initData === "string" && body.initData.length) await logSecurityEvent(req, "auth_invalid_initdata", "Telegram initData signature or age check failed"); return json({ok:false,error:"Telegram authorization invalid or expired"},401); }
  const serviceId = typeof body.service_id === "string" ? body.service_id.slice(0,64) : "";
  const token = typeof body.session_token === "string" && uuid.test(body.session_token) ? body.session_token : null;
  if (!serviceId) return json({ok:false,error:"Service is required"},400);
  const since = new Date(Date.now() - 60_000).toISOString();
  const rateCheck = await rest(`affiliate_clicks?select=click_id&telegram_id=eq.${user.id}&clicked_at=gte.${encodeURIComponent(since)}&limit=20`);
  if (!rateCheck.ok) { await logSecurityEvent(req, "service_error", "Affiliate click rate check failed"); return json({ok:false,error:"Rate limit check unavailable"},503); }
  if ((await rateCheck.json()).length >= 20) { await logSecurityEvent(req, "affiliate_rate_limited", "Telegram user exceeded affiliate click limit"); return json({ok:false,error:"Too many clicks"},429); }
  const serviceRes = await rest(`vpn_services?select=id,referral_url,status&id=eq.${encodeURIComponent(serviceId)}&status=eq.active`);
  if (!serviceRes.ok) { await logSecurityEvent(req, "service_error", "Affiliate service lookup failed"); return json({ok:false,error:"Service lookup failed"},502); }
  const rows = await serviceRes.json();
  const service = rows?.[0];
  if (!service?.referral_url) return json({ok:false,error:"Service is unavailable"},404);
  let destination: URL;
  try { destination = new URL(service.referral_url); } catch { return json({ok:false,error:"Invalid destination"},500); }
  if (destination.protocol !== "https:") return json({ok:false,error:"Unsafe destination"},500);
  let sessionId: string|null = null;
  if (token) {
    const sr = await rest("analytics_sessions?on_conflict=session_token",{
      method:"POST",headers:{Prefer:"resolution=ignore-duplicates,return=representation"},
      body:JSON.stringify({
        session_token:token,telegram_id:user.id,last_seen_at:new Date().toISOString(),
        source:typeof body.source === "string" ? body.source.slice(0,80) : "telegram",
        medium:typeof body.medium === "string" ? body.medium.slice(0,80) : "miniapp",
        campaign:typeof body.campaign === "string" ? body.campaign.slice(0,120) : null,
        referrer_host:typeof body.referrer_host === "string" ? body.referrer_host.slice(0,160) : null
      })
    });
    if (!sr.ok) { await logSecurityEvent(req, "service_error", "Analytics session write failed"); return json({ok:false,error:"Session write failed"},502); }
    sessionId = (await sr.json())?.[0]?.id ?? null;
    if (!sessionId) {
      const existing = await rest(`analytics_sessions?select=id&session_token=eq.${encodeURIComponent(token)}&limit=1`);
      if (!existing.ok) { await logSecurityEvent(req, "service_error", "Analytics session lookup failed"); return json({ok:false,error:"Session lookup failed"},502); }
      sessionId = (await existing.json())?.[0]?.id ?? null;
      if (sessionId) {
        const touch = await rest(`analytics_sessions?id=eq.${encodeURIComponent(sessionId)}`,{
          method:"PATCH",headers:{Prefer:"return=minimal"},
          body:JSON.stringify({telegram_id:user.id,last_seen_at:new Date().toISOString()})
        });
        if (!touch.ok) { await logSecurityEvent(req, "service_error", "Analytics session update failed"); return json({ok:false,error:"Session update failed"},502); }
      }
    }
  }
  const clickId = crypto.randomUUID();
  // Keep the partner-issued referral URL byte-for-byte unchanged.
  const clickRes = await rest("affiliate_clicks",{
    method:"POST",headers:{Prefer:"return=minimal"},
    body:JSON.stringify({
      click_id:clickId,telegram_id:user.id,session_id:sessionId,service_id:service.id,
      destination_url:service.referral_url,source:"miniapp"
    })
  });
  if (!clickRes.ok) { await logSecurityEvent(req, "service_error", "Partner click recording failed"); return json({ok:false,error:"Could not record partner click"},502); }
  return json({ok:true,url:service.referral_url,click_id:clickId});
  } catch {
    await logSecurityEvent(req, "service_error", "Affiliate redirect request failed");
    return json({ok:false,error:"Affiliate redirect unavailable"},502);
  }
});
