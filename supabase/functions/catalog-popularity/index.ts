const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const OWNER_TELEGRAM_ID = "7838131644";
const PAGE_SIZE = 1000;
const MAX_PAGES = 20;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

function json(data: unknown, status = 200, extra: HeadersInit = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      ...extra,
    },
  });
}

function credentials() {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (typeof keys.default === "string" && keys.default) {
      return { key: keys.default, authorization: "" };
    }
  } catch {}
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return legacy ? { key: legacy, authorization: `Bearer ${legacy}` } : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return json({ ok: false, error: "Method not allowed" }, 405);

  try {
    const auth = credentials();
    if (!auth || !SUPABASE_URL) return json({ ok: false, error: "Popularity service unavailable" }, 503);

    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const params = new URLSearchParams({
      select: "service_id,telegram_id,clicked_at",
      clicked_at: `gte.${since}`,
      order: "clicked_at.desc",
    });
    const counts = new Map<string, number>();
    const lastClick = new Map<string, number>();
    let offset = 0;

    // Read only the fields needed for ranking. Owner/test clicks are excluded.
    for (let page = 0; page < MAX_PAGES; page++) {
      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/affiliate_clicks?${params.toString()}`,
        {
          headers: {
            apikey: auth.key,
            ...(auth.authorization ? { Authorization: auth.authorization } : {}),
            Range: `${offset}-${offset + PAGE_SIZE - 1}`,
          },
        },
      );
      if (!response.ok) throw new Error(`Affiliate click query failed: ${response.status}`);
      const rows = await response.json();
      if (!Array.isArray(rows) || rows.length === 0) break;

      for (const row of rows) {
        if (!row?.service_id || String(row.telegram_id ?? "") === OWNER_TELEGRAM_ID) continue;
        const id = String(row.service_id);
        counts.set(id, (counts.get(id) ?? 0) + 1);
        const timestamp = Date.parse(String(row.clicked_at ?? ""));
        if (Number.isFinite(timestamp)) {
          lastClick.set(id, Math.max(lastClick.get(id) ?? 0, timestamp));
        }
      }

      offset += rows.length;
      if (rows.length < PAGE_SIZE) break;
    }

    const featuredIds = [...counts.entries()]
      .sort(([idA, countA], [idB, countB]) =>
        countB - countA ||
        (lastClick.get(idB) ?? 0) - (lastClick.get(idA) ?? 0) ||
        idA.localeCompare(idB)
      )
      .slice(0, 4)
      .map(([id]) => id);

    return json(
      { ok: true, period_days: 30, featured_ids: featuredIds },
      200,
      { "Cache-Control": "public, max-age=300, stale-while-revalidate=60" },
    );
  } catch (error) {
    console.error("Catalog popularity failed", error instanceof Error ? error.message : "unknown");
    return json({ ok: false, error: "Popularity service unavailable" }, 502);
  }
});
