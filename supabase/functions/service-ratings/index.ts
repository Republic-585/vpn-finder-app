// VPN Finder: one active rating per Telegram user across all VPN services.
// Telegram WebApp initData is verified server-side before reading or changing ratings.
const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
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
  return [...new Uint8Array(buffer)].map(byte => byte.toString(16).padStart(2, "0")).join("");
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
  if (!raw || raw.length > 16384 || !BOT_TOKEN) return null;
  const params = new URLSearchParams(raw);
  const values: Record<string, string> = {};
  for (const [key, value] of params.entries()) {
    if (Object.prototype.hasOwnProperty.call(values, key)) return null;
    values[key] = value;
  }
  const hash = values.hash ?? "";
  const authDate = Number(values.auth_date);
  const now = Math.floor(Date.now() / 1000);
  if (!/^[a-f0-9]{64}$/i.test(hash) || !Number.isSafeInteger(authDate) || authDate > now + 60 || now - authDate > 86400) return null;
  const check = Object.keys(values).filter(key => key !== "hash").sort().map(key => `${key}=${values[key]}`).join("\n");
  const secret = await hmac(encoder.encode("WebAppData"), BOT_TOKEN);
  const expected = hex(await hmac(new Uint8Array(secret), check));
  return equal(expected, hash.toLowerCase()) ? values : null;
}
function credentials(): { key: string; authorization?: string } | null {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (typeof keys.default === "string" && keys.default) return { key: keys.default };
  } catch {}
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return legacy ? { key: legacy, authorization: `Bearer ${legacy}` } : null;
}
async function rest(path: string, init: RequestInit = {}) {
  const auth = credentials();
  if (!auth || !SUPABASE_URL) throw new Error("Supabase credentials unavailable");
  return fetch(`${SUPABASE_URL.replace(/\/$/, "")}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: auth.key,
      ...(auth.authorization ? { Authorization: auth.authorization } : {}),
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}
function telegramUser(data: Record<string, string>) {
  try {
    const user = JSON.parse(data.user ?? "");
    return Number.isSafeInteger(user.id) && user.id > 0 ? user : null;
  } catch { return null; }
}
const validServiceId = (value: unknown): value is string => typeof value === "string" && /^VPN-\d{3,}$/.test(value);
function summarize(rows: Array<{service_id:string;rating:number;telegram_id:number}>, telegramId: number) {
  const grouped = new Map<string, {sum:number;count:number;mine:number|null}>();
  for (const row of rows) {
    const item = grouped.get(row.service_id) ?? {sum:0,count:0,mine:null};
    item.sum += Number(row.rating);
    item.count += 1;
    if (Number(row.telegram_id) === telegramId) item.mine = Number(row.rating);
    grouped.set(row.service_id,item);
  }
  return [...grouped.entries()].map(([service_id,item]) => ({
    service_id, average: item.count ? Math.round((item.sum / item.count) * 100) / 100 : 0,
    count: item.count, my_rating: item.mine,
  }));
}

async function logSecurityEvent(req: Request, eventType: string, reason: string, severity = "warning") {
  try {
    const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
    const ipHash = ip && BOT_TOKEN ? hex(await hmac(encoder.encode(BOT_TOKEN), ip)) : null;
    const response = await rest("security_events", {
      method: "POST", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ event_type: eventType, severity, endpoint: "service-ratings", ip_hash: ipHash, reason }),
    });
    if (!response.ok) console.warn("Security event logging unavailable", response.status);
  } catch { console.warn("Security event logging unavailable"); }
}

 
const RATE_LIMIT_MODE: "observe" | "enforce" = "observe";
const RATE_LIMIT_THRESHOLD = 30;
async function observeSourceRate(req: Request): Promise<boolean> {
  try {
    const source = req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
    if (!source || !BOT_TOKEN) return true;
    const sourceHash = hex(await hmac(encoder.encode(BOT_TOKEN), `vpn-finder-rate:${source}`));
    const response = await rest("rpc/monitoring_rate_limit_hit", {
      method: "POST",
      body: JSON.stringify({ p_endpoint: "service-ratings", p_key_hash: sourceHash, p_window_seconds: 60, p_limit: RATE_LIMIT_THRESHOLD })
    });
    if (!response.ok) { console.warn("Source rate observer unavailable", response.status); return true; }
    const result = await response.json().catch(() => null);
    if (result?.over_limit === true && result?.should_alert === true) {
      await logSecurityEvent(req, "request_rate_limit_observed",
        `Source exceeded ${RATE_LIMIT_THRESHOLD} requests per 60 seconds on service-ratings; observation mode, no requests blocked.`, "info");
    }
    return RATE_LIMIT_MODE === "enforce" ? result?.over_limit !== true : true;
  } catch (error) {
    console.warn("Source rate observer failed open", error instanceof Error ? error.message : "unknown");
    return true;
  }
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ok:false,error:"Method not allowed"},405);
  if (!(await observeSourceRate(req))) return json({ ok: false, error: "Too many requests" }, 429);
  try {
  if (!BOT_TOKEN || !SUPABASE_URL || !credentials()) { await logSecurityEvent(req, "service_error", "Rating service configuration unavailable", "critical"); return json({ok:false,error:"Rating service is not configured"},503); }
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ok:false,error:"Invalid JSON"},400); }
  const data = typeof body.initData === "string" ? await verifyInitData(body.initData) : null;
  const user = data ? telegramUser(data) : null;
  if (!user) { if (typeof body.initData === "string" && body.initData.length) await logSecurityEvent(req, "auth_invalid_initdata", "Telegram initData signature or age check failed"); return json({ok:false,error:"Telegram authorization invalid or expired"},401); }
  const profile = await rest(`telegram_profiles?select=telegram_id&telegram_id=eq.${user.id}&limit=1`);
  if (!profile.ok) { await logSecurityEvent(req, "service_error", "Rating profile lookup failed"); return json({ok:false,error:"Profile check failed"},502); }
  if (!(await profile.json()).length) { await logSecurityEvent(req, "profile_not_registered", "Signed Telegram account has no registered profile", "info"); return json({ok:false,error:"Telegram profile is not registered"},403); }

  if (body.action === "list") {
    const rawIds = Array.isArray(body.service_ids) ? body.service_ids : [];
    const ids = [...new Set(rawIds.filter(validServiceId))].slice(0,100);
    if (!ids.length) return json({ok:true,ratings:[],reviews:[],my_reviews:[]});
    const filter = ids.join(",");
    const response = await rest(`vpn_service_ratings?select=service_id,rating,telegram_id,review_text,review_created_at,review_updated_at&service_id=in.(${filter})`);
    if (!response.ok) { await logSecurityEvent(req, "service_error", "Service ratings list query failed"); return json({ok:false,error:"Could not load ratings"},502); }
    const rows = await response.json();
    const ratings = summarize(rows,user.id);
    const reviewRows = rows.filter((row:any) => typeof row.review_text === "string" && row.review_text.trim().length >= 3);
    const profileIds = [...new Set(reviewRows.map((row:any) => Number(row.telegram_id)).filter((id:number) => Number.isSafeInteger(id) && id > 0))];
    let profiles:any[] = [];
    if (profileIds.length) {
      const profileResponse = await rest(`telegram_profiles?select=telegram_id,first_name,last_name,photo_url&telegram_id=in.(${profileIds.join(",")})`);
      if (!profileResponse.ok) { await logSecurityEvent(req, "service_error", "Review profile lookup failed"); return json({ok:false,error:"Could not load reviews"},502); }
      profiles = await profileResponse.json();
    }
    const profileMap = new Map(profiles.map((profile:any) => [Number(profile.telegram_id), profile]));
    const reviews = reviewRows.map((row:any) => {
      const profile:any = profileMap.get(Number(row.telegram_id)) || {};
      const name = [profile.first_name, profile.last_name].filter(Boolean).join(" ").trim() || "Пользователь Telegram";
      return {
        service_id: row.service_id,
        rating: Number(row.rating),
        text: row.review_text,
        created_at: row.review_created_at || row.review_updated_at,
        updated_at: row.review_updated_at,
        name,
        photo_url: typeof profile.photo_url === "string" ? profile.photo_url : null,
        is_mine: Number(row.telegram_id) === user.id,
      };
    }).sort((a:any,b:any) => Date.parse(b.created_at || "") - Date.parse(a.created_at || ""));
    const my_reviews = reviews.filter((review:any) => review.is_mine).map(({service_id,rating,text,created_at,updated_at}:any) => ({service_id,rating,text,created_at,updated_at}));
    return json({ok:true,ratings,reviews,my_reviews});
  }

  if (body.action === "vote") {
    const serviceId = body.service_id;
    const rating = body.rating;
    if (!validServiceId(serviceId) || !Number.isInteger(rating) || Number(rating) < 1 || Number(rating) > 5) {
      return json({ok:false,error:"Invalid rating"},400);
    }
    const service = await rest(`vpn_services?select=id&id=eq.${serviceId}&status=eq.active&limit=1`);
    if (!service.ok) { await logSecurityEvent(req, "service_error", "VPN service lookup for rating failed"); return json({ok:false,error:"Service check failed"},502); }
    if (!(await service.json()).length) return json({ok:false,error:"Service not found"},404);
    const saved = await rest("vpn_service_ratings?on_conflict=service_id,telegram_id",{
      method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},
      body:JSON.stringify({service_id:serviceId,telegram_id:user.id,rating:Number(rating),updated_at:new Date().toISOString()}),
    });
    if (!saved.ok) { await logSecurityEvent(req, "service_error", "Service rating write failed"); return json({ok:false,error:"Could not save rating"},502); }
    const rowsResponse = await rest(`vpn_service_ratings?select=service_id,rating,telegram_id&service_id=eq.${serviceId}`);
    if (!rowsResponse.ok) { await logSecurityEvent(req, "service_error", "Service rating refresh failed"); return json({ok:false,error:"Could not refresh rating"},502); }
    const summary = summarize(await rowsResponse.json(),user.id)[0];
    return json({ok:true,rating:summary});
  }

  if (body.action === "review") {
    const serviceId = body.service_id;
    const rating = body.rating;
    const reviewText = typeof body.review_text === "string"
      ? body.review_text.replace(/\r\n?/g,"\n").trim()
      : "";
    if (!validServiceId(serviceId) || !Number.isInteger(rating) || Number(rating) < 1 || Number(rating) > 5 ||
        reviewText.length < 3 || reviewText.length > 1000) {
      return json({ok:false,error:"Review must contain 3 to 1000 characters and a rating from 1 to 5"},400);
    }
    const service = await rest(`vpn_services?select=id&id=eq.${serviceId}&status=eq.active&limit=1`);
    if (!service.ok) { await logSecurityEvent(req, "service_error", "VPN service lookup for review failed"); return json({ok:false,error:"Service check failed"},502); }
    if (!(await service.json()).length) return json({ok:false,error:"Service not found"},404);
    const existingResponse = await rest(`vpn_service_ratings?select=review_created_at&service_id=eq.${serviceId}&telegram_id=eq.${user.id}&limit=1`);
    if (!existingResponse.ok) { await logSecurityEvent(req, "service_error", "Existing review lookup failed"); return json({ok:false,error:"Could not save review"},502); }
    const existing = (await existingResponse.json())[0] || null;
    const now = new Date().toISOString();
    const createdAt = existing?.review_created_at || now;
    const saved = await rest("vpn_service_ratings?on_conflict=service_id,telegram_id",{
      method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},
      body:JSON.stringify({
        service_id:serviceId,telegram_id:user.id,rating:Number(rating),review_text:reviewText,
        review_created_at:createdAt,review_updated_at:now,updated_at:now
      }),
    });
    if (!saved.ok) { await logSecurityEvent(req, "service_error", "Service review write failed"); return json({ok:false,error:"Could not save review"},502); }
    const rowsResponse = await rest(`vpn_service_ratings?select=service_id,rating,telegram_id&service_id=eq.${serviceId}`);
    if (!rowsResponse.ok) { await logSecurityEvent(req, "service_error", "Review rating refresh failed"); return json({ok:false,error:"Could not refresh review"},502); }
    const summary = summarize(await rowsResponse.json(),user.id)[0];
    return json({ok:true,rating:summary,review:{service_id:serviceId,rating:Number(rating),text:reviewText,created_at:createdAt,updated_at:now}});
  }
  return json({ok:false,error:"Unsupported action"},400);
  } catch {
    await logSecurityEvent(req, "service_error", "Service ratings request failed");
    return json({ok:false,error:"Rating service unavailable"},502);
  }
});
