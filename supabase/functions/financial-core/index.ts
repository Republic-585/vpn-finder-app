// Finder Financial Core read API.
// This phase exposes no payment, balance mutation, or payout actions.
// Every request is authenticated against Telegram Mini App initData.
const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const encoder = new TextEncoder();
const MAX_AUTH_AGE_SECONDS = 24 * 60 * 60;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}
async function hmac(keyBytes: Uint8Array, message: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return await crypto.subtle.sign("HMAC", key, encoder.encode(message));
}
async function validateInitData(raw: string): Promise<Record<string, string> | null> {
  if (!raw || raw.length > 16_384 || !BOT_TOKEN) return null;
  const params = new URLSearchParams(raw);
  const values: Record<string, string> = {};
  for (const [key, value] of params.entries()) {
    if (Object.prototype.hasOwnProperty.call(values, key)) return null;
    values[key] = value;
  }
  const receivedHash = values.hash ?? "";
  if (!/^[a-f0-9]{64}$/i.test(receivedHash)) return null;
  const authDate = Number(values.auth_date);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || authDate > now + 60 || now - authDate > MAX_AUTH_AGE_SECONDS) return null;
  const checkString = Object.keys(values).filter(key => key !== "hash").sort()
    .map(key => key + "=" + values[key]).join("\n");
  const secret = await hmac(encoder.encode("WebAppData"), BOT_TOKEN);
  const expected = toHex(await hmac(new Uint8Array(secret), checkString));
  return constantTimeEqual(expected, receivedHash.toLowerCase()) ? values : null;
}
function credentials(): { apiKey: string; authorization?: string } | null {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (typeof keys.default === "string" && keys.default) return { apiKey: keys.default };
  } catch { /* legacy fallback */ }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return legacy ? { apiKey: legacy, authorization: "Bearer " + legacy } : null;
}
async function supabaseRequest(path: string) {
  const auth = credentials();
  if (!auth || !SUPABASE_URL) throw new Error("Financial storage is not configured");
  const response = await fetch(SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/" + path, {
    headers: {
      apikey: auth.apiKey,
      ...(auth.authorization ? { Authorization: auth.authorization } : {}),
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(12_000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    console.error("[financial-core] Supabase request failed", response.status, path.split("?")[0]);
    throw new Error("Financial storage request failed");
  }
  return data;
}
async function getSummary(telegramId: number) {
  const query = "financial_account_balances?select=account_id,account_type,currency,status,debit_total,credit_total,debit_minus_credit,balance_amount"
    + "&owner_telegram_id=eq." + telegramId + "&status=eq.active&order=currency.asc";
  const accounts = await supabaseRequest(query);
  return {
    accounts: Array.isArray(accounts) ? accounts : [],
    livePaymentsEnabled: false,
    mode: "foundation_only",
  };
}
async function getHistory(telegramId: number) {
  const query = "financial_ledger_entries?select=id,transaction_id,side,amount,currency,created_at,"
    + "financial_accounts!inner(account_type,owner_telegram_id),"
    + "financial_transactions!inner(transaction_type,status,reference_type,reference_id,description,created_at)"
    + "&financial_accounts.owner_telegram_id=eq." + telegramId
    + "&financial_transactions.status=eq.posted"
    + "&order=created_at.desc&limit=100";
  const rows = await supabaseRequest(query);
  return Array.isArray(rows) ? rows : [];
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  try {
    if (!BOT_TOKEN || !SUPABASE_URL || !credentials()) return json({ ok: false, error: "Financial service is not configured" }, 503);
    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ ok: false, error: "Invalid request" }, 400); }
    if (typeof body.initData !== "string") return json({ ok: false, error: "Telegram authorization is required" }, 400);
    const authData = await validateInitData(body.initData);
    if (!authData) return json({ ok: false, error: "Telegram authorization is invalid or expired" }, 401);
    let user: Record<string, unknown>;
    try { user = JSON.parse(authData.user ?? ""); } catch { return json({ ok: false, error: "Telegram user data is invalid" }, 400); }
    const telegramId = user.id;
    if (typeof telegramId !== "number" || !Number.isSafeInteger(telegramId) || telegramId <= 0) {
      return json({ ok: false, error: "Telegram user ID is invalid" }, 400);
    }
    if (body.action === "summary") return json({ ok: true, ...(await getSummary(telegramId)) });
    if (body.action === "history") return json({ ok: true, entries: await getHistory(telegramId) });
    return json({ ok: false, error: "Unknown financial action" }, 400);
  } catch (error) {
    console.error("[financial-core] Request failed", error instanceof Error ? error.message : "unknown");
    return json({ ok: false, error: "Financial service temporarily unavailable" }, 500);
  }
});
