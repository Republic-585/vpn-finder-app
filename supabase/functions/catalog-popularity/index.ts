const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const OWNER_TELEGRAM_ID = "7838131644";
const PAGE_SIZE = 1000;
const MAX_PAGES = 20;
const PERIOD_DAYS = 30;
const RECENCY_HALF_LIFE_DAYS = 7;
const MIN_UNIQUE_USERS = 2;

// Provisional weights approved for the first scoring experiment.
// Popularity counts rating activity, not the average rating itself.
const WEIGHTS = {
  clicks: 0.30,
  favorites: 0.25,
  ratingVotes: 0.20,
  views: 0.15,
  reviews: 0.10,
};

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

async function readRows(
  table: string,
  params: URLSearchParams,
  auth: { key: string; authorization: string },
  maxPages = MAX_PAGES,
) {
  const rows: Record<string, unknown>[] = [];
  let offset = 0;

  for (let page = 0; page < maxPages; page++) {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/${table}?${params.toString()}`,
      {
        headers: {
          apikey: auth.key,
          ...(auth.authorization ? { Authorization: auth.authorization } : {}),
          Range: `${offset}-${offset + PAGE_SIZE - 1}`,
        },
      },
    );
    if (!response.ok) {
      throw new Error(`${table} query failed: ${response.status}`);
    }

    const batch = await response.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    rows.push(...batch);

    offset += batch.length;
    if (batch.length < PAGE_SIZE) break;
  }

  return rows;
}

function recencyWeight(timestamp: unknown, now: number) {
  const parsed = Date.parse(String(timestamp ?? ""));
  if (!Number.isFinite(parsed)) return 0;
  const ageDays = Math.max(0, (now - parsed) / 86_400_000);
  return Math.pow(0.5, ageDays / RECENCY_HALF_LIFE_DAYS);
}

function userIdOf(row: Record<string, unknown>) {
  const id = row.telegram_id;
  if (id === null || id === undefined || String(id) === OWNER_TELEGRAM_ID) return null;
  return String(id);
}

function dayOf(timestamp: unknown) {
  const parsed = Date.parse(String(timestamp ?? ""));
  return Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : null;
}

function metricBucket(
  metrics: Map<string, Record<string, unknown>>,
  serviceId: string,
) {
  let item = metrics.get(serviceId);
  if (!item) {
    item = {
      clicks: 0,
      favorites: 0,
      ratingVotes: 0,
      views: 0,
      reviews: 0,
      uniqueUsers: new Set<string>(),
      lastActivity: 0,
    };
    metrics.set(serviceId, item);
  }
  return item as {
    clicks: number;
    favorites: number;
    ratingVotes: number;
    views: number;
    reviews: number;
    uniqueUsers: Set<string>;
    lastActivity: number;
  };
}

function addDailySignal(
  metrics: Map<string, Record<string, unknown>>,
  seen: Set<string>,
  metric: "clicks" | "views",
  serviceId: string,
  userId: string,
  timestamp: unknown,
  now: number,
) {
  const day = dayOf(timestamp);
  if (!day) return;
  const key = `${metric}:${serviceId}:${userId}:${day}`;
  if (seen.has(key)) return;
  seen.add(key);

  const item = metricBucket(metrics, serviceId);
  item[metric] += recencyWeight(timestamp, now);
  item.uniqueUsers.add(userId);
  item.lastActivity = Math.max(item.lastActivity, Date.parse(String(timestamp)));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return json({ ok: false, error: "Method not allowed" }, 405);

  try {
    const auth = credentials();
    if (!auth || !SUPABASE_URL) {
      return json({ ok: false, error: "Popularity service unavailable" }, 503);
    }

    const now = Date.now();
    const since = new Date(now - PERIOD_DAYS * 86_400_000).toISOString();

    const serviceParams = new URLSearchParams({
      select: "id,category_slug,type_slug",
      status: "eq.active",
      order: "id.asc",
    });
    const ownerServiceParams = new URLSearchParams({
      select: "service_id,partner_id",
      status: "eq.active",
    });
    const membershipParams = new URLSearchParams({
      select: "partner_id,telegram_id",
      status: "eq.active",
    });
    const eventParams = new URLSearchParams({
      select: "service_id,telegram_id,event_name,occurred_at",
      service_id: "not.is.null",
      occurred_at: `gte.${since}`,
      event_name: "in.(service_view,favorite_add,favorite_remove)",
      order: "occurred_at.desc",
    });
    const clickParams = new URLSearchParams({
      select: "service_id,telegram_id,clicked_at",
      clicked_at: `gte.${since}`,
      order: "clicked_at.desc",
    });
    const ratingParams = new URLSearchParams({
      select: "service_id,telegram_id,updated_at,review_text,review_created_at",
      updated_at: `gte.${since}`,
      order: "updated_at.desc",
    });

    const [services, ownerServices, memberships, events, clicks, ratings] = await Promise.all([
      readRows("vpn_services", serviceParams, auth, 2),
      readRows("partner_services", ownerServiceParams, auth, 5),
      readRows("partner_memberships", membershipParams, auth, 5),
      readRows("analytics_events", eventParams, auth),
      readRows("affiliate_clicks", clickParams, auth),
      readRows("vpn_service_ratings", ratingParams, auth, 5),
    ]);

    const activeServiceIds = new Set(
      services.map(row => String(row.id ?? "")).filter(Boolean),
    );
    const serviceOwners = new Map<string, Set<string>>();
    const partnerToServices = new Map<string, string[]>();

    for (const row of ownerServices) {
      const serviceId = String(row.service_id ?? "");
      const partnerId = String(row.partner_id ?? "");
      if (!activeServiceIds.has(serviceId) || !partnerId) continue;
      const list = partnerToServices.get(partnerId) ?? [];
      list.push(serviceId);
      partnerToServices.set(partnerId, list);
    }

    for (const row of memberships) {
      const partnerId = String(row.partner_id ?? "");
      const ownerId = userIdOf(row);
      if (!partnerId || !ownerId) continue;
      for (const serviceId of partnerToServices.get(partnerId) ?? []) {
        const owners = serviceOwners.get(serviceId) ?? new Set<string>();
        owners.add(ownerId);
        serviceOwners.set(serviceId, owners);
      }
    }

    const isOwner = (serviceId: string, userId: string) =>
      serviceOwners.get(serviceId)?.has(userId) === true;

    const metrics = new Map<string, Record<string, unknown>>();
    const dailySeen = new Set<string>();

    // Outbound clicks are counted from the server-recorded affiliate ledger.
    for (const row of clicks) {
      const serviceId = String(row.service_id ?? "");
      const userId = userIdOf(row);
      if (!activeServiceIds.has(serviceId) || !userId || isOwner(serviceId, userId)) continue;
      addDailySignal(metrics, dailySeen, "clicks", serviceId, userId, row.clicked_at, now);
    }

    // Views are deduplicated to one signal per user/service/day.
    const latestFavoriteState = new Map<string, {
      serviceId: string;
      userId: string;
      eventName: string;
      timestamp: unknown;
    }>();

    for (const row of events) {
      const serviceId = String(row.service_id ?? "");
      const userId = userIdOf(row);
      if (!activeServiceIds.has(serviceId) || !userId || isOwner(serviceId, userId)) continue;

      if (row.event_name === "service_view") {
        addDailySignal(metrics, dailySeen, "views", serviceId, userId, row.occurred_at, now);
      } else if (row.event_name === "favorite_add" || row.event_name === "favorite_remove") {
        const key = `${serviceId}:${userId}`;
        // Rows are newest-first, so the first event is the current state in this window.
        if (!latestFavoriteState.has(key)) {
          latestFavoriteState.set(key, {
            serviceId,
            userId,
            eventName: String(row.event_name),
            timestamp: row.occurred_at,
          });
        }
      }
    }

    for (const favorite of latestFavoriteState.values()) {
      if (favorite.eventName !== "favorite_add") continue;
      const item = metricBucket(metrics, favorite.serviceId);
      item.favorites += recencyWeight(favorite.timestamp, now);
      item.uniqueUsers.add(favorite.userId);
      item.lastActivity = Math.max(item.lastActivity, Date.parse(String(favorite.timestamp)));
    }

    // A rating is a vote signal; the average rating remains a separate quality metric.
    for (const row of ratings) {
      const serviceId = String(row.service_id ?? "");
      const userId = userIdOf(row);
      if (!activeServiceIds.has(serviceId) || !userId || isOwner(serviceId, userId)) continue;

      const item = metricBucket(metrics, serviceId);
      item.ratingVotes += recencyWeight(row.updated_at, now);
      item.uniqueUsers.add(userId);
      item.lastActivity = Math.max(item.lastActivity, Date.parse(String(row.updated_at)));

      const reviewDate = Date.parse(String(row.review_created_at ?? ""));
      if (
        typeof row.review_text === "string" &&
        row.review_text.trim().length >= 3 &&
        Number.isFinite(reviewDate) &&
        reviewDate >= now - PERIOD_DAYS * 86_400_000
      ) {
        item.reviews += recencyWeight(row.review_created_at, now);
      }
    }

    const allMetrics = [...metrics.entries()].map(([id, value]) => ({
      id,
      clicks: Number(value.clicks ?? 0),
      favorites: Number(value.favorites ?? 0),
      ratingVotes: Number(value.ratingVotes ?? 0),
      views: Number(value.views ?? 0),
      reviews: Number(value.reviews ?? 0),
      uniqueUsers: (value.uniqueUsers as Set<string>).size,
      lastActivity: Number(value.lastActivity ?? 0),
    }));

    const maxByMetric = {
      clicks: Math.max(0, ...allMetrics.map(item => item.clicks)),
      favorites: Math.max(0, ...allMetrics.map(item => item.favorites)),
      ratingVotes: Math.max(0, ...allMetrics.map(item => item.ratingVotes)),
      views: Math.max(0, ...allMetrics.map(item => item.views)),
      reviews: Math.max(0, ...allMetrics.map(item => item.reviews)),
    };

    const ranked = allMetrics
      .filter(item => item.uniqueUsers >= MIN_UNIQUE_USERS)
      .map(item => {
        const normalized = (key: keyof typeof maxByMetric) =>
          maxByMetric[key] > 0
            ? Math.log1p(item[key]) / Math.log1p(maxByMetric[key])
            : 0;

        const score =
          normalized("clicks") * WEIGHTS.clicks +
          normalized("favorites") * WEIGHTS.favorites +
          normalized("ratingVotes") * WEIGHTS.ratingVotes +
          normalized("views") * WEIGHTS.views +
          normalized("reviews") * WEIGHTS.reviews;

        return { ...item, score };
      })
      .sort((a, b) =>
        b.score - a.score ||
        b.lastActivity - a.lastActivity ||
        a.id.localeCompare(b.id)
      );

    const serviceById = new Map(
      services.map(row => [String(row.id), {
        category: String(row.category_slug ?? "vpn"),
        type: row.type_slug ? String(row.type_slug) : null,
      }]),
    );

    const topIds = (items: typeof ranked) => items.slice(0, 4).map(item => item.id);
    const featuredByCategory: Record<string, string[]> = {};
    const featuredByType: Record<string, string[]> = {};
    const featuredByCategoryType: Record<string, string[]> = {};

    for (const item of ranked) {
      const dimensions = serviceById.get(item.id);
      if (!dimensions) continue;
      const category = dimensions.category;
      if (!featuredByCategory[category]) featuredByCategory[category] = [];
      if (featuredByCategory[category].length < 4) featuredByCategory[category].push(item.id);

      if (dimensions.type) {
        if (!featuredByType[dimensions.type]) featuredByType[dimensions.type] = [];
        if (featuredByType[dimensions.type].length < 4) featuredByType[dimensions.type].push(item.id);
        const categoryTypeKey = `${category}:${dimensions.type}`;
        if (!featuredByCategoryType[categoryTypeKey]) featuredByCategoryType[categoryTypeKey] = [];
        if (featuredByCategoryType[categoryTypeKey].length < 4) featuredByCategoryType[categoryTypeKey].push(item.id);
      }
    }

    return json(
      {
        ok: true,
        period_days: PERIOD_DAYS,
        scoring_version: 1,
        featured_ids: topIds(ranked),
        featured_by_category: featuredByCategory,
        featured_by_type: featuredByType,
        featured_by_category_type: featuredByCategoryType,
        scored_services: ranked.length,
      },
      200,
      { "Cache-Control": "public, max-age=300, stale-while-revalidate=60" },
    );
  } catch (error) {
    console.error("Catalog popularity failed", error instanceof Error ? error.message : "unknown");
    return json({ ok: false, error: "Popularity service unavailable" }, 502);
  }
});
