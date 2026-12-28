// Finder read-only multi-chain wallet data service.
// Every request is authenticated with a Telegram Mini App initData signature.
// Only public wallet addresses and public balance snapshots are stored.
const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const COINSTATS_API_KEY = Deno.env.get("COINSTATS_API_KEY") ?? "";
const encoder = new TextEncoder();
const MAX_AUTH_AGE_SECONDS = 24 * 60 * 60;
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CONNECTIONS = 30;
const MAX_PORTFOLIO_SOURCES = 12;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const CHAINS = new Set(["bitcoin","ethereum","bsc","tron","solana","ton","polygon","arbitrum","base","avalanche"]);
const EVM_CHAINS = new Set(["ethereum","bsc","polygon","arbitrum","base","avalanche"]);
const EVM_CONNECTION_IDS = "ethereum,binancesmartchain,polygon-wallet,arbitrum-wallet,base-wallet,avalanche-wallet";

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
async function supabaseRequest(path: string, method = "GET", body?: unknown, prefer?: string) {
  const auth = credentials();
  if (!auth || !SUPABASE_URL) throw new Error("Wallet storage is not configured");
  const response = await fetch(SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/" + path, {
    method,
    headers: {
      apikey: auth.apiKey,
      ...(auth.authorization ? { Authorization: auth.authorization } : {}),
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    console.error("[wallet-data] Supabase request failed", method, path.split("?")[0], response.status);
    throw new Error("Wallet storage request failed");
  }
  return data;
}
function safeText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const clean = value.trim().replace(/[\u0000-\u001f\u007f]/g, "").slice(0, maxLength);
  return clean || null;
}
function validAddress(chain: string, address: string): boolean {
  if (chain === "bitcoin") return /^(bc1[ac-hj-np-z02-9]{11,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(address);
  if (EVM_CHAINS.has(chain)) return /^0x[a-fA-F0-9]{40}$/.test(address);
  if (chain === "tron") return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address);
  if (chain === "solana") return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address);
  if (chain === "ton") return /^(?:-1|0):[a-fA-F0-9]{64}$/.test(address) || /^[EU]Q[A-Za-z0-9_-]{46}$/.test(address);
  return false;
}
function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function safeNumber(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
async function listConnections(telegramId: number) {
  const rows = await supabaseRequest(
    "wallet_connections?select=id,wallet_group_id,chain,address,wallet_label,provider_name,created_at&telegram_id=eq." +
    telegramId + "&order=created_at.asc&limit=" + MAX_CONNECTIONS,
  );
  return Array.isArray(rows) ? rows : [];
}
async function cachedPayload(cacheKey: string): Promise<{ payload: any; fetchedAt: string } | null> {
  const now = encodeURIComponent(new Date().toISOString());
  const rows = await supabaseRequest(
    "wallet_balance_cache?select=payload,fetched_at&cache_key=eq." + encodeURIComponent(cacheKey) +
    "&expires_at=gt." + now + "&limit=1",
  );
  const row = Array.isArray(rows) ? rows[0] : null;
  return row?.payload ? { payload: row.payload, fetchedAt: row.fetched_at } : null;
}
async function writeCache(cacheKey: string, payload: unknown, ttlMs = CACHE_TTL_MS) {
  const now = new Date();
  await supabaseRequest("wallet_balance_cache?on_conflict=cache_key", "POST", {
    cache_key: cacheKey,
    payload,
    fetched_at: now.toISOString(),
    expires_at: new Date(now.getTime() + ttlMs).toISOString(),
  }, "resolution=merge-duplicates,return=minimal");
}
async function coinStatsBalance(address: string, connectionId: string): Promise<{ data: any[]; fetchedAt: string; cached: boolean }> {
  const cacheKey = (connectionId === EVM_CONNECTION_IDS ? "evm6" : connectionId) + ":" + address.toLowerCase();
  const cached = await cachedPayload(cacheKey);
  if (cached) return { data: Array.isArray(cached.payload) ? cached.payload : [], fetchedAt: cached.fetchedAt, cached: true };
  const url = new URL("https://api.coinstats.app/v1/wallet/balance");
  url.searchParams.set("address", address);
  url.searchParams.set("connectionId", connectionId);
  const response = await fetch(url, {
    headers: { "X-API-KEY": COINSTATS_API_KEY, Accept: "application/json" },
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) {
    console.warn("[wallet-data] CoinStats request failed", response.status, connectionId);
    throw new Error(response.status === 429 ? "provider_rate_limited" : "provider_http_" + response.status);
  }
  const payload = await response.json();
  const data = Array.isArray(payload) ? payload : Array.isArray(payload?.result) ? payload.result : [];
  await writeCache(cacheKey, data);
  return { data, fetchedAt: new Date().toISOString(), cached: false };
}
async function rubRate(): Promise<{ rate: number | null; fetchedAt: string | null }> {
  const cached = await cachedPayload("fx:USD:RUB");
  if (cached) {
    const rate = safeNumber(cached.payload?.rate);
    if (rate && rate > 0) return { rate, fetchedAt: cached.fetchedAt };
  }
  try {
    const response = await fetch("https://open.er-api.com/v6/latest/USD", {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error("fx_http_error");
    const payload = await response.json();
    const rate = safeNumber(payload?.rates?.RUB);
    if (!rate || rate <= 0) throw new Error("fx_rate_missing");
    const fetchedAt = new Date().toISOString();
    const nextUpdate = safeNumber(payload?.time_next_update_unix);
    const ttl = nextUpdate
      ? Math.max(60 * 60 * 1000, Math.min(24 * 60 * 60 * 1000, nextUpdate * 1000 - Date.now()))
      : 12 * 60 * 60 * 1000;
    await writeCache("fx:USD:RUB", { rate }, ttl);
    return { rate, fetchedAt };
  } catch (error) {
    console.warn("[wallet-data] USD/RUB rate unavailable", error instanceof Error ? error.message : "unknown");
    return { rate: null, fetchedAt: null };
  }
}
async function portfolio(telegramId: number) {
  const connections = await listConnections(telegramId);
  if (!COINSTATS_API_KEY) {
    return { ok: true, providerConfigured: false, connections, assets: [], totals: { usd: null, rub: null }, message: "indexer_not_configured" };
  }
  const assets: Record<string, unknown>[] = [];
  const errors: string[] = [];
  const processed = new Set<string>();
  let newestFetchedAt: string | null = null;
  for (const connection of connections) {
    const chain = String(connection.chain);
    const address = String(connection.address);
    const isEvm = EVM_CHAINS.has(chain);
    const key = (isEvm ? "evm" : chain) + ":" + address.toLowerCase();
    if (processed.has(key)) continue;
    if (processed.size >= MAX_PORTFOLIO_SOURCES) { errors.push("refresh_source_limit_reached"); break; }
    processed.add(key);
    const connectionId = isEvm ? EVM_CONNECTION_IDS : chain;
    try {
      const result = await coinStatsBalance(address, connectionId);
      if (!newestFetchedAt || result.fetchedAt > newestFetchedAt) newestFetchedAt = result.fetchedAt;
      for (const token of result.data) {
        const amount = safeNumber(token?.amount);
        const priceUsd = safeNumber(token?.price);
        if (amount === null) continue;
        assets.push({
          walletGroupId: connection.wallet_group_id,
          chain: safeText(token?.chain ?? token?.blockchain, 48) ?? chain,
          coinId: safeText(token?.coinId, 128),
          name: safeText(token?.name ?? token?.symbol, 128) ?? "Token",
          symbol: safeText(token?.symbol, 32) ?? "",
          amount,
          priceUsd,
          valueUsd: priceUsd === null ? null : amount * priceUsd,
          change24h: safeNumber(token?.pCh24h),
          image: safeText(token?.imgUrl, 2048),
          contractAddress: safeText(token?.contractAddress, 256),
          decimals: safeNumber(token?.decimals),
        });
      }
    } catch (error) {
      errors.push(chain + ":" + (error instanceof Error ? error.message : "provider_error"));
    }
    await new Promise(resolve => setTimeout(resolve, 550));
  }
  const fx = await rubRate();
  let totalUsd = 0;
  let pricedCount = 0;
  for (const asset of assets) {
    const valueUsd = safeNumber(asset.valueUsd);
    if (valueUsd === null) continue;
    totalUsd += valueUsd;
    pricedCount++;
    asset.valueRub = fx.rate === null ? null : valueUsd * fx.rate;
  }
  return {
    ok: true,
    providerConfigured: true,
    connections,
    assets,
    totals: {
      usd: pricedCount ? totalUsd : null,
      rub: pricedCount && fx.rate !== null ? totalUsd * fx.rate : null,
    },
    fx: { usdRub: fx.rate, fetchedAt: fx.fetchedAt },
    fetchedAt: newestFetchedAt,
    stale: errors.length > 0,
    errors,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  try {
    if (!BOT_TOKEN || !SUPABASE_URL || !credentials()) return json({ ok: false, error: "Wallet service is not configured" }, 503);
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
    const action = body.action;
    if (action === "list") return json({ ok: true, connections: await listConnections(telegramId) });
    if (action === "add") {
      const chain = safeText(body.chain, 32);
      const address = safeText(body.address, 128);
      if (!chain || !CHAINS.has(chain) || !address || !validAddress(chain, address)) {
        return json({ ok: false, error: "Wallet address or network is invalid" }, 400);
      }
      const walletGroupId = isUuid(body.walletGroupId) ? body.walletGroupId : crypto.randomUUID();
      const walletLabel = safeText(body.walletLabel, 64);
      const providerName = safeText(body.providerName, 64);
      const existing = await supabaseRequest(
        "wallet_connections?select=id,wallet_group_id,chain,address,wallet_label,provider_name,created_at&telegram_id=eq." +
        telegramId + "&chain=eq." + chain + "&address=eq." + encodeURIComponent(address) + "&limit=1",
      );
      if (Array.isArray(existing) && existing[0]) return json({ ok: true, connection: existing[0], duplicate: true });
      const inserted = await supabaseRequest("wallet_connections", "POST", {
        telegram_id: telegramId,
        wallet_group_id: walletGroupId,
        chain,
        address,
        wallet_label: walletLabel,
        provider_name: providerName,
      }, "return=representation");
      return json({ ok: true, connection: Array.isArray(inserted) ? inserted[0] ?? null : null, duplicate: false }, 201);
    }
    if (action === "remove") {
      const walletGroupId = body.walletGroupId;
      if (!isUuid(walletGroupId)) return json({ ok: false, error: "Wallet group is invalid" }, 400);
      const deleted = await supabaseRequest(
        "wallet_connections?telegram_id=eq." + telegramId + "&wallet_group_id=eq." + walletGroupId,
        "DELETE",
        undefined,
        "return=representation",
      );
      return json({ ok: true, removed: Array.isArray(deleted) ? deleted.length : 0 });
    }
    if (action === "portfolio") return json(await portfolio(telegramId));
    return json({ ok: false, error: "Unknown wallet action" }, 400);
  } catch (error) {
    console.error("[wallet-data] Request failed", error instanceof Error ? error.message : "unknown");
    return json({ ok: false, error: "Wallet service temporarily unavailable" }, 500);
  }
});
