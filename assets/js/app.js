(() => {
document.addEventListener("gesturestart", event => event.preventDefault(), { passive: false });
document.addEventListener("gesturechange", event => event.preventDefault(), { passive: false });
document.addEventListener("touchmove", event => {
  if (event.touches.length > 1) event.preventDefault();
}, { passive: false, capture: true });
const tg = window.Telegram?.WebApp;
const FINDER_ENTITY_OWNER_ID = 7838131644;
function syncFinderEntityVisibility() {
  const group = document.getElementById("finder-entity-menu-group");
  const row = document.getElementById("finder-entity-menu-row");
  const allowed = Number(tg?.initDataUnsafe?.user?.id || 0) === FINDER_ENTITY_OWNER_ID;
  if (group) group.hidden = !allowed;
  if (row) row.hidden = !allowed;
  return allowed;
}
syncFinderEntityVisibility();
const THEME_KEY = "vpn-finder-theme";
let themePreference = (() => {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" || saved === "system" ? saved : "dark";
  } catch (_) { return "dark"; }
})();
function resolvedAppTheme() {
  if (themePreference === "light" || themePreference === "dark") return themePreference;
  if (tg?.colorScheme === "light" || tg?.colorScheme === "dark") return tg.colorScheme;
  try { return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"; }
  catch (_) { return "dark"; }
}
try {
  if (typeof tg?.disableVerticalSwipes === "function") tg.disableVerticalSwipes();
} catch (_) {}
const ownerPromoNativeButton = tg?.BottomButton || tg?.MainButton || null;
let nativeButtonMode = "hidden";
function applyNativeButtonParams(params) {
  if (!ownerPromoNativeButton) return;
  if (typeof ownerPromoNativeButton.setParams === "function") {
    ownerPromoNativeButton.setParams(params);
    return;
  }
  // Backward compatibility with Telegram clients exposing the legacy MainButton API.
  if (typeof params.text === "string") ownerPromoNativeButton.setText?.(params.text);
  if (params.color) ownerPromoNativeButton.setColor?.(params.color);
  if (params.text_color) ownerPromoNativeButton.setTextColor?.(params.text_color);
  if (params.is_active === true) ownerPromoNativeButton.enable?.();
  else if (params.is_active === false) ownerPromoNativeButton.disable?.();
  if (params.is_visible === true) ownerPromoNativeButton.show?.();
  else if (params.is_visible === false) ownerPromoNativeButton.hide?.();
}
function getOwnerPromoPlanLabel() {
  const selected = document.querySelector('#screen-owner-promo [data-owner-plan][aria-checked="true"]');
  if (!selected) return t("Подключить сервис");
  const price = String(selected.dataset.price || "").trim();
  const period = String(selected.dataset.period || "").trim();
  if (!/^\d+$/.test(price) || !period) return t("Подключить сервис");
  const formattedPrice = price.replace(/(\d)(?=(\d{3})+(?!\d))/g, "$1 ");
  return `Подключить за ${formattedPrice} ₽ на ${period}`;
}
window.finderGetOwnerPromoPlanLabel = getOwnerPromoPlanLabel;
function setNativeButton(mode) {
  nativeButtonMode = mode;
  if (!ownerPromoNativeButton) return;
  const labels = {
    "owner-promo": getOwnerPromoPlanLabel(),
    "provider-submit": t("Отправить заявку"),
    "support-stars": t("Поддержать Stars"),
    "support-crypto": t("Поддержать TON"),
    "support-payhot": t("Перейти к оплате")
  };
  if (!labels[mode]) {
    try { applyNativeButtonParams({ is_active: false, is_visible: false }); } catch (_) {}
    ownerPromoNativeButton.hide?.();
    return;
  }
  try {
    applyNativeButtonParams({
      text: labels[mode],
      color: mode === "wallet-disconnect" ? "#E53935" : (tg?.themeParams?.button_color || "#3390EC"),
      text_color: tg?.themeParams?.button_text_color || "#FFFFFF",
      has_shine_effect: true,
      is_active: true,
      is_visible: true
    });
  } catch (error) {
    console.error("[VPN Finder] Native button setup error:", error);
  }
}
window.finderSetNativeButton = setNativeButton;
window.addEventListener("finder:wallet-status", () => {
  if (document.querySelector("#screen-wallet.active")) setNativeButton("hidden");
});
function handleNativeButtonClick() {
  if (nativeButtonMode === "owner-promo") showScreen("owners", "owner-promo");
  else if (nativeButtonMode === "provider-submit") {
    const form = byId("provider-form");
    if (typeof form?.requestSubmit === "function") form.requestSubmit();
    else form?.querySelector('button[type="submit"]')?.click();
  } else if (nativeButtonMode === "support-stars") {
    startStarsPayment();
  } else if (nativeButtonMode === "support-crypto") {
    startTonSupportPayment();
  } else if (nativeButtonMode === "support-payhot") {
    openPayHotSupport();
  } else if (nativeButtonMode === "wallet-disconnect") {
    window.finderDisconnectWallet?.();
  }
}
if (ownerPromoNativeButton) {
  try {
    applyNativeButtonParams({
      text: t("Добавить сервис"),
      color: tg?.themeParams?.button_color || "#3390EC",
      text_color: tg?.themeParams?.button_text_color || "#FFFFFF",
      has_shine_effect: true,
      is_active: true,
      is_visible: false
    });
  } catch (error) {
    console.error("[VPN Finder] Native button initialization error:", error);
  }
  try {
    if (typeof tg?.onEvent === "function") {
      tg.onEvent("mainButtonClicked", handleNativeButtonClick);
    } else {
      ownerPromoNativeButton.onClick?.(handleNativeButtonClick);
    }
  } catch (error) {
    console.error("[VPN Finder] Native button click registration error:", error);
  }
}
const applyTelegramColors = () => {
  // Keep the Mini App canvas and Telegram's native chrome in the selected color scheme.
  const scheme = resolvedAppTheme();
  const supportCanvasActive = document.body.classList.contains("support-screen-active");
  const appBg = supportCanvasActive
    ? (scheme === "light" ? "#FFFFFF" : "#000000")
    : (scheme === "light" ? "#F2F3F5" : "#202124");
  document.documentElement.dataset.theme = scheme;
  document.documentElement.style.colorScheme = scheme;
  document.documentElement.style.backgroundColor = appBg;
  document.body.style.backgroundColor = appBg;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.setAttribute("content", appBg);
  try {
    tg?.setHeaderColor(appBg);
    tg?.setBackgroundColor(appBg);
    tg?.setBottomBarColor?.(appBg);
  } catch (_) {}
};
applyTelegramColors();
if (tg) {
  // Telegram may repaint its native header after a theme transition.
  // Reapply our fixed graphite color after the client finishes that update.
  const reapplyTelegramColors = () => {
    applyTelegramColors();
    window.requestAnimationFrame(() => {
      applyTelegramColors();
      window.setTimeout(applyTelegramColors, 100);
    });
  };
  tg.onEvent?.("themeChanged", reapplyTelegramColors);
  tg.onEvent?.("viewportChanged", applyTelegramColors);
  const syncTelegramFullscreenClass = () => {
    document.body.classList.toggle("telegram-fullscreen", Boolean(tg.isFullscreen));
  };
  tg.onEvent?.("fullscreenChanged", syncTelegramFullscreenClass);
  syncTelegramFullscreenClass();

  const isTelegramPageReload = (() => {
    try {
      const navigation = performance.getEntriesByType("navigation")[0];
      return navigation?.type === "reload";
    } catch (_) {
      return false;
    }
  })();
  let telegramReadySent = false;
  const signalTelegramReady = () => {
    if (telegramReadySent) return;
    telegramReadySent = true;
    try { tg.ready(); } catch (_) {}
    // Telegram may restore its default native bottom bar during a WebView reload.
    // Reapply only on an actual page reload; keep the first-launch sequence unchanged.
    if (isTelegramPageReload) {
      window.requestAnimationFrame(() => {
        applyTelegramColors();
        window.setTimeout(applyTelegramColors, 120);
      });
    }
  };
  const supportsFullscreen = typeof tg.requestFullscreen === "function" &&
    (typeof tg.isVersionAtLeast !== "function" || tg.isVersionAtLeast("8.0"));

  if (supportsFullscreen && !tg.isFullscreen) {
    let fullscreenStartupFinished = false;
    const finishFullscreenStartup = () => {
      if (fullscreenStartupFinished) return;
      fullscreenStartupFinished = true;
      signalTelegramReady();
    };
    tg.onEvent?.("fullscreenChanged", () => {
      syncTelegramFullscreenClass();
      if (tg.isFullscreen) finishFullscreenStartup();
    });
    tg.onEvent?.("fullscreenFailed", () => {
      // Keep the best available expanded layout if this Telegram client rejects fullscreen.
      try { tg.expand(); } catch (_) {}
      finishFullscreenStartup();
    });
    try {
      // Request fullscreen before telling Telegram to reveal the Mini App.
      // This keeps the initial Telegram loading surface visible during the mode switch.
      tg.requestFullscreen();
      // Keep Telegram's native loading surface in place until fullscreen is
      // actually active. Revealing the WebView on a timer causes the splash
      // to appear in the old viewport and jump when fullscreen finishes.
      if (tg.isFullscreen) finishFullscreenStartup();
    } catch (_) {
      try { tg.expand(); } catch (_) {}
      finishFullscreenStartup();
    }
  } else {
    if (!supportsFullscreen && !tg.isFullscreen) {
      try { tg.expand(); } catch (_) {}
    }
    signalTelegramReady();
  }
  // Protect users from accidentally closing the Mini App.
  try {
    if (typeof tg.enableClosingConfirmation === "function") {
      tg.enableClosingConfirmation();
    }
  } catch (_) {}
}
const startupSplashStartedAt = performance.now();
let startupSplashFinished = false;
let startupCatalogReady = false;
const revealStartupApp = () => {
  if (startupSplashFinished) return;
  startupSplashFinished = true;
  const splash = document.getElementById("startup-splash");
  if (!splash) {
    document.body.classList.add("app-ready");
    return;
  }
  document.body.classList.add("startup-reveal");
  const entranceRemaining = Math.max(0, 560 - (performance.now() - startupSplashStartedAt));
  window.setTimeout(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        splash.classList.add("is-leaving");
        window.setTimeout(() => {
          splash.remove();
          document.body.classList.add("app-ready");
          document.body.classList.remove("startup-reveal");
        }, 380);
      });
    });
  }, entranceRemaining);
};
const finishStartupSplash = () => {
  startupCatalogReady = true;
  revealStartupApp();
};

const SUPABASE_URL = "https://januqesxribuqzmmmdun.supabase.co";
const SUPABASE_KEY = "sb_publishable_BaYxtXvRZCmfEzMHJbSCog_ebs4k6oK";
window.FinderSupabaseConfig = Object.freeze({ url: SUPABASE_URL, publishableKey: SUPABASE_KEY });
const SERVICE_RATINGS_URL = SUPABASE_URL + "/functions/v1/service-ratings";
const ANALYTICS_SESSION_KEY = "vpn-finder-analytics-session";
const ANALYTICS_SESSION_ACTIVITY_KEY = "vpn-finder-analytics-session-activity";
const ANALYTICS_SESSION_IDLE_MS = 30 * 60 * 1000;
const ANALYTICS_OWNER_TELEGRAM_ID = 7838131644;
function analyticsSessionToken() {
  const now = Date.now();
  try {
    const lastActivity = Number(localStorage.getItem(ANALYTICS_SESSION_ACTIVITY_KEY) || 0);
    let token = localStorage.getItem(ANALYTICS_SESSION_KEY);
    if (!token || !Number.isFinite(lastActivity) || now - lastActivity >= ANALYTICS_SESSION_IDLE_MS) {
      token = crypto.randomUUID();
      localStorage.setItem(ANALYTICS_SESSION_KEY, token);
    }
    localStorage.setItem(ANALYTICS_SESSION_ACTIVITY_KEY, String(now));
    return token;
  } catch (_) { return crypto.randomUUID(); }
}
let analyticsToken = analyticsSessionToken();
let analyticsAccessChecked = false;
let analyticsDashboardLoading = false;
async function trackEvent(eventName, eventData = {}, serviceId = null) {
  if (!tg?.initData) return;
  try {
    // Ensure the Telegram profile exists before writing rows that reference it.
    await syncTelegramProfile();
    if (!profileReady) return;
    analyticsToken = analyticsSessionToken();
    await fetch(SUPABASE_URL + "/functions/v1/analytics-ingest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        initData: tg.initData,
        session_token: analyticsToken,
        event_name: eventName,
        event_data: eventData,
        service_id: serviceId,
        source: new URLSearchParams(window.location.search).get("utm_source") || "telegram",
        medium: new URLSearchParams(window.location.search).get("utm_medium") || "miniapp",
        campaign: new URLSearchParams(window.location.search).get("utm_campaign") || "",
        referrer_host: (() => { try { return document.referrer ? new URL(document.referrer).hostname : ""; } catch (_) { return ""; } })()
      })
    });
  } catch (_) { /* Statistics must never interrupt the Mini App. */ }
}
let analyticsRuntimeErrorCount = 0;
window.addEventListener("error", () => {
  if (analyticsRuntimeErrorCount >= 5) return;
  analyticsRuntimeErrorCount += 1;
  trackEvent("client_error", { kind: "window_error" });
});
window.addEventListener("unhandledrejection", () => {
  if (analyticsRuntimeErrorCount >= 5) return;
  analyticsRuntimeErrorCount += 1;
  trackEvent("client_error", { kind: "unhandled_rejection" });
});
window.addEventListener("load", () => {
  const navigation = performance.getEntriesByType("navigation")[0];
  if (!navigation) return;
  // loadEventEnd may still be 0 while the load event is being dispatched.
  // performance.now() here measures navigation start -> completed window load.
  const loadMs = Math.round(performance.now());
  const domMs = Math.round(navigation.domContentLoadedEventEnd || 0);
  const responseMs = Math.round(navigation.responseEnd || 0);
  if (loadMs > 0) trackEvent("app_performance", {
    metric_version: 2,
    measurement: "window_load",
    load_ms: loadMs,
    dom_ms: domMs,
    response_ms: responseMs
  });
}, { once: true });
let analyticsPeriod = "30d";
let analyticsTab = "overview";
const analyticsCache = new Map();
function renderStatisticsDashboard(result) {
  const root = byId("analytics-dashboard");
  if (!root) return;
  const summary = result.summary || {};
  const fmt = new Intl.NumberFormat(appLocale());
  const dateTime = value => {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return {time:"-",date:"-"};
    return {
      time:new Intl.DateTimeFormat(appDateLocale(),{timeZone:"Europe/Moscow",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(date),
      date:new Intl.DateTimeFormat(appDateLocale(),{timeZone:"Europe/Moscow",day:"2-digit",month:"2-digit",year:"numeric"}).format(date)
    };
  };
  const percent = (part,total) => total ? Math.round(part/total*100) + "%" : "—";
  const periodOptions = [["today","Сегодня"],["7d","7 дней"],["30d","30 дней"],["all","Всё время"]];
  const tabs = [["overview","Обзор"],["audience","Аудитория"],["funnel","Воронка"],["services","VPN-сервисы"],["finance","Финансы"],["sources","Источники"],["geo","География"],["technical","Техника"]];
  const cards = [
    ["Всего пользователей",summary.total_users],
    ["Новые за период",summary.new_users],
    ["Активные за период",summary.active_users],
    ["Вернувшиеся",summary.returning_users],
    ["Активные за 24 часа",summary.active_24h],
    ["Активные за 7 дней",summary.active_7d],
    ["Активные за 30 дней",summary.active_30d],
    ["Партнёрские переходы",summary.clicks]
  ];
  const userRows = (result.users||[]).slice(0,30).map(item=>{
    const profile=item.profile||{};
    const name=[profile.first_name,profile.last_name].filter(Boolean).join(" ")||"—";
    const stamp=dateTime(item.last_seen_at);
    return '<article class="analytics-list-item"><div class="analytics-list-main"><strong>'+esc(name)+'</strong><span>'+esc(profile.username?"@"+profile.username:String(item.telegram_id||"—"))+'</span></div><div class="analytics-list-meta"><span>'+t("Источник")+": "+esc(item.source||"—")+'</span><time><span>'+stamp.time+'</span><span>'+stamp.date+'</span></time></div></article>';
  }).join("");
  const clickRows=(result.clicks||[]).slice(0,30).map(item=>{
    const stamp=dateTime(item.clicked_at);
    const service=(result.services||[]).find(s=>s.id===item.service_id);
    return '<article class="analytics-list-item"><div class="analytics-list-main"><strong>'+esc(service?.name||item.service_id||"—")+'</strong><span>'+esc(String(item.telegram_id||"—"))+'</span></div><time class="analytics-list-time"><span>'+stamp.time+'</span><span>'+stamp.date+'</span></time></article>';
  }).join("");
  const eventRows=(result.events||[]).slice(0,35).map(item=>{
    const stamp=dateTime(item.occurred_at);
    const service=(result.services||[]).find(s=>s.id===item.service_id);
    const labels={app_open:"Открытие приложения",screen_view:"Просмотр экрана",search:"Поиск",filter_change:"Изменение фильтра",service_view:"Просмотр VPN",favorite_add:"Добавление в избранное",favorite_remove:"Удаление из избранного",compare_add:"Добавление к сравнению",compare_remove:"Удаление из сравнения",connect_click:"Переход к провайдеру",language_change:"Смена языка",contact_submit:"Сообщение отправлено",provider_submit:"Заявка отправлена",client_error:"Ошибка JavaScript",app_performance:"Время загрузки"};
    return '<article class="analytics-list-item"><div class="analytics-list-main"><strong>'+t(labels[item.event_name]||item.event_name)+'</strong><span>'+esc(String(item.telegram_id||"—"))+(service?" · "+esc(service.name):"")+'</span></div><time class="analytics-list-time"><span>'+stamp.time+'</span><span>'+stamp.date+'</span></time></article>';
  }).join("");
  const funnel=summary.funnel||{};
  const funnelRows=[["Открыли приложение",funnel.opened||0],["Посмотрели VPN",funnel.viewed||0],["Перешли к провайдеру",funnel.clicked||0]];
  const maxFunnel=Math.max(1,...funnelRows.map(row=>row[1]));
  const serviceRows=(result.services||[]).map(item=>'<article class="analytics-list-item"><div class="analytics-list-main"><strong>'+esc(item.name)+'</strong><span>'+t("Просмотры")+": "+fmt.format(item.views||0)+" · "+t("Пользователи")+": "+fmt.format(item.active_users||0)+'</span></div><strong class="analytics-list-metric">'+fmt.format(item.clicks||0)+'</strong></article>').join("");
  const sourceRows=(result.sources||[]).map(item=>'<article class="analytics-list-item"><div class="analytics-list-main"><strong>'+esc(item.source||"unknown")+'</strong><span>'+t("Сессии")+'</span></div><strong class="analytics-list-metric">'+fmt.format(item.sessions||0)+'</strong></article>').join("");
  const growth=(result.growth||[]);
  const maxGrowth=Math.max(1,...growth.map(item=>item.count||0));
  const growthBars=growth.length?growth.map(item=>'<div class="analytics-growth-row"><time>'+esc(item.date.slice(5))+'</time><span><i style="width:'+Math.max(2,(item.count/maxGrowth)*100)+'%"></i></span><b>'+fmt.format(item.count)+'</b></div>').join(""):'<p class="analytics-empty">Пока нет данных о новых регистрациях за 30 дней</p>';
  root.innerHTML =
    '<div class="analytics-controls"><div class="analytics-periods">'+periodOptions.map(([key,label])=>'<button type="button" data-analytics-period="'+key+'" class="'+(analyticsPeriod===key?'is-active':'')+'">'+t(label)+'</button>').join("")+'</div>'+
    '<div class="analytics-tabs">'+tabs.map(([key,label])=>'<button type="button" data-analytics-tab="'+key+'" class="'+(analyticsTab===key?'is-active':'')+'">'+t(label)+'</button>').join("")+'</div></div>'+
    '<section class="analytics-panel" data-analytics-panel="overview" '+(analyticsTab!=="overview"?"hidden":"")+'><div class="analytics-summary">'+cards.map(([label,value])=>'<article><strong>'+fmt.format(Number(value||0))+'</strong><span>'+t(label)+'</span></article>').join("")+'</div><div class="analytics-section"><h2>'+t("Рост аудитории за 30 дней")+'</h2><div class="analytics-growth">'+growthBars+'</div></div><div class="analytics-section"><h2>'+t("Последние партнёрские переходы")+'</h2><div class="analytics-list">'+(clickRows||'<p class="analytics-empty">—</p>')+'</div></div></section>'+
    '<section class="analytics-panel" data-analytics-panel="audience" '+(analyticsTab!=="audience"?"hidden":"")+'><div class="analytics-summary">'+[["Всего пользователей",summary.total_users],["Новые за период",summary.new_users],["Активные за период",summary.active_users],["Вернувшиеся",summary.returning_users],["Активные 24 часа",summary.active_24h],["Активные 7 дней",summary.active_7d],["Активные 30 дней",summary.active_30d]].map(([label,value])=>'<article><strong>'+fmt.format(Number(value||0))+'</strong><span>'+t(label)+'</span></article>').join("")+'</div><div class="analytics-section"><h2>'+t("Последние пользователи")+'</h2><div class="analytics-list">'+(userRows||'<p class="analytics-empty">—</p>')+'</div></div></section>'+
    '<section class="analytics-panel" data-analytics-panel="funnel" '+(analyticsTab!=="funnel"?"hidden":"")+'><div class="analytics-section"><h2>'+t("Путь пользователя")+'</h2><div class="analytics-funnel">'+funnelRows.map((row,index)=>'<article><div><span>'+(index+1)+'. '+t(row[0])+'</span><strong>'+fmt.format(row[1])+'</strong></div><i><b style="width:'+((row[1]/maxFunnel)*100)+'%"></b></i><small>'+(index===0?"100%":percent(row[1],funnelRows[0][1]))+'</small></article>').join("")+'</div><p class="analytics-note">'+t("Переход к VPN-провайдеру не означает подтверждённое подключение или покупку.")+'</p></div></section>'+
    '<section class="analytics-panel" data-analytics-panel="services" '+(analyticsTab!=="services"?"hidden":"")+'><div class="analytics-section"><h2>'+t("Эффективность VPN-сервисов")+'</h2><div class="analytics-list">'+(serviceRows||'<p class="analytics-empty">—</p>')+'</div></div></section>'+
    '<section class="analytics-panel" data-analytics-panel="finance" '+(analyticsTab!=="finance"?"hidden":"")+'><div class="analytics-placeholder"><strong>'+t("Финансовая аналитика")+'</strong><p>'+t("Раздел будет активирован после подключения подтверждённых партнёрских конверсий и данных о выплатах. Переходы по ссылкам не считаются доходом.")+'</p></div></section>'+
    '<section class="analytics-panel" data-analytics-panel="sources" '+(analyticsTab!=="sources"?"hidden":"")+'><div class="analytics-section"><h2>'+t("Источники трафика по сессиям")+'</h2><div class="analytics-list">'+(sourceRows||'<p class="analytics-empty">—</p>')+'</div><p class="analytics-note">'+t("Для точной атрибуции используйте UTM-метки в ссылках запуска.")+'</p></div></section>'+
    '<section class="analytics-panel" data-analytics-panel="geo" '+(analyticsTab!=="geo"?"hidden":"")+'><div class="analytics-placeholder"><strong>'+t("География пока не собирается")+'</strong><p>'+t("В текущих данных нет подтверждённой страны пользователя. Язык Telegram не используется как географический признак.")+'</p></div></section>'+
    '<section class="analytics-panel" data-analytics-panel="technical" '+(analyticsTab!=="technical"?"hidden":"")+'><div class="analytics-summary"><article><strong>'+fmt.format(summary.events||0)+'</strong><span>'+t("События за период")+'</span></article><article><strong>'+fmt.format(summary.sessions||0)+'</strong><span>'+t("Сессии за период")+'</span></article><article><strong>'+fmt.format(summary.errors||0)+'</strong><span>'+t("Ошибки JavaScript")+'</span></article><article><strong>'+(summary.avg_load_ms==null?"—":fmt.format(summary.avg_load_ms)+" ms")+'</strong><span>'+t("Среднее время загрузки")+'</span></article></div><p class="analytics-note">'+t("Ошибки браузера ограничены пятью событиями на один запуск приложения. Время загрузки измеряется по Navigation Timing API.")+'</p><div class="analytics-section"><h2>'+t("Последние события")+'</h2><div class="analytics-list">'+(eventRows||'<p class="analytics-empty">—</p>')+'</div></div></section>'+
    '<div class="analytics-updated">'+t("Обновлено")+": "+dateTime(new Date().toISOString()).time+" · "+t("Автообновление раз в час")+'</div>';
  if (!root.dataset.analyticsBound) {
    root.dataset.analyticsBound="true";
    root.addEventListener("click",event=>{
      const periodButton=event.target.closest("[data-analytics-period]");
      if(periodButton){analyticsPeriod=periodButton.dataset.analyticsPeriod;loadStatisticsDashboard(true);return;}
      const tabButton=event.target.closest("[data-analytics-tab]");
      if(tabButton){analyticsTab=tabButton.dataset.analyticsTab;root.querySelectorAll("[data-analytics-tab]").forEach(button=>button.classList.toggle("is-active",button===tabButton));root.querySelectorAll("[data-analytics-panel]").forEach(panel=>panel.hidden=panel.dataset.analyticsPanel!==analyticsTab);}
    });
  }
}
async function loadStatisticsDashboard(force = false) {
  const root=byId("analytics-dashboard");
  const menuRow=byId("analytics-menu-row");
  const inboxMenuRow=byId("support-inbox-menu-row");
  const monitoringMenuRow=byId("monitoring-menu-row");
  const reviewModerationMenuRow=byId("review-moderation-menu-row");
  const managementGroup=byId("profile-management-group");
  const isOwner=Number(tg?.initDataUnsafe?.user?.id||0)===ANALYTICS_OWNER_TELEGRAM_ID;
  if(menuRow)menuRow.hidden=!isOwner;
  if(inboxMenuRow)inboxMenuRow.hidden=!isOwner;
  if(monitoringMenuRow)monitoringMenuRow.hidden=!isOwner;
  if(reviewModerationMenuRow)reviewModerationMenuRow.hidden=!isOwner;
  if(managementGroup)managementGroup.hidden=!isOwner;
  if(!isOwner){if(root)root.textContent=t("Нет доступа к статистике.");return;}
  if(!root||analyticsDashboardLoading)return;
  if(!tg?.initData){root.textContent=t("Откройте приложение в Telegram, чтобы посмотреть статистику.");return;}
  const cached=analyticsCache.get(analyticsPeriod);
  if(!force&&cached&&Date.now()-cached.loadedAt<60*60*1000){renderStatisticsDashboard(cached.data);return;}
  analyticsDashboardLoading=true;
  root.classList.add("is-loading");
  try{
    const response=await fetch(SUPABASE_URL+"/functions/v1/analytics-admin",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({initData:tg.initData,period:analyticsPeriod})
    });
    const result=await response.json().catch(()=>null);
    if(!response.ok||!result?.ok){if(menuRow)menuRow.hidden=true;root.textContent=t("Нет доступа к статистике.");return;}
    analyticsAccessChecked=true;
    if(menuRow)menuRow.hidden=false;
    analyticsCache.set(analyticsPeriod,{data:result,loadedAt:Date.now()});
    renderStatisticsDashboard(result);
  }catch(_){root.textContent=t("Не удалось загрузить статистику.");}
  finally{root.classList.remove("is-loading");analyticsDashboardLoading=false;}
}

function monitoringDate(value) {
  if (!value) return "Пока нет данных";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(appDateLocale(), {
    timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).format(date);
}
function renderMonitoringDashboard(data) {
  const root = byId("monitoring-dashboard");
  if (!root) return;
  const snapshot = data.snapshot || {};
  const settings = data.settings || {};
  const incidents = Array.isArray(data.incidents) ? data.incidents : [];
  const runs = Array.isArray(data.runs) ? data.runs : [];
  const active = incidents.filter(item => item.status === "active");
  const latestRun = type => runs.find(item => item.check_type === type) || null;
  const runState = (type, maxAgeMs) => {
    const run = latestRun(type);
    if (!run) return { status: "unknown", detail: "История проверок отсутствует", run: null };
    const stamp = Date.parse(run.finished_at || run.started_at || "");
    if (!Number.isFinite(stamp)) return { status: "unknown", detail: "Время последней проверки не определено", run };
    const age = Date.now() - stamp;
    if (run.status !== "ok") return { status: "warning", detail: "Последняя проверка завершилась ошибкой", run };
    if (age > maxAgeMs) return { status: "unknown", detail: "Результат устарел · " + monitoringDate(run.finished_at || run.started_at), run };
    return { status: "healthy", detail: "Проверено · " + monitoringDate(run.finished_at || run.started_at), run };
  };
  const technicalState = runState("technical", 15 * 60 * 1000);
  const securityState = runState("security", 15 * 60 * 1000);
  const businessState = runState("business", 2 * 60 * 60 * 1000);
  const healthChecks = [
    { key: "technical", label: "Технические проверки", status: technicalState.status, detail: technicalState.detail },
    { key: "security", label: "Аудит безопасности", status: securityState.status, detail: securityState.detail },
    { key: "business", label: "Бизнес-мониторинг", status: businessState.status, detail: businessState.detail }
  ];
  const securityActivity = data.security_activity || null;
  const securityEvents = Array.isArray(data.security_events) ? data.security_events : [];
  const securityActivityError = data.security_activity_error === true || !securityActivity;
  const activityFindingsForAudit = Array.isArray(securityActivity?.findings) ? securityActivity.findings : [];
  const audit = securityActivity ? {
    generated_at: securityActivity.generated_at,
    counts: {
      critical: activityFindingsForAudit.filter(item => item.severity === "critical").length,
      warning: activityFindingsForAudit.filter(item => item.severity === "warning").length,
      info: activityFindingsForAudit.filter(item => item.severity === "info").length
    },
    findings: activityFindingsForAudit
  } : null;
  const checkCritical = healthChecks.some(item => item.status === "critical");
  const checkWarning = healthChecks.some(item => item.status === "warning");
  const checkUnknown = healthChecks.some(item => item.status === "unknown");
  const critical = active.some(item => item.severity === "critical") || checkCritical;
  const unknown = checkUnknown;
  const stateLabel = critical ? "Критическая проблема" : active.length || checkWarning ? "Есть предупреждения" : unknown ? "Статус не подтверждён" : "Система работает";
  const stateClass = critical ? "is-critical" : active.length || checkWarning ? "is-warning" : unknown ? "is-unknown" : "is-ok";
  const lastRun = runs[0];
  const fmt = new Intl.NumberFormat(appLocale());
  const healthStatusLabel = status => status === "healthy" ? "В норме" : status === "warning" ? "Внимание" : status === "critical" ? "Проблема" : "Нет данных";
  const healthRows = healthChecks.length ? healthChecks.map(item =>
    '<div class="monitoring-health-row"><span class="monitoring-health-name"><i class="monitoring-health-dot ' + esc(item.status) + '"></i><strong>' + esc(item.label) + '</strong></span><span class="monitoring-health-state ' + esc(item.status) + '">' + healthStatusLabel(item.status) + '</span><small>' + esc(item.detail || "") + '</small></div>'
  ).join("") : '<p class="monitoring-empty">Нет подтверждённых результатов. Проверки ещё не запускались или последний запуск завершился ошибкой.</p>';
  const auditFindings = Array.isArray(audit?.findings) ? audit.findings : [];
  const actionableAuditFindings = auditFindings.filter(item => item.severity === "critical" || item.severity === "warning");
  const informationalAuditFindings = auditFindings.filter(item => item.severity === "info");
  const renderAuditFinding = item =>
    '<div class="monitoring-health-row"><span class="monitoring-health-name"><i class="monitoring-health-dot ' + esc(item.severity) + '"></i><strong>' + esc(item.title) + '</strong></span><span class="monitoring-health-state ' + esc(item.severity) + '">' + (item.severity === "critical" ? "Критично" : item.severity === "warning" ? "Внимание" : "Информация") + '</span><small>' + esc(item.description || "") + '</small></div>';
  const auditRows = actionableAuditFindings.length
    ? actionableAuditFindings.map(renderAuditFinding).join("")
    : '<p class="monitoring-empty">Критических угроз и предупреждений по результатам аудита нет.</p>';
  const auditInfoRows = informationalAuditFindings.map(renderAuditFinding).join("");
  const auditGuidance = actionableAuditFindings.some(item => String(item.title || "").includes("pg_net"))
    ? '<p class="monitoring-note">Обнаружено расширение pg_net в публичной схеме. Это замечание конфигурации, а не подтверждение взлома или утечки. Сначала проверяются зависимости и cron-задачи. Автоматически переносить или отключать расширение нельзя.</p>'
    : actionableAuditFindings.length
      ? '<p class="monitoring-note">Эти замечания требуют технической проверки. Само наличие предупреждения не означает, что данные были перехвачены. Изменения защиты будут выполняться только после проверки последствий.</p>'
      : '';
  const activityCounts = securityActivity?.counts || {};
  const activityFindings = Array.isArray(securityActivity?.findings) ? securityActivity.findings : [];
  const activityRows = activityFindings.length ? activityFindings.map(item =>
    '<div class="monitoring-health-row"><span class="monitoring-health-name"><i class="monitoring-health-dot ' + esc(item.severity) + '"></i><strong>' + esc(item.title) + '</strong></span><span class="monitoring-health-state ' + esc(item.severity) + '">' + (item.severity === "critical" ? "Критично" : "Внимание") + '</span><small>' + esc(item.description || "") + '</small></div>'
  ).join("") : '<p class="monitoring-empty">' + (securityActivityError ? "Не удалось получить данные журнала безопасности." : "За последние 5 минут подозрительные события не зарегистрированы.") + '</p>';
  const eventLabels = { auth_invalid_initdata: "Неверная Telegram-авторизация", admin_access_denied: "Попытка доступа к функциям владельца", message_access_denied: "Попытка доступа к чужому сообщению", profile_not_registered: "Профиль Telegram не зарегистрирован", analytics_rate_limited: "Превышен лимит аналитики", affiliate_rate_limited: "Превышен лимит переходов", webhook_invalid_secret: "Неверный секрет Telegram webhook", service_error: "Внутренняя ошибка сервиса", request_rate_limit_observed: "Превышена обычная частота запросов" };
  const eventResponses = {
    auth_invalid_initdata: "Запрос отклонён: Telegram-подпись не прошла проверку. Доступ не предоставлен.",
    admin_access_denied: "Запрос отклонён: проверка прав владельца не пройдена.",
    message_access_denied: "Запрос отклонён: доступ к чужому сообщению запрещён.",
    profile_not_registered: "Операция не продолжена: профиль не зарегистрирован. Это может быть штатным при первом входе.",
    analytics_rate_limited: "Сработал лимит аналитики: запрос ограничен.",
    affiliate_rate_limited: "Сработал лимит переходов: запрос ограничен.",
    webhook_invalid_secret: "Webhook-запрос отклонён: секрет не совпал. При повторениях проверьте конфигурацию webhook.",
    service_error: "Техническая ошибка. Она сама по себе не доказывает атаку или перехват данных; требуется диагностика.",
    request_rate_limit_observed: "Наблюдатель зафиксировал превышение частоты запросов. В режиме наблюдения запросы не блокировались."
  };
  const securityEventRows = securityEvents.length ? securityEvents.map(item =>
    '<div class="monitoring-security-event"><span class="monitoring-health-dot ' + esc(item.severity) + '"></span><div><strong>' + esc(eventLabels[item.event_type] || item.event_type) + '</strong><small>' + esc(item.endpoint || "") + (item.reason ? " · " + esc(item.reason) : "") + '</small><small>' + esc(eventResponses[item.event_type] || "Действие защиты не определено: требуется проверка события.") + '</small></div><time>' + monitoringDate(item.created_at) + '</time></div>'
  ).join("") : '<p class="monitoring-empty">' + (securityActivityError ? "История событий недоступна." : "Записанных событий пока нет.") + '</p>';
  const incidentRows = incidents.length ? incidents.map(item => {
    const level = item.severity === "critical" ? "Критично" : item.severity === "warning" ? "Внимание" : "Информация";
    return '<article class="monitoring-incident ' + (item.status === "resolved" ? "is-resolved" : "") + '"><div class="monitoring-incident-top"><strong>' + esc(item.title) + '</strong><span class="monitoring-severity ' + esc(item.severity) + '">' + level + '</span></div><p>' + esc(item.description) + '</p><div class="monitoring-incident-meta"><span>' + (item.status === "active" ? "Активно" : "Устранено") + '</span><time>' + monitoringDate(item.last_seen_at) + '</time><span>Повторений: ' + fmt.format(item.occurrences || 1) + '</span></div></article>';
  }).join("") : '<p class="monitoring-empty">Инцидентов пока нет. Система будет сохранять здесь обнаруженные отклонения.</p>';
  const settingRows = [
    ["technical_enabled", "Техническое состояние", "Доступность приёма событий, ошибки и скорость загрузки"],
    ["business_enabled", "Партнёрские переходы", "Падение общего числа переходов и переходов по отдельным VPN"],
    ["audience_enabled", "Активность аудитории", "Существенное снижение числа активных пользователей"],
    ["quality_enabled", "Качество данных", "События без Telegram ID и некорректные данные"]
  ];
  const settingsHtml = settingRows.map(([key, label, description]) =>
    '<label class="monitoring-setting"><span><strong>' + label + '</strong><small>' + description + '</small></span><input type="checkbox" data-monitoring-setting="' + key + '" ' + (settings[key] !== false ? "checked" : "") + '></label>'
  ).join("");
  const p95 = snapshot.p95_load_ms_24h == null ? "Нет данных" : fmt.format(Math.round(Number(snapshot.p95_load_ms_24h))) + " мс";
  const statusFrom = items => {
    const statuses = items.map(item => item.status);
    if (statuses.includes("critical")) return "critical";
    if (statuses.includes("warning")) return "warning";
    if (!statuses.length || statuses.includes("unknown")) return "unknown";
    return "healthy";
  };
  const statusText = status => status === "healthy" ? "В норме" : status === "warning" ? "Внимание" : status === "critical" ? "Проблема" : "Не проверено";
  const serviceChecks = healthChecks.filter(item => item.key === "technical" || item.key === "business");
  const securityChecks = healthChecks.filter(item => item.key === "security");
  const serviceStatus = statusFrom(serviceChecks);
  const securityStatus = Number(audit?.counts?.critical || 0) > 0 || securityChecks.some(item => item.status === "critical") ? "critical" : Number(audit?.counts?.warning || 0) > 0 || securityChecks.some(item => item.status === "warning") ? "warning" : statusFrom(securityChecks);
  const performanceSamples = Number(snapshot.performance_samples_24h || 0);
  const performanceStatus = Number(snapshot.errors_1h || 0) >= Number(settings.error_threshold || 5) ? "warning" : performanceSamples ? "healthy" : "unknown";
  const backupCheck = null;
  const backupStatus = "unknown";
  const serviceHealthy = serviceChecks.filter(item => item.status === "healthy").length;
  const serviceDetail = serviceChecks.length ? serviceHealthy + " из " + serviceChecks.length + " проверок в норме" : "Нет подтверждённых проверок";
  const securityDetail = securityActivityError ? securityState.detail : "Критических: " + Number(audit?.counts?.critical || 0) + " · предупреждений: " + Number(audit?.counts?.warning || 0);
  const performanceDetail = performanceSamples ? "p95 загрузки: " + p95 + " · ошибок за час: " + fmt.format(snapshot.errors_1h || 0) : "Пока нет пользовательских измерений";
  const backupDetail = "Автоматическая проверка восстановления не настроена";
  const activeIncidentRows = active.length ? active.map(item => {
    const auditDetails = item.fingerprint === "security_audit_warning" ? auditFindings.filter(finding => finding.severity === "warning").map(finding => finding.title + ": " + finding.description).join(" ") : "";
    const description = [item.description, auditDetails].filter(Boolean).join(" ");
    const level = item.severity === "critical" ? "Критично" : item.severity === "warning" ? "Внимание" : "Информация";
    return '<article class="monitoring-incident"><div class="monitoring-incident-top"><strong>' + esc(item.title) + '</strong><span class="monitoring-severity ' + esc(item.severity) + '">' + level + '</span></div><p>' + esc(description) + '</p><div class="monitoring-incident-meta"><span>Активно</span><time>' + monitoringDate(item.last_seen_at) + '</time><span>Повторений: ' + fmt.format(item.occurrences || 1) + '</span></div></article>';
  }).join("") : '<p class="monitoring-empty">Активных проблем не обнаружено.</p>';
  const backupNotice = '<div class="monitoring-attention-note"><strong>Резервное восстановление не проверено</strong><span>Автоматический тест восстановления пока не настроен. Это отдельное ограничение, оно не отменяет результаты технических проверок.</span></div>';
  root.innerHTML =
    '<div class="monitoring-toolbar"><span class="monitoring-status ' + stateClass + '"><i></i>' + stateLabel + '</span><button type="button" class="monitoring-action" data-monitoring-action="refresh">Обновить</button></div>' +
    '<div class="monitoring-overview-grid">' +
      '<article class="monitoring-overview-card ' + serviceStatus + '"><span>Сервисы</span><strong>' + statusText(serviceStatus) + '</strong><small>' + esc(serviceDetail) + '</small></article>' +
      '<article class="monitoring-overview-card ' + securityStatus + '"><span>Безопасность</span><strong>' + statusText(securityStatus) + '</strong><small>' + esc(securityDetail) + '</small></article>' +
      '<article class="monitoring-overview-card ' + performanceStatus + '"><span>Производительность</span><strong>' + (performanceStatus === "unknown" ? "Ожидает трафика" : statusText(performanceStatus)) + '</strong><small>' + esc(performanceDetail) + '</small></article>' +
      '<article class="monitoring-overview-card ' + backupStatus + '"><span>Сохранность данных</span><strong>' + statusText(backupStatus) + '</strong><small>' + esc(backupDetail) + '</small></article>' +
    '</div>' +
    '<section class="monitoring-panel"><div class="monitoring-panel-heading"><h2>Требует внимания</h2><span>' + fmt.format(active.length + (backupStatus === "healthy" ? 0 : 1)) + '</span></div><div class="monitoring-incident-list">' + activeIncidentRows + backupNotice + '</div></section>' +
    '<section class="monitoring-panel"><div class="monitoring-panel-heading"><h2>Уведомления</h2><span>Telegram владельцу</span></div>' +
      '<div class="monitoring-schedule"><span>Критические проблемы</span><strong>Сразу</strong></div>' +
      '<div class="monitoring-schedule"><span>Предупреждения</span><strong>В отчёте · 10:00 МСК</strong></div>' +
      '<div class="monitoring-schedule"><span>Последняя проверка</span><strong>' + monitoringDate(lastRun?.finished_at || lastRun?.started_at) + '</strong></div>' +
      '<button type="button" class="connect-button monitoring-primary-action" data-monitoring-action="test" ' + (data.telegram_configured ? "" : "disabled") + '>Отправить тестовое уведомление</button>' +
    '</section>' +
    '<details class="monitoring-details"><summary>Технические подробности</summary><div class="monitoring-details-content">' +
      '<section class="monitoring-panel"><div class="monitoring-panel-heading"><h2>Проверки сервисов</h2><span>' + fmt.format(healthChecks.length) + '</span></div><div class="monitoring-health-list">' + healthRows + '</div></section>' +
      '<section class="monitoring-panel"><div class="monitoring-panel-heading"><h2>Аудит безопасности</h2><span>' + (audit?.generated_at ? monitoringDate(audit.generated_at) : "Нет данных") + '</span></div>' +
        '<div class="monitoring-summary monitoring-security-summary"><article><span>Критические</span><strong>' + fmt.format(audit?.counts?.critical || 0) + '</strong></article><article><span>Предупреждения</span><strong>' + fmt.format(audit?.counts?.warning || 0) + '</strong></article><article><span>Информация</span><strong>' + fmt.format(audit?.counts?.info || 0) + '</strong></article></div>' +
        auditGuidance +
        '<div class="monitoring-health-list">' + auditRows + '</div>' +
        (informationalAuditFindings.length ? '<details class="monitoring-details"><summary>Информационные замечания · ' + fmt.format(informationalAuditFindings.length) + ' · действий не требуется</summary><div class="monitoring-details-content"><p class="monitoring-note">Эти записи описывают настройки доступа и включённую защиту. Они не являются подтверждёнными уязвимостями. Например, закрытые таблицы доступны серверной роли, но не имеют прямого доступа для anon/authenticated.</p><div class="monitoring-health-list">' + auditInfoRows + '</div></div></details>' : '') +
        '</section>' +
      '<section class="monitoring-panel"><div class="monitoring-panel-heading"><h2>Подозрительная активность</h2><span>' + (securityActivity?.generated_at ? monitoringDate(securityActivity.generated_at) : "Нет данных") + '</span></div>' +
        '<div class="monitoring-summary monitoring-security-summary"><article><span>Неверная авторизация</span><strong>' + fmt.format(activityCounts.invalid_auth || 0) + '</strong></article><article><span>Отказы в доступе</span><strong>' + fmt.format(activityCounts.denied || 0) + '</strong></article><article><span>Webhook</span><strong>' + fmt.format(activityCounts.webhook_invalid_secret || 0) + '</strong></article><article><span>Внутренние ошибки</span><strong>' + fmt.format(activityCounts.service_errors || 0) + '</strong></article><article><span>Лимиты</span><strong>' + fmt.format(activityCounts.rate_limited || 0) + '</strong></article></div>' +
        '<div class="monitoring-health-list">' + activityRows + '</div><div class="monitoring-security-events">' + securityEventRows + '</div>' +
        '<p class="monitoring-note">Проверяются события за последние 5 минут. Запросы с неверной авторизацией и без прав отклоняются на сервере. Наблюдатель частоты фиксирует превышения, но пока не блокирует запросы. Исходные IP не сохраняются: используется HMAC-отпечаток. Внутренняя ошибка сама по себе не означает перехват данных.</p></section>' +
      '<section class="monitoring-panel"><div class="monitoring-panel-heading"><h2>Показатели</h2><span>Динамика</span></div>' +
        '<div class="monitoring-metric"><span>Ошибки за час</span><strong>' + fmt.format(snapshot.errors_1h || 0) + '</strong></div>' +
        '<div class="monitoring-metric"><span>Последнее событие</span><strong>' + monitoringDate(snapshot.last_event_at) + '</strong></div>' +
        '<div class="monitoring-metric"><span>Последняя успешная запись</span><strong>' + monitoringDate(snapshot.last_ingest_success_at) + '</strong></div>' +
        '<div class="monitoring-metric"><span>p95 загрузки приложения</span><strong>' + p95 + '</strong></div>' +
        '<p class="monitoring-note">Отсутствие событий нормально до появления аудитории. Скорость приложения будет оцениваться по реальным измерениям.</p></section>' +
      '<section class="monitoring-panel"><div class="monitoring-panel-heading"><h2>Настройки уведомлений</h2><span>Дополнительно</span></div>' + settingsHtml +
        '<div class="monitoring-schedule"><span>Технические проверки</span><strong>Каждые 5 минут</strong></div><div class="monitoring-schedule"><span>Аудит безопасности</span><strong>Каждые 5 минут</strong></div><div class="monitoring-schedule"><span>Бизнес-показатели</span><strong>Каждый час</strong></div><div class="monitoring-schedule"><span>Утренний отчёт</span><strong>Ежедневно в 10:00 МСК</strong></div>' +
        '<p class="monitoring-note">Критические проблемы отправляются сразу. Предупреждения включаются в ежедневную сводку. Повторы одного инцидента не создают новые сообщения.</p></section>' +
      '<section class="monitoring-panel"><div class="monitoring-panel-heading"><h2>История инцидентов</h2><span>' + fmt.format(incidents.length) + '</span></div><div class="monitoring-incident-list">' + incidentRows + '</div></section>' +
      '<section class="monitoring-panel"><div class="monitoring-panel-heading"><h2>История проверок</h2><span>Последние 20</span></div>' +
        (runs.length ? runs.map(item => '<div class="monitoring-run"><span>' + (item.check_type === "technical" ? "Техническая" : item.check_type === "security" ? "Аудит безопасности" : "Бизнес") + '</span><strong class="' + (item.status === "ok" ? "is-ok" : "is-warning") + '">' + (item.status === "ok" ? "Успешно" : "Ошибка") + '</strong><time>' + monitoringDate(item.finished_at || item.started_at) + '</time></div>').join("") : '<p class="monitoring-empty">Проверки ещё не запускались.</p>') +
      '</section>' +
    '</div></details>';
  if (!root.dataset.monitoringBound) {
    root.dataset.monitoringBound = "true";
    root.addEventListener("click", async event => {
      const button = event.target.closest("[data-monitoring-action]");
      if (!button) return;
      const action = button.dataset.monitoringAction;
      if (action === "refresh") { await loadMonitoringDashboard(true); return; }
      if (action === "test") {
        button.disabled = true;
        button.textContent = "Отправляем…";
        try {
          const response = await fetch(SUPABASE_URL + "/functions/v1/monitoring-admin", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode: "test", initData: tg?.initData || "" })
          });
          const result = await response.json().catch(() => null);
          button.textContent = response.ok && result?.ok ? "Тест отправлен" : "Не удалось отправить";
        } catch (_) { button.textContent = "Не удалось отправить"; }
        window.setTimeout(() => { button.disabled = false; button.textContent = "Отправить тестовое уведомление"; }, 2400);
      }
    });
    root.addEventListener("change", async event => {
      const input = event.target.closest("[data-monitoring-setting]");
      if (!input) return;
      const key = input.dataset.monitoringSetting;
      input.disabled = true;
      try {
        const response = await fetch(SUPABASE_URL + "/functions/v1/monitoring-admin", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "update_settings", initData: tg?.initData || "", [key]: input.checked })
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.ok) throw new Error("Settings update failed");
      } catch (_) { input.checked = !input.checked; }
      finally { input.disabled = false; }
    });
  }
}
async function loadMonitoringDashboard(force = false) {
  const root = byId("monitoring-dashboard");
  if (!root) return;
  const isOwner = Number(tg?.initDataUnsafe?.user?.id || 0) === ANALYTICS_OWNER_TELEGRAM_ID;
  if (!isOwner) { root.textContent = t("Нет доступа к мониторингу."); return; }
  if (!tg?.initData) { root.textContent = t("Откройте приложение в Telegram, чтобы посмотреть мониторинг."); return; }
  if (root.dataset.loading === "true") return;
  root.dataset.loading = "true";
  root.classList.add("is-loading");
  if (force || !root.dataset.loaded) root.innerHTML = '<div class="monitoring-loading">Загружаем состояние системы…</div>';
  try {
    const response = await fetch(SUPABASE_URL + "/functions/v1/monitoring-admin", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "dashboard", initData: tg.initData })
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) throw new Error("Monitoring dashboard request failed");
    try {
      const securityResponse = await fetch(SUPABASE_URL + "/functions/v1/security-monitor", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "dashboard", initData: tg.initData })
      });
      const securityResult = await securityResponse.json().catch(() => null);
      if (securityResponse.ok && securityResult?.ok) {
        result.security_activity = securityResult.activity;
        result.security_events = securityResult.events;
        result.security_activity_error = false;
      } else result.security_activity_error = true;
    } catch (_) { result.security_activity_error = true; }
    renderMonitoringDashboard(result);
    root.dataset.loaded = "true";
  } catch (_) {
    root.innerHTML = '<div class="monitoring-empty">Не удалось загрузить мониторинг. Попробуйте обновить экран.</div><button type="button" class="monitoring-action" data-monitoring-action="refresh">Повторить</button>';
  } finally {
    root.classList.remove("is-loading");
    root.dataset.loading = "false";
  }
}

window.setInterval(()=>{
  if(document.visibilityState==="visible"&&byId("screen-analytics")?.classList.contains("active"))loadStatisticsDashboard(true);
},60*60*1000);
document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="visible"&&byId("screen-analytics")?.classList.contains("active")){
    const cached=analyticsCache.get(analyticsPeriod);
    if(!cached||Date.now()-cached.loadedAt>=60*60*1000)loadStatisticsDashboard(true);
  }
});

const byId = id => document.getElementById(id);
const LANGUAGE_KEY = "vpn-finder-language";
const SUPPORT_SOUND_KEY = "vpn-finder-support-sounds";
let supportSoundsEnabled = true;
let supportSoundContext = null;
try { supportSoundsEnabled = localStorage.getItem(SUPPORT_SOUND_KEY) !== "0"; } catch (_) {}
function updateSupportSoundToggle() {
  const toggle = byId("notifications-master-toggle");
  if (toggle) {
    const enabled = Object.keys(DEFAULT_NOTIFICATION_PREFERENCES || {}).every(key => notificationPreferences[key] === true) && supportSoundsEnabled;
    updateNotificationSwitch(toggle, enabled);
    toggle.disabled = notificationSettingsBusy;
  }
}
function unlockSupportSound() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!supportSoundContext || supportSoundContext.state === "closed") {
      supportSoundContext = new AudioContextClass();
    }
    if (supportSoundContext.state === "suspended") {
      supportSoundContext.resume().catch(() => {});
    }
  } catch (_) { /* Audio is optional and must never interrupt chat. */ }
}
// Keep this listener active: iOS may suspend Web Audio again after app switching.
document.addEventListener("pointerdown", unlockSupportSound, { capture: true, passive: true });
document.addEventListener("touchstart", unlockSupportSound, { capture: true, passive: true });
document.addEventListener("keydown", unlockSupportSound, { capture: true });
function playChatSendSound() {
  if (!supportSoundsEnabled) return;
  unlockSupportSound();
  const context = supportSoundContext;
  if (!context) return;
  const play = () => {
    if (!supportSoundsEnabled || context.state !== "running") return;
    const startAt = context.currentTime + 0.006;
    // A compact, soft descending "swoosh/click" inspired by native mobile send feedback.
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const filter = context.createBiquadFilter();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(1480, startAt);
    oscillator.frequency.exponentialRampToValueAtTime(720, startAt + 0.075);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2600, startAt);
    filter.frequency.exponentialRampToValueAtTime(1250, startAt + 0.075);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.045, startAt + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.095);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + 0.1);
  };
  if (context.state === "running") play();
  else context.resume().then(play).catch(() => {});
}
function playSupportNotificationSound() {
  if (!supportSoundsEnabled || !supportSoundContext) return;
  const play = () => {
    if (!supportSoundsEnabled || supportSoundContext?.state !== "running") return;
    const context = supportSoundContext;
    const startAt = context.currentTime + 0.012;
    [[880, 0], [1174.66, 0.045]].forEach(([frequency, offset]) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, startAt + offset);
      gain.gain.setValueAtTime(0.0001, startAt + offset);
      gain.gain.exponentialRampToValueAtTime(0.026, startAt + offset + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + offset + 0.17);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(startAt + offset);
      oscillator.stop(startAt + offset + 0.18);
    });
  };
  if (supportSoundContext.state === "running") play();
  else supportSoundContext.resume().then(play).catch(() => {});
}
let notificationToggleAudio = null;
function playNotificationToggleSound(enabled) {
  if (!enabled) return;
  try {
    if (!notificationToggleAudio) {
      notificationToggleAudio = new Audio("https://raw.githubusercontent.com/rob-paprocki/iOS-System-Sounds/335171c0895f1147ca6aa222ce8caa65b60c2900/Current/Ringtones%20%26%20Alert%20Tones/Encore%20Infinitum/Antic%20Encore%20Infinitum.caf");
      notificationToggleAudio.preload = "auto";
      notificationToggleAudio.volume = 0.38;
    }
    notificationToggleAudio.pause();
    notificationToggleAudio.currentTime = 0;
    const playback = notificationToggleAudio.play();
    if (playback && typeof playback.catch === "function") playback.catch(() => {});
  } catch (_) { /* Optional toggle sound must never interrupt settings. */ }
}
const DEFAULT_NOTIFICATION_PREFERENCES = {
  support_replies_enabled: true,
  news_enabled: true,
  important_enabled: true,
};
let notificationPreferences = { ...DEFAULT_NOTIFICATION_PREFERENCES };
let notificationSettingsBusy = false;
let notificationSettingsLoading = false;
let notificationTargetState = null;
let persistedNotificationPreferences = { ...DEFAULT_NOTIFICATION_PREFERENCES };
let persistedSupportSoundsEnabled = supportSoundsEnabled;
let notificationThumbSpringPosition = null;
let notificationThumbSpringTarget = 0;
let notificationThumbSpringVelocity = 0;
let notificationThumbSpringRunning = false;
function animateNotificationThumb(button, enabled) {
  const thumb = button?.querySelector(".notification-setting-switch i");
  if (!thumb) return;
  const target = enabled ? 22 : 0;
  if (notificationThumbSpringPosition === null) {
    notificationThumbSpringPosition = target;
    notificationThumbSpringTarget = target;
    thumb.style.transform = `translateX(${target}px)`;
    return;
  }
  if (target === notificationThumbSpringTarget) return;
  notificationThumbSpringTarget = target;
  if (!notificationThumbSpringRunning) {
    notificationThumbSpringRunning = true;
    const tick = () => {
      // Match the navigation lens' damped spring constants.
      const stiffness = 0.15;
      const damping = 0.75;
      const force = (notificationThumbSpringTarget - notificationThumbSpringPosition) * stiffness;
      notificationThumbSpringVelocity = (notificationThumbSpringVelocity + force) * damping;
      notificationThumbSpringPosition += notificationThumbSpringVelocity;
      if (Math.abs(notificationThumbSpringVelocity) < 0.1 &&
          Math.abs(notificationThumbSpringTarget - notificationThumbSpringPosition) < 0.1) {
        notificationThumbSpringPosition = notificationThumbSpringTarget;
        notificationThumbSpringVelocity = 0;
      }
      thumb.style.transform = `translateX(${notificationThumbSpringPosition.toFixed(3)}px)`;
      if (notificationThumbSpringVelocity !== 0 ||
          Math.abs(notificationThumbSpringTarget - notificationThumbSpringPosition) >= 0.1) {
        requestAnimationFrame(tick);
      } else {
        thumb.style.transform = `translateX(${notificationThumbSpringTarget}px)`;
        notificationThumbSpringRunning = false;
      }
    };
    requestAnimationFrame(tick);
  }
}
function updateNotificationSwitch(button, enabled) {
  if (!button) return;
  const nextState = enabled ? "true" : "false";
  const previousState = button.getAttribute("aria-pressed");
  if (notificationThumbSpringPosition === null) {
    notificationThumbSpringPosition = previousState === "true" ? 22 : 0;
    notificationThumbSpringTarget = notificationThumbSpringPosition;
    const initialThumb = button.querySelector(".notification-setting-switch i");
    if (initialThumb) initialThumb.style.transform = `translateX(${notificationThumbSpringPosition}px)`;
  }
  button.setAttribute("aria-pressed", nextState);
  if (previousState !== nextState) animateNotificationThumb(button, enabled);
  button.classList.toggle("is-muted", !enabled);
  button.setAttribute("aria-busy", notificationSettingsBusy || notificationSettingsLoading ? "true" : "false");
}
function areAllNotificationsEnabled() {
  return Object.keys(DEFAULT_NOTIFICATION_PREFERENCES).every(key => notificationPreferences[key] === true) && supportSoundsEnabled;
}
function renderNotificationSettings() {
  const toggle = byId("notifications-master-toggle");
  updateNotificationSwitch(toggle, areAllNotificationsEnabled());
  // Keep the control tappable while requests are in flight; queued state changes are saved in order.
  if (toggle) toggle.disabled = false;
  const status = byId("notification-settings-status");
  if (status) status.hidden = !status.textContent;
}
async function loadNotificationSettings() {
  notificationSettingsLoading = true;
  renderNotificationSettings();
  const status = byId("notification-settings-status");
  if (status) { status.hidden = true; status.textContent = ""; }
  try {
    const result = await supportRequest("notification_settings_get");
    persistedNotificationPreferences = { ...DEFAULT_NOTIFICATION_PREFERENCES, ...(result.preferences || {}) };
    if (notificationTargetState === null) {
      notificationPreferences = { ...persistedNotificationPreferences };
    }
  } catch (_) {
    if (status) {
      status.textContent = t("Не удалось загрузить настройки.");
      status.hidden = false;
    }
  } finally {
    notificationSettingsLoading = false;
    renderNotificationSettings();
    if (notificationTargetState !== null) persistNotificationSettings();
  }
}
async function persistNotificationSettings() {
  if (notificationSettingsBusy || notificationSettingsLoading || notificationTargetState === null) return;
  notificationSettingsBusy = true;
  renderNotificationSettings();
  const status = byId("notification-settings-status");
  if (status) { status.hidden = true; status.textContent = ""; }
  try {
    while (notificationTargetState !== null) {
      const target = notificationTargetState;
      notificationTargetState = null;
      try {
        for (const key of Object.keys(DEFAULT_NOTIFICATION_PREFERENCES)) {
          await supportRequest("notification_settings_update", { [key]: target });
        }
        persistedNotificationPreferences = Object.fromEntries(
          Object.keys(DEFAULT_NOTIFICATION_PREFERENCES).map(key => [key, target])
        );
        persistedSupportSoundsEnabled = target;
      } catch (_) {
        // If a newer tap arrived, finish by saving that newer state instead of reverting the UI.
        if (notificationTargetState !== null) continue;
        notificationPreferences = { ...persistedNotificationPreferences };
        supportSoundsEnabled = persistedSupportSoundsEnabled;
        try { localStorage.setItem(SUPPORT_SOUND_KEY, persistedSupportSoundsEnabled ? "1" : "0"); } catch (_) {}
        if (status) {
          status.textContent = t("Не удалось сохранить настройки. Попробуйте ещё раз.");
          status.hidden = false;
        }
      }
    }
  } finally {
    notificationSettingsBusy = false;
    renderNotificationSettings();
  }
}
function toggleAllNotifications() {
  const enabled = !areAllNotificationsEnabled();
  try { haptic(); } catch (_) { /* Haptics must never block the switch. */ }
  notificationPreferences = Object.fromEntries(
    Object.keys(DEFAULT_NOTIFICATION_PREFERENCES).map(key => [key, enabled])
  );
  supportSoundsEnabled = enabled;
  playNotificationToggleSound(enabled);
  notificationTargetState = enabled;
  try { localStorage.setItem(SUPPORT_SOUND_KEY, enabled ? "1" : "0"); } catch (_) {}
  const status = byId("notification-settings-status");
  if (status) { status.hidden = true; status.textContent = ""; }
  renderNotificationSettings();
  persistNotificationSettings();
}
document.addEventListener("click", event => {
  const toggle = event.target instanceof Element ? event.target.closest("#notifications-master-toggle") : null;
  if (toggle) toggleAllNotifications();
});


const translations = {
  ru: {},
  id: {}, pt: {}, vi: {}, uk: {}, ar: {}, fa: {}, es: {}, de: {}, ja: {},
  zh: {
    "Пока нет оценок":"暂无评分","Пока нет отзывов. Будьте первым.":"暂无评价，来发表第一条评价吧。",
    "Оценить сервис":"评价服务","Отзывы":"评价","Написать отзыв":"撰写评价","Изменить отзыв":"修改评价","Ваш отзыв":"您的评价","Ваша оценка":"您的评分","Отзыв":"评价",
    "Расскажите о скорости, стабильности и удобстве сервиса":"分享您对速度、稳定性和使用体验的看法","Опубликовать":"发布",
    "Один отзыв на пользователя для каждого сервиса. Его можно изменить позже.":"每位用户对每项服务只能提交一条评价，之后可以修改。",
    "Отзыв должен содержать от 3 до 1000 символов.":"评价内容须为 3 至 1000 个字符。","Не удалось сохранить отзыв. Попробуйте ещё раз.":"评价保存失败，请重试。",
    "Сначала выберите оценку от 1 до 5.":"请先选择 1 至 5 星评分。","Отзыв должен содержать не менее 3 символов.":"评价至少需要 3 个字符。",
    "Поставить оценку":"评分","Проверено":"已验证","Не проверено":"未经验证","Нужна проверка":"需要复核","От ":"起价 ","Тарифы в боте":"套餐请在机器人中查看","Звуки":"声音","Звуки приложения":"应用声音","Уведомления и звуки":"通知与声音",
    "Уведомления":"通知","Ответы поддержки":"客服回复","Новости VPN Finder":"VPN Finder 动态","Важные сообщения":"重要消息",
    "Не удалось загрузить настройки.":"无法加载设置。","Не удалось сохранить настройки. Попробуйте ещё раз.":"设置保存失败，请重试。",
    "Вкл.":"开启","Выкл.":"关闭","Ответ поддержки":"客服回复","Новое сообщение от команды VPN Finder.":"您收到一条来自 VPN Finder 团队的新消息。",
    "Новое сообщение":"新消息","Вам написали в поддержку VPN Finder.":"VPN Finder 客服向您发送了消息。","Открыть":"打开","Закрыть":"关闭",
    "Ошибки JavaScript":"JavaScript 错误","Сегодня":"今天","7 дней":"近 7 天","30 дней":"近 30 天","Всё время":"全部时间",
    "Обзор":"概览","Аудитория":"用户群体","Воронка":"转化漏斗","VPN-сервисы":"VPN 服务","Финансы":"财务","География":"地区","Техника":"技术",
    "Новые за период":"期间新增","Активные за период":"期间活跃","Вернувшиеся":"回访用户","Активные за 24 часа":"24 小时活跃用户",
    "Активные за 7 дней":"7 天活跃用户","Активные за 30 дней":"30 天活跃用户","Рост аудитории за 30 дней":"近 30 天用户增长",
    "Последние партнёрские переходы":"最近的合作链接点击","Последние пользователи":"最近用户","Путь пользователя":"用户路径",
    "Открыли приложение":"打开应用","Посмотрели VPN":"查看 VPN","Перешли к провайдеру":"跳转至服务提供商","Просмотры":"浏览量","Пользователи":"用户",
    "Финансовая аналитика":"财务分析","Источники трафика по сессиям":"按会话统计流量来源","Для точной атрибуции используйте UTM-метки в ссылках запуска.":"如需准确归因，请在启动链接中使用 UTM 参数。",
    "География пока не собирается":"暂未收集地理位置","События за период":"期间事件","Сессии за период":"期间会话","Последние события":"最近事件","Обновлено":"已更新",
    "Автообновление раз в час":"每小时自动更新","Изменение фильтра":"筛选条件已更改","Просмотр VPN":"查看 VPN",
    "Добавление в избранное":"已添加到收藏","Удаление из избранного":"已从收藏中移除","Добавление к сравнению":"已加入对比",
    "Удаление из сравнения":"已从对比中移除","Переход к провайдеру":"跳转至服务提供商","Просмотр экрана":"查看页面",
    "Язык":"语言","Русский":"Русский","English":"English","Выберите язык приложения":"选择应用语言","简体中文":"简体中文",
    "Тема":"主题","Выберите тему приложения":"选择应用主题","Светлая":"浅色","Тёмная":"深色","Системная":"跟随系统",
    "Откройте приложение в Telegram, чтобы сменить язык.":"请在 Telegram 中打开应用以更改语言。",
    "Загрузка статистики…":"正在加载统计数据…","Нет доступа к статистике.":"无权查看统计数据。","Не удалось загрузить статистику.":"无法加载统计数据。",
    "Сессии":"会话","События":"事件","Переходы":"点击","Источники":"来源","Ключевые события":"关键事件","Открытие приложения":"打开应用",
    "Просмотр сервиса":"查看服务","Переход по ссылке":"打开合作链接","Сообщение отправлено":"消息已发送","Заявка отправлена":"申请已提交",
    "Статистика":"统计","Пользователи и сессии":"用户与会话","Пользователь":"用户","Источник":"来源","Активность":"活跃度",
    "Источники трафика":"流量来源","Тип":"类型","Статус":"状态","Сумма":"金额","Комиссия":"佣金",
    "Поиск":"搜索","Очистить поиск":"清除搜索","Популярное":"热门","Каналы":"频道","Боты":"机器人","Раскрыть":"展开","Свернуть":"收起","Посмотреть все":"查看全部",
    "Фильтры":"筛选","Все":"全部","Бесплатно":"免费","Сравнение":"对比","Избранное":"收藏","Профиль":"个人资料",
    "Загрузка профиля…":"正在加载个人资料…","Не удалось загрузить профиль":"无法加载个人资料","Откройте приложение через Telegram":"请通过 Telegram 打开应用",
    "Новости":"动态","Ваше сообщение":"您的消息","Название VPN":"VPN 名称","Контакт для связи":"联系信息","Выберите сервисы":"选择服务",
    "Стоимость":"价格","Платформы":"平台","Загрузка":"加载中","Отправляем…":"正在发送…","Поддержать проект":"支持项目",
    "Спасибо за поддержку VPN Finder!":"感谢您支持 VPN Finder！","Создаём счёт…":"正在创建付款单…","Оплата отменена":"支付已取消",
    "Сумма в USDT":"USDT 金额","Скопировать сумму":"复制金额","Минимальная сумма — 2,50 USDT.":"最低金额为 2.50 USDT。","Сумма скопирована.":"金额已复制。",
    "Каталог Finder":"Finder 目录","В этой категории пока нет сервисов":"此分类暂时没有服务","Сортировка:":"排序：","Сначала дешевле":"价格从低到高",
    "Топ":"排行榜","Разделы профиля":"个人资料栏目","Рейтинг ":"评分 ","Управление":"管理","Сообщение":"消息",
    "Новости. Есть новое обновление":"动态：有新更新","Поддержка":"客服支持","Настройки":"设置","О проекте":"关于","Информация":"信息",
    "Кошелёк":"钱包","Не подключён":"未连接","Подключён":"已连接","Недоступен":"不可用","Пополнить кошелёк":"收款",
    "Покажите QR-код отправителю или поделитесь адресом кошелька.":"向付款方展示此二维码或分享您的钱包地址。",
    "Ваш адрес TON":"您的 TON 地址","Адрес кошелька":"钱包地址","Копировать адрес":"复制地址","Поделиться адресом":"分享地址",
    "QR-код временно недоступен":"二维码暂时不可用","Общая стоимость активов":"资产总价值","Получить":"收款","Обозреватель":"区块浏览器",
    "Активы":"资产","Последние операции":"最近交易","Операций пока нет":"暂无交易","Отключить кошелёк":"断开钱包",
    "Подключите TON-кошелёк, чтобы видеть баланс, токены и историю операций.":"连接 TON 钱包以查看余额、代币和交易记录。",
    "Подключение защищено TON Connect":"连接由 TON Connect 提供保护","Не удалось загрузить данные":"无法加载数据","Повторить":"重试",
    "Слишком много запросов. Попробуйте позже.":"请求过于频繁，请稍后重试。","Сервис данных временно недоступен.":"数据服务暂时不可用。",
    "Детали операции":"交易详情","Действие":"操作","Скопировано":"已复制","Отключить кошелёк?":"断开钱包连接？","Отмена":"取消",
    "Сервис":"服务","Черновик":"草稿","Отправлена":"已提交","На проверке":"审核中","Нужны изменения":"需要修改","Одобрена":"已批准",
    "Опубликована":"已发布","Отклонена":"已拒绝","На модерации":"审核中","Активен":"已启用","Приостановлен":"已暂停",
    "Приглашение":"邀请","Отозвано":"已撤销","Откройте Mini App через Telegram.":"请通过 Telegram 打开 Mini App。",
    "Не удалось подтвердить Telegram.":"无法验证 Telegram 身份。","Не удалось выполнить запрос.":"请求执行失败。","Нужно внести изменения.":"需要进行修改。",
    "Уникальные":"独立用户","Подтверждённые":"已确认","Вручную":"手动","Импорт":"导入","Ожидает решения команды":"等待团队处理",
    "Ваши партнёрства":"您的合作项目","Описание не указано":"未填写描述","Тарифы:":"套餐：","Комиссия:":"佣金：","Скопировать ссылку":"复制链接",
    "Предложить изменения":"提交修改建议","Сервис ещё не добавлен.":"尚未添加服务。","Добавить VPN-сервис":"添加 VPN 服务","История изменений":"修改记录",
    "Изменений пока нет.":"暂无修改记录。","Мой VPN":"我的 VPN","Кабинет пока недоступен.":"管理面板暂不可用。","Исправить заявку":"修改申请",
    "Заявка":"申请","Сайт:":"网站：","Контакт:":"联系信息：","Возможности:":"功能：","Партнёрство:":"合作：","Комментарий:":"备注：",
    "Одобрить":"批准","Запросить изменения":"要求修改","Отклонить":"拒绝","Партнёрская ссылка для каталога":"目录合作链接","Новых заявок нет.":"暂无新申请。",
    "Изменения":"修改","Новых изменений нет.":"暂无新修改。","Пригласить владельца":"邀请服务所有者","Создать приглашение":"创建邀请",
    "Код приглашения · 7 дней":"邀请代码 · 有效期 7 天","Скопировать код":"复制代码","Заявки и модерация":"申请与审核","Партнёры":"合作伙伴",
    "Логотип":"标志","Убрать логотип":"移除标志","Минимальная цена":"最低价格","Валюта":"货币","Количество устройств":"设备数量",
    "Количество стран":"国家/地区数量","Пробный период, дней":"试用期（天）","Лимит трафика":"流量限制","Платформы · через запятую":"平台 · 用逗号分隔",
    "Тарифы · название — цена — срок":"套餐 · 名称 — 价格 — 时长","Возможности · по одной на строку":"功能 · 每行一项",
    "Поддерживается":"支持","Не поддерживается":"不支持","Условия возврата":"退款政策","Модель вознаграждения":"奖励模式",
    "Предлагаемый размер комиссии":"建议佣金比例","Валюта комиссии":"佣金货币","Способ подтверждения":"确认方式","Telegram для связи":"联系 Telegram",
    "Отправить на модерацию":"提交审核","Название партнёра":"合作伙伴名称","Telegram ID владельца":"所有者 Telegram ID",
    "Введите код приглашения.":"请输入邀请代码。","Приглашение принято.":"邀请已接受。","Приглашение создано.":"邀请已创建。",
    "Код приглашения скопирован.":"邀请代码已复制。","Ссылка скопирована.":"链接已复制。","Сначала добавьте VPN-сервис, чтобы открыть кабинет.":"请先添加 VPN 服务，再打开管理面板。",
    "Не удалось открыть изображение. Выберите PNG, JPG или WebP.":"无法打开图片，请选择 PNG、JPG 或 WebP 格式。",
    "Размер изображения слишком большой.":"图片文件过大。","Не удалось обработать изображение.":"无法处理图片。","Не удалось подготовить логотип в допустимом размере.":"无法将标志调整为允许的尺寸。",
    "Не удалось загрузить логотип.":"无法上传标志。","Отправляем на модерацию…":"正在提交审核…","Изменения отправлены на модерацию.":"修改内容已提交审核。",
    "Создаём приглашение…":"正在创建邀请…","Одобрить изменения?":"批准这些修改？","Отклонить?":"拒绝？","Запросить изменения?":"要求修改？",
    "Укажите партнёрскую ссылку для каталога.":"请填写目录合作链接。","Готово":"完成","Владельцам VPN":"面向 VPN 服务方",
    "Партнерам VPN Finder":"VPN Finder 合作伙伴","Подключить сервис":"接入服务","Кабинет партнёра":"合作伙伴管理面板",
    "Изменить данные":"修改资料","Название":"名称","Официальный сайт":"官方网站","Описание":"描述","Логотип · ссылка":"标志 · 链接",
    "Тарифы":"套餐","Проверка":"审核","Владелец":"所有者","Ошибка":"错误","Подключите кошелёк":"连接钱包",
    "Не удалось получить данные блокчейна.":"无法获取区块链数据。","Данные получены из TON-блокчейна":"数据来自 TON 区块链",
    "Тип операции":"交易类型","Дата":"日期","Токен не проверен":"代币未经验证","Для быстрого доступа добавьте":"添加到主屏幕，方便快速访问",
    "на экран «Домой».":"到主屏幕。","О VPN Finder":"关于 VPN Finder",
    "VPN Finder — независимый каталог сторонних VPN-сервисов. Он помогает пользователям знакомиться с сервисами и сравнивать опубликованные сведения о них.":"VPN Finder 是一个独立的第三方 VPN 服务目录，帮助用户发现服务并比较其公开信息。",
    "VPN Finder не предоставляет VPN-доступ, не управляет инфраструктурой сторонних сервисов и не продаёт их подписки. Каждый сервис самостоятельно отвечает за свою работу, условия и поддержку пользователей.":"VPN Finder 不提供 VPN 接入，不运营第三方服务基础设施，也不销售其订阅。各服务方自行负责其服务运行、条款及用户支持。",
    "Размещение VPN-сервиса":"VPN 服务上架","Порядок размещения":"上架流程","Связаться с нами":"联系我们","Связаться с поддержкой":"联系客户支持",
    "Поддержи VPN Finder":"支持 VPN Finder","USDT в сети TON":"TON 网络中的 USDT","USDT в сети TRON":"TRON 网络中的 USDT","Стоимость размещения":"上架费用",
    "Открыть кабинет":"打开管理面板","Возможности платформы":"平台功能","Предпросмотр логотипа":"标志预览",
    "Поддержка VPN Finder":"VPN Finder 客服支持","Перейти к оплате":"前往支付","Смена языка":"切换语言",
    "Бизнес-мониторинг":"业务监控","Система работает":"系统运行正常","Критическая проблема":"严重问题","Есть предупреждения":"存在警告",
    "Состояние системы":"系统状态","Автоматические проверки":"自动检查","Последнее событие":"最近事件","Пока нет данных":"暂无数据",
    "Автоматические уведомления":"自动通知","Активные проблемы":"当前问题","Отправить тестовое уведомление":"发送测试通知",
    "История инцидентов":"事件记录","Критично":"严重","Внимание":"注意","Информация":"信息","Активно":"进行中","Устранено":"已解决",
    "История проверок":"检查记录","Проверки ещё не запускались.":"尚未运行检查。","Не удалось загрузить мониторинг. Попробуйте обновить экран.":"无法加载监控信息，请刷新页面。",
    "Нет доступа к мониторингу.":"无权查看监控信息。","Откройте приложение в Telegram, чтобы посмотреть мониторинг.":"请在 Telegram 中打开应用以查看监控信息。",
    "Удалить":"删除","Отзыв ожидает проверки":"评价等待审核","Удалить отзыв":"删除评价",
    "Отзыв не прошёл модерацию. Вы можете отправить новую версию.":"评价未通过审核，您可以重新提交。","Отзыв отправлен на модерацию. Он появится после проверки.":"评价已提交审核，通过后将会显示。",
    "Не удалось выполнить действие. Попробуйте ещё раз.":"操作失败，请重试。","Удалить этот отзыв?":"删除这条评价？",
    "Не удалось удалить отзыв. Попробуйте ещё раз.":"无法删除评价，请重试。","Удалить ваш отзыв?":"删除您的评价？",
    "К последним сообщениям":"前往最新消息","Загружаем логотип…":"正在上传标志…","Текущий логотип":"当前标志",
    "TON Connect UI SDK не загружен":"TON Connect UI SDK 尚未加载"
  },

  en: {
    "Пока нет оценок":"No ratings yet","Пока нет отзывов. Будьте первым.":"No reviews yet. Be the first.",
    "Оценить сервис":"Rate this service","Отзывы":"Reviews","Написать отзыв":"Write a review",
    "Изменить отзыв":"Edit review","Ваш отзыв":"Your review","Ваша оценка":"Your rating",
    "Отзыв":"Review","Расскажите о скорости, стабильности и удобстве сервиса":"Share your experience with speed, stability and ease of use",
    "Опубликовать":"Publish","Один отзыв на пользователя для каждого сервиса. Его можно изменить позже.":"One review per user for each service. You can edit it later.",
    "Отзыв должен содержать от 3 до 1000 символов.":"Review must contain 3 to 1000 characters.",
    "Не удалось сохранить отзыв. Попробуйте ещё раз.":"Could not save your review. Please try again.",
    "Сначала выберите оценку от 1 до 5.":"Choose a rating from 1 to 5 first.",
    "Отзыв должен содержать не менее 3 символов.":"Review must contain at least 3 characters.",
    "Поставить оценку":"Rate","из 5":"out of 5","Пользователь":"User",
    "Проверено":"Verified","Нужна проверка":"Check needed","Не проверено":"Not checked",
    "Звуки":"Sounds","Звуки приложения":"App sounds","Уведомления и звуки":"Notifications and sounds","Уведомления":"Notifications","Ответы поддержки":"Support replies","Новости VPN Finder":"VPN Finder news","Важные сообщения":"Important messages","Не удалось загрузить настройки.":"Could not load settings.","Не удалось сохранить настройки. Попробуйте ещё раз.":"Could not save settings. Please try again.","Вкл.":"On","Выкл.":"Off","Ответ поддержки":"Support reply","Новое сообщение от команды VPN Finder.":"You have a new message from the VPN Finder team.","Новое сообщение":"New message","Вам написали в поддержку VPN Finder.":"You have a new message in VPN Finder support.","Открыть":"Open","Закрыть":"Close",
    "Ошибки JavaScript":"JavaScript errors","Среднее время загрузки":"Average load time",
    "Ошибки браузера ограничены пятью событиями на один запуск приложения. Время загрузки измеряется по Navigation Timing API.":"Browser errors are capped at five events per app launch. Load time is measured with the Navigation Timing API.",
    "Ошибка JavaScript":"JavaScript error","Время загрузки":"Load time",
    "Сегодня":"Today","7 дней":"7 days","30 дней":"30 days","Всё время":"All time",
    "Обзор":"Overview","Аудитория":"Audience","Воронка":"Funnel","VPN-сервисы":"VPN services",
    "Финансы":"Finances","География":"Geography","Техника":"Technical",
    "Новые за период":"New in period","Активные за период":"Active in period","Вернувшиеся":"Returning users",
    "Активные за 24 часа":"Active in 24 hours","Активные за 7 дней":"Active in 7 days","Активные за 30 дней":"Active in 30 days",
    "Активные 24 часа":"Active in 24 hours","Активные 7 дней":"Active in 7 days","Активные 30 дней":"Active in 30 days",
    "Рост аудитории за 30 дней":"Audience growth over 30 days","Последние партнёрские переходы":"Latest affiliate clicks",
    "Последние пользователи":"Recent users","Путь пользователя":"User journey","Открыли приложение":"Opened the app",
    "Посмотрели VPN":"Viewed a VPN","Перешли к провайдеру":"Clicked through to provider","Просмотры":"Views",
    "Пользователи":"Users","Переход к VPN-провайдеру не означает подтверждённое подключение или покупку.":"A click to a VPN provider does not confirm a connection or purchase.",
    "Финансовая аналитика":"Financial analytics","Раздел будет активирован после подключения подтверждённых партнёрских конверсий и данных о выплатах. Переходы по ссылкам не считаются доходом.":"This section will be enabled when verified affiliate conversions and payout data are connected. Link clicks are not revenue.",
    "Источники трафика по сессиям":"Traffic sources by sessions","Для точной атрибуции используйте UTM-метки в ссылках запуска.":"Use UTM parameters in launch links for accurate attribution.",
    "География пока не собирается":"Geography is not collected yet","В текущих данных нет подтверждённой страны пользователя. Язык Telegram не используется как географический признак.":"Current data does not contain a verified user country. Telegram language is not treated as location.",
    "События за период":"Events in period","Сессии за период":"Sessions in period","Мониторинг ошибок и скорости":"Error and performance monitoring",
    "Сейчас собираются продуктовые события. Отдельный сбор ошибок JavaScript, времени загрузки и отказов запросов ещё не подключён, поэтому показатели не имитируются.":"Product events are collected. JavaScript errors, load times and request failures are not tracked yet, so no figures are fabricated.",
    "Последние события":"Recent events","Обновлено":"Updated","Автообновление раз в час":"Refreshes every hour",
    "Изменение фильтра":"Filter changed","Просмотр VPN":"VPN viewed","Добавление в избранное":"Added to favorites",
    "Удаление из избранного":"Removed from favorites","Добавление к сравнению":"Added to comparison",
    "Удаление из сравнения":"Removed from comparison","Переход к провайдеру":"Provider click","Просмотр экрана":"Screen viewed",
    "Язык":"Language","Русский":"Russian","English":"English","Выберите язык приложения":"Choose the app language",
    "Тема":"Theme","Выберите тему приложения":"Choose the app theme","Светлая":"Light","Тёмная":"Dark","Системная":"System",
    "Откройте приложение в Telegram, чтобы сменить язык.":"Open the app in Telegram to change the language.",
    "Загрузка статистики…":"Loading statistics…","Нет доступа к статистике.":"No access to statistics.",
    "Не удалось загрузить статистику.":"Could not load statistics.","Сессии":"Sessions","События":"Events",
    "Переходы":"Clicks","Последние события":"Recent events","Пользователи":"Users","Источники":"Sources","Ключевые события":"Key events","Открытие приложения":"App opened","Просмотр сервиса":"Service viewed","Переход по ссылке":"Affiliate link opened","Сообщение отправлено":"Message sent","Заявка отправлена":"Provider request sent",
    "Партнёрские переходы":"Affiliate clicks","Событие":"Event","Сервис":"Service","Время":"Time",
    "Статистика":"Statistics","Пользователи и сессии":"Users and sessions","Пользователь":"User","Источник":"Source","Активность":"Activity","Источники трафика":"Traffic sources","Тип":"Type","Статус":"Status","Сумма":"Amount","Комиссия":"Commission","Не удалось открыть партнёрскую ссылку. Попробуйте ещё раз.":"Could not open the partner link. Please try again.",
    "Всего пользователей":"Total users","Новые за 24 часа":"New in 24 hours","Активные за 24 часа":"Active in 24 hours","Активные за 7 дней":"Active in 7 days","Активные за 30 дней":"Active in 30 days","Всего событий":"Total events","Последние пользователи":"Recent users",
    "Поиск":"Search","Очистить поиск":"Clear search","Популярный выбор":"Popular services","Добавьте VPN сервис":"Add your VPN service","в каталог":"to the directory","Подробнее":"Learn more","Добавьте ваш сервис":"Add your service","Расскажите о своём VPN — мы рассмотрим заявку для каталога Finder.":"Tell us about your VPN. We’ll review it for the Finder directory.","Добавить сервис":"Add service","Раскрыть":"Expand","Свернуть":"Show less",
    "Фильтры":"Filters","Все":"All","Бесплатно":"Free","Сравнение":"Compare","Избранное":"Favorites","Профиль":"Profile",
    "Загрузка профиля…":"Loading profile…","Не удалось загрузить профиль":"Could not load profile","Пользователь":"User","Откройте приложение через Telegram":"Open the app through Telegram",
    "Добавление Finder VPN на экран Домой":"Add Finder VPN to your Home Screen","Открывайте":"Open","в одно касание.":"with one tap.",
    "Добавьте":"Add","на экран Домой для быстрого доступа.":"to your Home Screen for quick access.",
    "Добавить на экран Домой":"Add to Home Screen","Скрыть":"Hide","Добавлено на экран Домой":"Added to Home Screen",
    "Finder VPN теперь можно открывать с домашнего экрана.":"You can now open Finder VPN from your Home Screen.",
    "Добавление на экран Домой не поддерживается на этом устройстве или в этой версии Telegram.":"Adding to the Home Screen is not supported on this device or this Telegram version.",
    "Не удалось добавить Finder VPN. Попробуйте ещё раз.":"Could not add Finder VPN. Please try again.",
    "Откройте Finder VPN в актуальной версии Telegram, чтобы добавить его на экран Домой.":"Open Finder VPN in the latest version of Telegram to add it to your Home Screen.",
    "Новости":"News","Связаться":"Contact us","Владельцам VPN":"For VPN providers","Каталог активно развивается":"The directory is growing",
    "Мы работаем над сервисом и пополняем каталог новыми VPN. Открыты к сотрудничеству с владельцами сервисов. Чтобы предложить свой VPN, отправьте заявку через форму «Владельцам VPN». После рассмотрения мы добавим сервис в каталог.":"We're improving the service and adding new VPNs to the directory. We welcome partnerships with VPN providers. To suggest your service, submit an application through the “For VPN providers” form. After review, we'll add it to the directory.","Напишите нам. Сообщение придёт владельцу VPN Finder.":"Send us a message. It will be delivered to the VPN Finder team.",
    "Ваше сообщение":"Your message","Напишите сообщение…":"Write your message…","Отправить сообщение":"Send message",
    "Добавьте свой сервис в каталог VPN Finder.":"Add your service to the VPN Finder directory.","Название сервиса":"Service name",
    "Название VPN":"VPN name","Официальный сайт":"Official website","Описание":"Description","Расскажите о сервисе":"Tell us about your service",
    "Контакт для связи":"Contact details","@username или email":"@username or email","Отправить заявку":"Submit request",
    "Finder":"Finder","Сравнить":"Compare","Каталог":"Directory","Ничего не найдено":"No results found","Пусто":"Nothing here yet",
    "Выберите сервисы":"Choose services","Цена":"Price","Цена -":"Price -","Устройства":"Devices","Страны":"Countries","Нет данных":"Not available",
    "В боте":"In bot","Убрать":"Remove","Подключить":"Connect","Тарифы в боте":"Plans in bot",
    "Стоимость":"Price","от ":"from ","Пробный период":"Free trial"," дн.":" days","Трафик":"Data",
    "Платформы":"Platforms","Оплата":"Payment","Возможности":"Features"," устр.":" devices"," стран":" countries",
    "Тест ":"Trial ","Без теста":"No trial","Тест -":"Trial -","Устр. -":"Devices -","Трафик -":"Data -",
    "Загрузка":"Loading","Не удалось загрузить":"Could not load","Повторить":"Try again",
    "Откройте приложение через Telegram, чтобы отправить сообщение.":"Open the app through Telegram to send a message.",
    "Отправляем…":"Sending…","Сообщение отправлено.":"Message sent.","Не удалось отправить. Попробуйте ещё раз.":"Could not send. Please try again.",
    "Поддержать проект":"Support the project","Сумма в Stars":"Amount in Stars","Оплатить ⭐ Stars":"Pay ⭐ Stars",
    "Или укажи другую сумму в Stars":"Or enter another amount in Stars","Ориентир вознаграждения владельцу по ставке Telegram $0,013 за 1 Star; рублёвый пересчёт по курсу ЦБ на 21.11.2026. Это не цена покупки Stars.":"Estimated owner reward at Telegram's rate of $0.013 per Star; RUB conversion uses the Central Bank rate on Nov 21, 2026. This is not the purchase price of Stars.",
    "Укажи любую сумму в Telegram Stars.":"Choose any amount in Telegram Stars.",
    "Спасибо за поддержку VPN Finder!":"Thank you for supporting VPN Finder!",
    "Введите целое число от 1 до 100 000 Stars":"Enter a whole number from 1 to 100,000 Stars.",
    "Создаём счёт…":"Creating invoice…","Ожидаем подтверждение оплаты…":"Waiting for payment confirmation…",
    "Оплата прошла! Спасибо за поддержку VPN Finder.":"Payment complete! Thank you for supporting VPN Finder.",
    "Оплата отменена":"Payment canceled.","Не удалось открыть оплату Попробуйте ещё раз":"Could not open payment. Please try again.",
    "Откройте VPN Finder через Telegram, чтобы оплатить Stars":"Open VPN Finder through Telegram to pay with Stars.",
    "Угостить чашкой кофе":"Buy the project a coffee",
    "Поддержи VPN Finder любой суммой в USDT. Минимум — 2,50 USDT (примерно от 200 ₽).":"Support VPN Finder with any amount of USDT. Minimum: 2.50 USDT (approximately 200 RUB or more).",
    "Сумма в USDT":"Amount in USDT","USDT · сеть TON":"USDT · TON network","Адрес для перевода":"Receiving address",
    "Скопировать сумму":"Copy amount","Скопировать адрес":"Copy address",
    "Перед отправкой проверь сеть: нужен именно USDT в TON. Криптоперевод не подтверждается автоматически и не выдаёт значок Stars-поддержки.":"Before sending, check the network: only USDT on TON is accepted. Crypto transfers are not verified automatically and do not grant the Stars supporter badge.",
    "Не удалось скопировать Выдели значение и скопируй вручную":"Could not copy. Select the value and copy it manually.",
    "Минимальная сумма — 2,50 USDT.":"Minimum amount is 2.50 USDT.",
    "Сумма скопирована.":"Amount copied.","Адрес скопирован":"Address copied.",
    "Каталог Finder":"Finder directory","Добавить в каталог":"Add to directory",
    "Все":"All","Инструменты":"Tools","Медиа":"Media","Финансы":"Finance","Обучение":"Learning","Покупки":"Shopping","Игры":"Games",
    "В этой категории пока нет сервисов":"No services in this category yet",
    "Сортировка:":"Sort by:","Сортировка сервисов":"Sort services","Рекомендуемые":"Recommended","По рейтингу":"By rating",
    "Сначала дешевле":"Lowest price first","Сначала дороже":"Highest price first","Сначала новые":"Newest first",
    "Поддержать VPN Finder":"Support VPN Finder","Помоги проекту развиваться и делать поиск VPN удобнее.":"Help the project grow and make finding a VPN easier.",
    "Выбери сумму поддержки":"Choose an amount to support the project","Или введи свою сумму в Stars":"Or enter your own amount in Stars","Оплатить Stars":"Pay with Stars",
    "КРИПТОВАЛЮТА":"CRYPTOCURRENCY","USDT в сети TON":"USDT on TON network","Переведи любую удобную сумму на адрес ниже. Перед отправкой проверь сеть TON.":"Send any amount to the address below. Make sure you select the TON network before sending.",
    "Больше внимания вашему VPN":"Get more attention for your VPN","Добавьте сервис в каталог Finder и станьте заметнее для новых пользователей.":"Add your service to the Finder directory and reach more users.",
    "Оф сайт или ссылка ТГ":"Website or Telegram link","Сайт или ссылка на Telegram":"Website or Telegram link","@username, email или другой контакт":"@username, email, or another contact",
    "Топ":"Top","VPN Finder загружается":"VPN Finder is loading","Подробнее о размещении VPN-сервиса":"Learn more about listing your VPN","Закрыть баннер":"Close banner",
    "Разделы профиля":"Profile sections","Способ поддержки":"Support method","Варианты поддержки":"Support options","Основная навигация":"Main navigation",
    "Рейтинг ":"Rating "," из 5":" out of 5","Рейтинг пока не сформирован":"No rating yet","Поддержать Stars":"Support with Stars",
    "Управление":"Management","Работа с каталогом":"Catalog workspace","Сообщения":"Messages","НОВОЕ":"NEW","Топ":"Top",
    "Сообщение":"Message","Отправить":"Send","Чем можем помочь?":"How can we help?",
    "Задайте вопрос, поделитесь идеей или расскажите о проблеме. Мы прочитаем сообщение и ответим здесь же.":"Ask a question, share an idea, or tell us about a problem. We’ll read your message and reply right here.",
    "Новости. Есть новое обновление":"News. There is a new update",
    "Откройте приложение в Telegram, чтобы посмотреть статистику.":"Open the app in Telegram to view statistics.",
    "Оплата прошла! Значок появится в профиле":"Payment successful! Your badge will appear in your profile.",
    "Оценить сервис":"Rate this service","Изменить оценку":"Change rating","Оцените сервис":"Rate this service","Выберите оценку от 1 до 5":"Choose a rating from 1 to 5","Поставить оценку":"Submit rating",
    "Не удалось сохранить оценку. Попробуйте ещё раз.":"Could not save your rating. Please try again.",
    "Сообщения. Новых сообщений: ":"Messages. Unread messages: ","Вы: ":"You: ","Вчера":"Yesterday",
    "Развиваем платформу и расширяем каталог VPN-сервисов":"We're improving the platform and expanding the VPN directory",
    "24 ноября 2026":"November 24, 2026","VPN Finder готовится к запуску":"VPN Finder is getting ready to launch",
    "Проект активно развивается: мы совершенствуем платформу и постепенно добавляем новые VPN-сервисы, чтобы выбирать подходящее решение было ещё удобнее.":"The project is growing: we're improving the platform and gradually adding new VPN services to make it easier to find the right option.",
    "Каталог VPN-сервисов постоянно расширяется.":"The VPN directory is constantly expanding.",
    "Мы открыты к сотрудничеству с владельцами и командами VPN-проектов.":"We welcome partnerships with VPN providers and teams.",
    "Скоро состоится запуск VPN Finder. Следите за обновлениями!":"VPN Finder will be launching soon. Stay tuned!",
    "Хотите добавить свой сервис или обсудить сотрудничество? Напишите нам через разделом":"Want to add your service or discuss a partnership? Contact us through",
    "«Владельцам VPN»":"“For VPN providers”","Метка о новых публикациях в меню профиля":"A badge for new posts in the profile menu",
    "Новости стали удобнее":"News just got better","В меню профиля появляется метка «Новое».":"A “NEW” badge appears in the profile menu.",
    "Откройте новости, чтобы прочитать публикацию.":"Open News to read a post.","После просмотра метка исчезает.":"The badge disappears after you view the post.",
    "Помоги проекту развиваться и делать поиск VPN удобнее.":"Help the project grow and make finding a VPN easier.",
    "Выбери сумму поддержки":"Choose an amount to contribute","КРИПТОВАЛЮТА":"CRYPTOCURRENCY",
    "USDT в сети TON":"USDT on TON","Переведи любую удобную сумму на адрес ниже. Перед отправкой проверь сеть TON.":"Send any amount to the address below. Make sure you select the TON network before sending.",
    "Больше внимания вашему VPN":"Get more visibility for your VPN","Добавьте сервис в каталог Finder и станьте заметнее для новых пользователей.":"Add your service to the Finder directory and get discovered by more users.",
    "VPN FINDER · ДЛЯ ВЛАДЕЛЬЦЕВ":"VPN FINDER · FOR PROVIDERS","Владельцам VPN":"For VPN providers",
    "Добавьте свой сервис в каталог VPN Finder.":"Add your service to the VPN Finder directory.",
    "Название сервиса":"Service name","Название VPN":"VPN name","Оф сайт или ссылка ТГ":"Website or Telegram link",
    "Сайт или ссылка на Telegram":"Website or Telegram link","Расскажите о сервисе":"Tell us about your service",
    "Контакт для связи":"Contact details","@username или email":"@username or email",
    "@username, email или другой контакт":"@username, email, or another contact","Отправить заявку":"Submit application",
    "Для владельцев VPN":"For VPN providers","Голубая стеклянная сфера с золотой звездой":"Blue glass sphere with a golden star",
    "Глянцевая голубая подарочная коробка с золотым бантом":"Glossy blue gift box with a golden bow"
  }
};
Object.assign(translations.zh, {
  "Ошибки браузера ограничены пятью событиями на один запуск приложения. Время загрузки измеряется по Navigation Timing API.":"每次应用启动最多记录五条浏览器错误。加载时间通过 Navigation Timing API 测量。",
  "Ошибка JavaScript":"JavaScript 错误","Активные 24 часа":"近 24 小时活跃",
  "Сейчас собираются продуктовые события. Отдельный сбор ошибок JavaScript, времени загрузки и отказов запросов ещё не подключён, поэтому показатели не имитируются.":"目前正在收集产品事件。尚未接入 JavaScript 错误、加载时间和请求失败的独立统计，因此不会显示虚构数据。",
  "Партнёрские переходы":"合作链接点击","Всего пользователей":"用户总数",
  "Добавление Finder VPN на экран Домой":"将 Finder VPN 添加到主屏幕","Добавьте":"添加","Добавить на экран Домой":"添加到主屏幕",
  "Finder VPN теперь можно открывать с домашнего экрана.":"现在可以从主屏幕打开 Finder VPN。",
  "Добавление на экран Домой не поддерживается на этом устройстве или в этой версии Telegram.":"此设备或当前 Telegram 版本不支持添加到主屏幕。",
  "Не удалось добавить Finder VPN. Попробуйте ещё раз.":"无法添加 Finder VPN，请重试。",
  "Откройте Finder VPN в актуальной версии Telegram, чтобы добавить его на экран Домой.":"请在最新版 Telegram 中打开 Finder VPN，然后将其添加到主屏幕。",
  "Мы работаем над сервисом и пополняем каталог новыми VPN. Открыты к сотрудничеству с владельцами сервисов. Чтобы предложить свой VPN, отправьте заявку через форму «Владельцам VPN». После рассмотрения мы добавим сервис в каталог.":"我们持续改进服务并扩充 VPN 目录，欢迎服务所有者与我们合作。如需提交您的 VPN，请通过“面向 VPN 服务方”表单发送申请。审核通过后，我们会将服务添加到目录中。",
  "Добавьте свой сервис в каталог VPN Finder.":"将您的服务添加到 VPN Finder 目录。",
  "Finder":"Finder","В боте":"在机器人中","Тест ":"测试 ","Откройте приложение через Telegram, чтобы отправить сообщение.":"请通过 Telegram 打开应用以发送消息。",
  "Или укажи другую сумму в Stars":"或输入其他 Stars 金额","Укажи любую сумму в Telegram Stars.":"输入任意 Telegram Stars 金额。",
  "Введите целое число от 1 до 100 000 Stars":"请输入 1 至 100,000 之间的整数 Stars 金额。",
  "Оплата прошла! Спасибо за поддержку VPN Finder.":"支付成功！感谢您支持 VPN Finder。",
  "Откройте VPN Finder через Telegram, чтобы оплатить Stars":"请通过 Telegram 打开 VPN Finder 以使用 Stars 付款。",
  "Угостить чашкой кофе":"请我们喝杯咖啡","Поддержи VPN Finder любой суммой в USDT. Минимум — 2,50 USDT (примерно от 200 ₽).":"您可以使用任意金额的 USDT 支持 VPN Finder。最低金额为 2.50 USDT。",
  "Перед отправкой проверь сеть: нужен именно USDT в TON. Криптоперевод не подтверждается автоматически и не выдаёт значок Stars-поддержки.":"发送前请确认网络：必须使用 TON 网络上的 USDT。加密货币转账不会自动确认，也不会获得 Stars 支持徽章。",
  "Не удалось скопировать Выдели значение и скопируй вручную":"复制失败，请手动选中并复制内容。",
  "Поддержать VPN Finder":"支持 VPN Finder","Выбери сумму поддержки":"选择支持金额","КРИПТОВАЛЮТА":"加密货币",
  "Больше внимания вашему VPN":"让更多人关注您的 VPN","Оф сайт или ссылка ТГ":"官方网站或 Telegram 链接",
  "Задайте вопрос, поделитесь идеей или расскажите о проблеме. Мы прочитаем сообщение и ответим здесь же.":"您可以提出问题、分享想法或反馈问题。我们会阅读消息并在此回复。",
  "Откройте приложение в Telegram, чтобы посмотреть статистику.":"请在 Telegram 中打开应用以查看统计数据。",
  "Оплата прошла! Значок появится в профиле":"支付成功！徽章将显示在您的个人资料中。",
  "Не удалось сохранить оценку. Попробуйте ещё раз.":"评分保存失败，请重试。","Сообщения. Новых сообщений: ":"消息。未读消息：",
  "Развиваем платформу и расширяем каталог VPN-сервисов":"持续完善平台并扩充 VPN 服务目录",
  "24 ноября 2026":"2026 年 11 月 24 日",
  "Проект активно развивается: мы совершенствуем платформу и постепенно добавляем новые VPN-сервисы, чтобы выбирать подходящее решение было ещё удобнее.":"项目正在持续发展：我们不断改进平台并逐步增加新的 VPN 服务，让您更轻松地找到合适的选择。",
  "Каталог VPN-сервисов постоянно расширяется.":"VPN 服务目录正在持续扩充。",
  "Мы открыты к сотрудничеству с владельцами и командами VPN-проектов.":"我们欢迎与 VPN 项目的所有者及团队合作。",
  "Скоро состоится запуск VPN Finder. Следите за обновлениями!":"VPN Finder 即将推出，敬请关注后续更新！",
  "Хотите добавить свой сервис или обсудить сотрудничество? Напишите нам через разделом":"想添加您的服务或洽谈合作？请通过以下栏目联系我们：",
  "«Владельцам VPN»":"“面向 VPN 服务方”","Новости стали удобнее":"动态页面现已更便捷","Откройте новости, чтобы прочитать публикацию.":"打开动态以阅读文章。",
  "Помоги проекту развиваться и делать поиск VPN удобнее.":"帮助项目成长，让 VPN 搜索更加便捷。",
  "Выбери сумму поддержки":"选择支持金额","VPN FINDER · ДЛЯ ВЛАДЕЛЬЦЕВ":"VPN FINDER · 服务所有者",
  "Название сервиса":"服务名称","Сайт или ссылка на Telegram":"网站或 Telegram 链接","@username, email или другой контакт":"@用户名、电子邮件或其他联系方式",
  "Для владельцев VPN":"面向 VPN 服务方","Глянцевая голубая подарочная коробка с золотым бантом":"带金色蝴蝶结的亮面蓝色礼盒",
  "Мониторинг":"监控","Активность аудитории":"用户活跃度","Качество данных":"数据质量","Технические проверки":"技术检查",
  "Отправляйте только TON и токены в сети TON. Перевод из другой сети может быть потерян.":"仅发送 TON 网络上的 TON 和代币。从其他网络转入的资产可能会丢失。",
  "QR-код адреса TON-кошелька":"TON 钱包地址二维码","Адрес TON-кошелька":"TON 钱包地址","Подключение TON Connect временно недоступно.":"TON Connect 暂时不可用。",
  "Hybrid · условия согласуются":"混合模式 · 条件另行协商","устройств":"台设备","не указан":"未填写","Обход белых списков":"绕过白名单",
  "Владелец оплачивает размещение одного VPN-сервиса в каталоге на выбранный срок. До публикации сведения о сервисе проходят проверку. При необходимости мы можем запросить уточнения.":"所有者按所选期限支付一项 VPN 服务的目录展示费用。发布前会审核服务信息，必要时可能要求补充资料。",
  "Продление на следующий срок оплачивается по той же стоимости, что и выбранный тариф. Срок размещения начинается с даты публикации сервиса в каталоге, а не с даты оплаты.":"续期费用与所选套餐价格相同。展示期限从服务正式发布到目录之日开始计算，而非付款日期。",
  "Владелец отправляет информацию о VPN-сервисе и контакт для связи.":"服务所有者提交 VPN 服务信息及联系方式。",
  "Мы проверяем сведения и при необходимости запрашиваем уточнения.":"我们会审核资料，并在必要时要求补充信息。",
  "До публикации согласовываются срок размещения и оплата.":"发布前需确认展示期限和费用。",
  "После одобрения и подтверждения оплаты сервис публикуется в каталоге. С этого дня начинается срок размещения.":"审核通过并确认付款后，服务将发布到目录中，展示期限从发布当天开始。",
  "По вопросам размещения, оплаты и работы каталога можно обратиться в поддержку VPN Finder.":"如有关于上架、付款或目录使用的问题，请联系 VPN Finder 客服支持。",
  "Помоги проекту развиваться и делать поиск VPN удобнее":"帮助项目成长，让 VPN 搜索更加便捷",
  "Переведи любую удобную сумму на адрес ниже Перед отправкой проверь сеть TON":"您可以向下方地址转入任意金额。发送前请确认使用 TON 网络。",
  "Выберите удобную сумму и оплатите USDT в сети TRON на защищённой странице PayHot":"选择合适的金额，并在 PayHot 安全页面使用 TRON 网络上的 USDT 付款。",
  "Добавить VPN-сервис в каталог Finder":"将 VPN 服务添加到 Finder 目录","Кабинет":"管理面板","Партнёрские выплаты":"合作伙伴结算",
  "Telegram-бот или канал":"Telegram 机器人或频道","PNG, JPG или WebP · до 2 МБ":"PNG、JPG 或 WebP · 最大 2 MB",
  "Заявки":"申请","Добавить другой кошелёк":"添加另一个钱包","VPN Finder — продвижение VPN-сервиса":"VPN Finder — 推广 VPN 服务",
  "Эффективность VPN-сервисов":"VPN 服务表现","История проверок отсутствует":"暂无检查记录","Время последней проверки не определено":"无法确定上次检查时间",
  "Последняя проверка завершилась ошибкой":"上次检查失败","Результат устарел ·":"结果已过期 ·","За последние 5 минут подозрительные события не зарегистрированы.":"过去 5 分钟内未发现可疑事件。",
  "Неверная Telegram-авторизация":"Telegram 身份验证无效","Попытка доступа к функциям владельца":"尝试访问所有者专属功能","Попытка доступа к чужому сообщению":"尝试访问其他用户的消息",
  "Профиль Telegram не зарегистрирован":"Telegram 个人资料尚未注册","Превышен лимит аналитики":"已超出分析请求限制","Превышен лимит переходов":"已超出点击请求限制",
  "Неверный секрет Telegram webhook":"Telegram webhook 密钥无效","Внутренняя ошибка сервиса":"服务内部错误","Превышена обычная частота запросов":"请求频率超出限制",
  "Запрос отклонён: Telegram-подпись не прошла проверку. Доступ не предоставлен.":"请求已拒绝：Telegram 签名验证失败，未授予访问权限。",
  "Запрос отклонён: проверка прав владельца не пройдена.":"请求已拒绝：所有者权限验证失败。",
  "Запрос отклонён: доступ к чужому сообщению запрещён.":"请求已拒绝：禁止访问其他用户的消息。",
  "Операция не продолжена: профиль не зарегистрирован. Это может быть штатным при первом входе.":"操作未继续：个人资料尚未注册。首次登录时可能出现此情况。",
  "Сработал лимит аналитики: запрос ограничен.":"触发分析请求限制：请求已被限制。",
  "Сработал лимит переходов: запрос ограничен.":"触发点击请求限制：请求已被限制。",
  "Webhook-запрос отклонён: секрет не совпал. При повторениях проверьте конфигурацию webhook.":"Webhook 请求已拒绝：密钥不匹配。如反复出现，请检查 webhook 配置。",
  "Техническая ошибка. Она сама по себе не доказывает атаку или перехват данных; требуется диагностика.":"技术错误本身并不能证明发生了攻击或数据拦截，需要进一步诊断。",
  "Наблюдатель зафиксировал превышение частоты запросов. В режиме наблюдения запросы не блокировались.":"监控程序检测到请求频率过高。在观察模式下，请求不会被拦截。",
  "Действие защиты не определено: требуется проверка события.":"尚未确定防护措施，需要进一步检查该事件。",
  "Записанных событий пока нет.":"暂未记录任何事件。","мс":"毫秒","Нет подтверждённых проверок":"没有已确认的检查结果",
  "Критических:":"严重：","p95 загрузки:":"加载 p95：","Пока нет пользовательских измерений":"暂无用户侧测量数据",
  "Автоматическая проверка восстановления не настроена":"尚未配置自动恢复检查","Сообщения. Новых сообщений:":"消息。未读消息：","Вы:":"您：",
  "Откройте приложение в Telegram, чтобы сменить тему.":"请在 Telegram 中打开应用以更改主题。",
  "Не удалось создать счёт Stars Проверьте соединение и попробуйте ещё раз":"无法创建 Stars 付款单，请检查网络连接后重试。",
  "Нет доступа.":"无权访问。","Не удалось загрузить отзывы.":"无法加载评价。","От":"来自","Связаться. Новых сообщений:":"联系。未读消息：",
  "Размер логотипа не должен превышать 2 МБ.":"标志文件不得超过 2 MB。","· Подтверждение:":"· 确认方式："
});


translations.hi = {
  "Пока нет оценок":"अभी तक कोई रेटिंग नहीं",
  "Пока нет отзывов. Будьте первым.":"अभी तक कोई समीक्षा नहीं। पहली समीक्षा आप लिखें।",
  "Оценить сервис":"सेवा को रेट करें","Отзывы":"समीक्षाएँ","Написать отзыв":"समीक्षा लिखें",
  "Изменить отзыв":"समीक्षा बदलें","Ваш отзыв":"आपकी समीक्षा","Ваша оценка":"आपकी रेटिंग","Отзыв":"समीक्षा",
  "Расскажите о скорости, стабильности и удобстве сервиса":"सेवा की गति, स्थिरता और उपयोग में आसानी के बारे में बताएं",
  "Опубликовать":"प्रकाशित करें","Один отзыв на пользователя для каждого сервиса. Его можно изменить позже.":"हर उपयोगकर्ता प्रत्येक सेवा के लिए एक समीक्षा दे सकता है। इसे बाद में बदला जा सकता है।",
  "Отзыв должен содержать от 3 до 1000 символов.":"समीक्षा में 3 से 1000 अक्षर होने चाहिए।",
  "Не удалось сохранить отзыв. Попробуйте ещё раз.":"समीक्षा सहेजी नहीं जा सकी। फिर से प्रयास करें।",
  "Сначала выберите оценку от 1 до 5.":"पहले 1 से 5 तक रेटिंग चुनें।",
  "Отзыв должен содержать не менее 3 символов.":"समीक्षा में कम से कम 3 अक्षर होने चाहिए।",
  "Поставить оценку":"रेटिंग दें","Проверено":"सत्यापित","Не проверено":"सत्यापित नहीं","Нужна проверка":"जाँच आवश्यक",
  "Звуки":"ध्वनियाँ","Звуки приложения":"ऐप की ध्वनियाँ","Уведомления и звуки":"सूचनाएँ और ध्वनियाँ",
  "Уведомления":"सूचनाएँ","Ответы поддержки":"सहायता के जवाब","Новости VPN Finder":"VPN Finder समाचार","Важные сообщения":"महत्वपूर्ण संदेश",
  "Не удалось загрузить настройки.":"सेटिंग लोड नहीं हो सकीं।","Не удалось сохранить настройки. Попробуйте ещё раз.":"सेटिंग सहेजी नहीं जा सकीं। फिर से प्रयास करें।",
  "Вкл.":"चालू","Выкл.":"बंद","Ответ поддержки":"सहायता का जवाब","Новое сообщение от команды VPN Finder.":"VPN Finder टीम का नया संदेश।",
  "Новое сообщение":"नया संदेश","Вам написали в поддержку VPN Finder.":"VPN Finder सहायता टीम ने आपको संदेश भेजा है।",
  "Открыть":"खोलें","Закрыть":"बंद करें","Ошибки JavaScript":"JavaScript त्रुटियाँ",
  "Сегодня":"आज","7 дней":"7 दिन","30 дней":"30 दिन","Всё время":"सभी समय",
  "Обзор":"अवलोकन","Аудитория":"उपयोगकर्ता","Воронка":"कन्वर्ज़न फ़नल","VPN-сервисы":"VPN सेवाएँ",
  "Финансы":"वित्त","География":"भूगोल","Техника":"तकनीकी",
  "Новые за период":"इस अवधि में नए","Активные за период":"इस अवधि में सक्रिय","Вернувшиеся":"वापस आए उपयोगकर्ता",
  "Активные за 24 часа":"पिछले 24 घंटों में सक्रिय","Активные за 7 дней":"पिछले 7 दिनों में सक्रिय","Активные за 30 дней":"पिछले 30 दिनों में सक्रिय",
  "Рост аудитории за 30 дней":"30 दिनों में उपयोगकर्ता वृद्धि","Последние партнёрские переходы":"हाल के पार्टनर लिंक क्लिक",
  "Последние пользователи":"हाल के उपयोगकर्ता","Путь пользователя":"उपयोगकर्ता यात्रा","Открыли приложение":"ऐप खोला",
  "Посмотрели VPN":"VPN देखा","Перешли к провайдеру":"सेवा प्रदाता पर गए","Просмотры":"व्यू","Пользователи":"उपयोगकर्ता",
  "Финансовая аналитика":"वित्तीय विश्लेषण","Источники трафика по сессиям":"सेशन के अनुसार ट्रैफ़िक स्रोत",
  "Для точной атрибуции используйте UTM-метки в ссылках запуска.":"सटीक स्रोत पहचानने के लिए लॉन्च लिंक में UTM टैग इस्तेमाल करें।",
  "География пока не собирается":"भौगोलिक डेटा अभी एकत्र नहीं किया जा रहा","События за период":"इस अवधि की घटनाएँ",
  "Сессии за период":"इस अवधि के सेशन","Последние события":"हाल की घटनाएँ","Обновлено":"अपडेट किया गया",
  "Автообновление раз в час":"हर घंटे अपने-आप अपडेट","Изменение фильтра":"फ़िल्टर बदला गया",
  "Просмотр VPN":"VPN देखा","Добавление в избранное":"पसंदीदा में जोड़ा गया","Удаление из избранного":"पसंदीदा से हटाया गया",
  "Добавление к сравнению":"तुलना में जोड़ा गया","Удаление из сравнения":"तुलना से हटाया गया",
  "Переход к провайдеру":"सेवा प्रदाता पर जाना","Просмотр экрана":"स्क्रीन देखी गई",
  "Язык":"भाषा","Русский":"Русский","English":"English","Выберите язык приложения":"ऐप की भाषा चुनें",
  "简体中文":"简体中文","Тема":"थीम","Выберите тему приложения":"ऐप की थीम चुनें",
  "Светлая":"हल्की","Тёмная":"गहरी","Системная":"सिस्टम के अनुसार",
  "Откройте приложение в Telegram, чтобы сменить язык.":"भाषा बदलने के लिए ऐप को Telegram में खोलें।",
  "Загрузка статистики…":"आँकड़े लोड हो रहे हैं…","Нет доступа к статистике.":"आँकड़ों तक पहुँच नहीं है।",
  "Не удалось загрузить статистику.":"आँकड़े लोड नहीं हो सके।","Сессии":"सेशन","События":"घटनाएँ",
  "Переходы":"क्लिक","Источники":"स्रोत","Ключевые события":"मुख्य घटनाएँ","Открытие приложения":"ऐप खोला गया",
  "Просмотр сервиса":"सेवा देखी गई","Переход по ссылке":"लिंक खोला गया","Сообщение отправлено":"संदेश भेजा गया",
  "Заявка отправлена":"अनुरोध भेजा गया","Статистика":"आँकड़े","Пользователи и сессии":"उपयोगकर्ता और सेशन",
  "Пользователь":"उपयोगकर्ता","Источник":"स्रोत","Активность":"गतिविधि","Источники трафика":"ट्रैफ़िक स्रोत",
  "Тип":"प्रकार","Статус":"स्थिति","Сумма":"राशि","Комиссия":"कमीशन",
  "Поиск":"खोजें","Очистить поиск":"खोज साफ़ करें","Популярное":"लोकप्रिय","Каналы":"चैनल","Боты":"बॉट",
  "Раскрыть":"खोलें","Свернуть":"समेटें","Посмотреть все":"सभी देखें","Фильтры":"फ़िल्टर",
  "Все":"सभी","Бесплатно":"मुफ़्त","Сравнение":"तुलना","Избранное":"पसंदीदा","Профиль":"प्रोफ़ाइल",
  "Загрузка профиля…":"प्रोफ़ाइल लोड हो रही है…","Не удалось загрузить профиль":"प्रोफ़ाइल लोड नहीं हो सकी",
  "Откройте приложение через Telegram":"ऐप को Telegram के ज़रिए खोलें","Новости":"समाचार",
  "Ваше сообщение":"आपका संदेश","Название VPN":"VPN का नाम","Контакт для связи":"संपर्क जानकारी",
  "Выберите сервисы":"सेवाएँ चुनें","Стоимость":"कीमत","Платформы":"प्लेटफ़ॉर्म","Загрузка":"लोड हो रहा है",
  "Отправляем…":"भेजा जा रहा है…","Поддержать проект":"प्रोजेक्ट का समर्थन करें",
  "Спасибо за поддержку VPN Finder!":"VPN Finder का समर्थन करने के लिए धन्यवाद!","Создаём счёт…":"भुगतान अनुरोध बनाया जा रहा है…",
  "Оплата отменена":"भुगतान रद्द किया गया","Сумма в USDT":"USDT में राशि","Скопировать сумму":"राशि कॉपी करें",
  "Минимальная сумма — 2,50 USDT.":"न्यूनतम राशि 2.50 USDT है।","Сумма скопирована.":"राशि कॉपी हो गई।",
  "Каталог Finder":"Finder कैटलॉग","В этой категории пока нет сервисов":"इस श्रेणी में अभी कोई सेवा नहीं है",
  "Сортировка:":"क्रमबद्ध करें:","Сначала дешевле":"पहले कम कीमत",
  "Топ":"टॉप","Разделы профиля":"प्रोफ़ाइल अनुभाग","Рейтинг ":"रेटिंग ","Управление":"प्रबंधन",
  "Сообщение":"संदेश","Новости. Есть новое обновление":"समाचार: नया अपडेट उपलब्ध है","Поддержка":"सहायता",
  "Настройки":"सेटिंग","О проекте":"प्रोजेक्ट के बारे में","Информация":"जानकारी","Кошелёк":"वॉलेट",
  "Не подключён":"कनेक्ट नहीं है","Подключён":"कनेक्ट है","Недоступен":"उपलब्ध नहीं",
  "Пополнить кошелёк":"वॉलेट में राशि जोड़ें","Покажите QR-код отправителю или поделитесь адресом кошелька.":"भेजने वाले को QR कोड दिखाएँ या वॉलेट का पता साझा करें।",
  "Ваш адрес TON":"आपका TON पता","Адрес кошелька":"वॉलेट का पता","Копировать адрес":"पता कॉपी करें",
  "Поделиться адресом":"पता साझा करें","QR-код временно недоступен":"QR कोड अस्थायी रूप से उपलब्ध नहीं है",
  "Общая стоимость активов":"कुल एसेट मूल्य","Получить":"प्राप्त करें","Обозреватель":"ब्लॉकचेन एक्सप्लोरर",
  "Активы":"एसेट","Последние операции":"हाल के लेन-देन","Операций пока нет":"अभी कोई लेन-देन नहीं",
  "Отключить кошелёк":"वॉलेट डिस्कनेक्ट करें",
  "Подключите TON-кошелёк, чтобы видеть баланс, токены и историю операций.":"बैलेंस, टोकन और लेन-देन इतिहास देखने के लिए TON वॉलेट कनेक्ट करें।",
  "Подключение защищено TON Connect":"कनेक्शन TON Connect द्वारा सुरक्षित है","Не удалось загрузить данные":"डेटा लोड नहीं हो सका",
  "Повторить":"फिर से प्रयास करें","Слишком много запросов. Попробуйте позже.":"बहुत अधिक अनुरोध। कृपया बाद में प्रयास करें।",
  "Сервис данных временно недоступен.":"डेटा सेवा अस्थायी रूप से उपलब्ध नहीं है।","Детали операции":"लेन-देन का विवरण",
  "Действие":"कार्रवाई","Скопировано":"कॉपी हो गया","Отключить кошелёк?":"क्या वॉलेट डिस्कनेक्ट करें?","Отмена":"रद्द करें",
  "Сервис":"सेवा","Черновик":"ड्राफ़्ट","Отправлена":"भेजा गया","На проверке":"जाँच जारी है",
  "Нужны изменения":"बदलाव आवश्यक हैं","Одобрена":"स्वीकृत","Опубликована":"प्रकाशित","Отклонена":"अस्वीकृत",
  "На модерации":"मॉडरेशन में","Активен":"सक्रिय","Приостановлен":"निलंबित","Приглашение":"आमंत्रण",
  "Отозвано":"वापस लिया गया","Откройте Mini App через Telegram.":"Mini App को Telegram के ज़रिए खोलें।",
  "Не удалось подтвердить Telegram.":"Telegram की पुष्टि नहीं हो सकी।","Не удалось выполнить запрос.":"अनुरोध पूरा नहीं हो सका।",
  "Нужно внести изменения.":"बदलाव करना आवश्यक है।","Уникальные":"अद्वितीय","Подтверждённые":"पुष्टि किए गए",
  "Вручную":"मैन्युअल","Импорт":"इम्पोर्ट","Ожидает решения команды":"टीम के निर्णय की प्रतीक्षा है",
  "Ваши партнёрства":"आपकी साझेदारियाँ","Описание не указано":"विवरण नहीं दिया गया","Тарифы:":"प्लान:",
  "Комиссия:":"कमीशन:","Скопировать ссылку":"लिंक कॉपी करें","Предложить изменения":"बदलाव सुझाएँ",
  "Сервис ещё не добавлен.":"सेवा अभी जोड़ी नहीं गई है।","Добавить VPN-сервис":"VPN सेवा जोड़ें",
  "История изменений":"बदलावों का इतिहास","Изменений пока нет.":"अभी कोई बदलाव नहीं","Мой VPN":"मेरा VPN",
  "Кабинет пока недоступен.":"डैशबोर्ड अभी उपलब्ध नहीं है।","Исправить заявку":"अनुरोध ठीक करें",
  "Заявка":"अनुरोध","Сайт:":"वेबसाइट:","Контакт:":"संपर्क:","Возможности:":"सुविधाएँ:",
  "Партнёрство:":"साझेदारी:","Комментарий:":"टिप्पणी:","Одобрить":"स्वीकृत करें",
  "Запросить изменения":"बदलाव का अनुरोध करें","Отклонить":"अस्वीकार करें",
  "Партнёрская ссылка для каталога":"कैटलॉग के लिए पार्टनर लिंक","Новых заявок нет.":"कोई नया अनुरोध नहीं।",
  "Изменения":"बदलाव","Новых изменений нет.":"कोई नया बदलाव नहीं।","Пригласить владельца":"मालिक को आमंत्रित करें",
  "Создать приглашение":"आमंत्रण बनाएँ","Код приглашения · 7 дней":"आमंत्रण कोड · 7 दिन",
  "Скопировать код":"कोड कॉपी करें","Заявки и модерация":"अनुरोध और मॉडरेशन","Партнёры":"पार्टनर",
  "Логотип":"लोगो","Убрать логотип":"लोगो हटाएँ","Минимальная цена":"न्यूनतम कीमत","Валюта":"मुद्रा",
  "Количество устройств":"डिवाइस की संख्या","Количество стран":"देशों की संख्या","Пробный период, дней":"ट्रायल अवधि, दिन",
  "Лимит трафика":"डेटा सीमा","Платформы · через запятую":"प्लेटफ़ॉर्म · कॉमा से अलग करें",
  "Тарифы · название — цена — срок":"प्लान · नाम — कीमत — अवधि","Возможности · по одной на строку":"सुविधाएँ · हर पंक्ति में एक",
  "Поддерживается":"समर्थित","Не поддерживается":"समर्थित नहीं","Условия возврата":"रिफंड की शर्तें",
  "Модель вознаграждения":"इनाम का मॉडल","Предлагаемый размер комиссии":"प्रस्तावित कमीशन दर",
  "Валюта комиссии":"कमीशन की मुद्रा","Способ подтверждения":"पुष्टि का तरीका",
  "Telegram для связи":"संपर्क के लिए Telegram","Отправить на модерацию":"मॉडरेशन के लिए भेजें",
  "Название партнёра":"पार्टनर का नाम","Telegram ID владельца":"मालिक की Telegram ID",
  "Введите код приглашения.":"आमंत्रण कोड दर्ज करें।","Приглашение принято.":"आमंत्रण स्वीकार किया गया।",
  "Приглашение создано.":"आमंत्रण बनाया गया।","Код приглашения скопирован.":"आमंत्रण कोड कॉपी हो गया।",
  "Ссылка скопирована.":"लिंक कॉपी हो गया।","Сначала добавьте VPN-сервис, чтобы открыть кабинет.":"डैशबोर्ड खोलने के लिए पहले VPN सेवा जोड़ें।",
  "Не удалось открыть изображение. Выберите PNG, JPG или WebP.":"छवि नहीं खुल सकी। PNG, JPG या WebP चुनें।",
  "Размер изображения слишком большой.":"छवि फ़ाइल बहुत बड़ी है।","Не удалось обработать изображение.":"छवि प्रोसेस नहीं हो सकी।",
  "Не удалось подготовить логотип в допустимом размере.":"लोगो को स्वीकार्य आकार में तैयार नहीं किया जा सका।",
  "Не удалось загрузить логотип.":"लोगो अपलोड नहीं हो सका।","Отправляем на модерацию…":"मॉडरेशन के लिए भेजा जा रहा है…",
  "Изменения отправлены на модерацию.":"बदलाव मॉडरेशन के लिए भेज दिए गए हैं।",
  "Создаём приглашение…":"आमंत्रण बनाया जा रहा है…","Одобрить изменения?":"क्या बदलाव स्वीकृत करें?",
  "Отклонить?":"क्या अस्वीकार करें?","Запросить изменения?":"क्या बदलाव का अनुरोध करें?",
  "Укажите партнёрскую ссылку для каталога.":"कैटलॉग के लिए पार्टनर लिंक दर्ज करें।",
  "Готово":"हो गया","Владельцам VPN":"VPN सेवा प्रदाताओं के लिए",
  "Партнерам VPN Finder":"VPN Finder पार्टनर","Подключить сервис":"सेवा जोड़ें",
  "Кабинет партнёра":"पार्टनर डैशबोर्ड","Изменить данные":"जानकारी बदलें",
  "Название":"नाम","Официальный сайт":"आधिकारिक वेबसाइट","Описание":"विवरण","Логотип · ссылка":"लोगो · लिंक",
  "Тарифы":"प्लान","Проверка":"जाँच","Владелец":"मालिक","Ошибка":"त्रुटि",
  "Подключите кошелёк":"वॉलेट कनेक्ट करें","Не удалось получить данные блокчейна.":"ब्लॉकचेन डेटा प्राप्त नहीं हो सका।",
  "Данные получены из TON-блокчейна":"डेटा TON ब्लॉकचेन से प्राप्त हुआ",
  "Тип операции":"लेन-देन का प्रकार","Дата":"तारीख","Токен не проверен":"टोकन सत्यापित नहीं है",
  "Для быстрого доступа добавьте":"तेज़ पहुँच के लिए जोड़ें","на экран «Домой».":"होम स्क्रीन पर।",
  "О VPN Finder":"VPN Finder के बारे में",
  "VPN Finder — независимый каталог сторонних VPN-сервисов. Он помогает пользователям знакомиться с сервисами и сравнивать опубликованные сведения о них.":"VPN Finder तीसरे पक्ष की VPN सेवाओं की एक स्वतंत्र निर्देशिका है। यह उपयोगकर्ताओं को सेवाएँ खोजने और उनकी प्रकाशित जानकारी की तुलना करने में मदद करती है।",
  "VPN Finder не предоставляет VPN-доступ, не управляет инфраструктурой сторонних сервисов и не продаёт их подписки. Каждый сервис самостоятельно отвечает за свою работу, условия и поддержку пользователей.":"VPN Finder VPN एक्सेस प्रदान नहीं करता, तीसरे पक्ष की सेवाओं का इंफ्रास्ट्रक्चर संचालित नहीं करता और उनकी सदस्यताएँ नहीं बेचता। प्रत्येक सेवा अपने संचालन, शर्तों और उपयोगकर्ता सहायता के लिए स्वयं ज़िम्मेदार है।",
  "Размещение VPN-сервиса":"VPN सेवा सूचीबद्ध करना","Порядок размещения":"सूचीबद्ध करने की प्रक्रिया",
  "Связаться с нами":"हमसे संपर्क करें","Связаться с поддержкой":"सहायता से संपर्क करें",
  "Поддержи VPN Finder":"VPN Finder का समर्थन करें","USDT в сети TON":"TON नेटवर्क पर USDT",
  "USDT в сети TRON":"TRON नेटवर्क पर USDT","Стоимость размещения":"लिस्टिंग की कीमत",
  "Открыть кабинет":"डैशबोर्ड खोलें","Возможности платформы":"प्लेटफ़ॉर्म की सुविधाएँ",
  "Предпросмотр логотипа":"लोगो का पूर्वावलोकन","Поддержка VPN Finder":"VPN Finder सहायता",
  "Перейти к оплате":"भुगतान के लिए आगे बढ़ें","Смена языка":"भाषा बदलें",
  "Бизнес-мониторинг":"व्यवसाय मॉनिटरिंग","Система работает":"सिस्टम सामान्य रूप से काम कर रहा है",
  "Критическая проблема":"गंभीर समस्या","Есть предупреждения":"चेतावनियाँ मौजूद हैं",
  "Состояние системы":"सिस्टम की स्थिति","Автоматические проверки":"स्वचालित जाँच",
  "Последнее событие":"आखिरी घटना","Пока нет данных":"अभी कोई डेटा नहीं",
  "Автоматические уведомления":"स्वचालित सूचनाएँ","Активные проблемы":"सक्रिय समस्याएँ",
  "Отправить тестовое уведомление":"टेस्ट सूचना भेजें","История инцидентов":"घटनाओं का इतिहास",
  "Критично":"गंभीर","Внимание":"ध्यान दें","Информация":"जानकारी","Активно":"सक्रिय","Устранено":"हल किया गया",
  "История проверок":"जाँच का इतिहास","Проверки ещё не запускались.":"अभी तक जाँच शुरू नहीं हुई है।",
  "Не удалось загрузить мониторинг. Попробуйте обновить экран.":"मॉनिटरिंग लोड नहीं हो सकी। स्क्रीन रीफ़्रेश करें।",
  "Нет доступа к мониторингу.":"मॉनिटरिंग तक पहुँच नहीं है।",
  "Откройте приложение в Telegram, чтобы посмотреть мониторинг.":"मॉनिटरिंग देखने के लिए ऐप को Telegram में खोलें।",
  "Удалить":"हटाएँ","Отзыв ожидает проверки":"समीक्षा जाँच की प्रतीक्षा में है",
  "Удалить отзыв":"समीक्षा हटाएँ","Отзыв не прошёл модерацию. Вы можете отправить новую версию.":"समीक्षा मॉडरेशन में स्वीकृत नहीं हुई। आप नया संस्करण भेज सकते हैं।",
  "Отзыв отправлен на модерацию. Он появится после проверки.":"समीक्षा मॉडरेशन के लिए भेज दी गई है। जाँच के बाद दिखाई देगी।",
  "Не удалось выполнить действие. Попробуйте ещё раз.":"कार्रवाई पूरी नहीं हो सकी। फिर से प्रयास करें।",
  "Удалить этот отзыв?":"क्या यह समीक्षा हटाएँ?","Не удалось удалить отзыв. Попробуйте ещё раз.":"समीक्षा हटाई नहीं जा सकी। फिर से प्रयास करें।",
  "Удалить ваш отзыв?":"क्या आपकी समीक्षा हटाएँ?","К последним сообщениям":"नवीनतम संदेशों पर जाएँ",
  "Загружаем логотип…":"लोगो लोड हो रहा है…","Текущий логотип":"मौजूदा लोगो",
  "TON Connect UI SDK не загружен":"TON Connect UI SDK लोड नहीं हुआ",
  "Добавьте свой сервис в каталог VPN Finder.":"अपनी सेवा VPN Finder कैटलॉग में जोड़ें।",
  "Название сервиса":"सेवा का नाम","Официальный сайт":"आधिकारिक वेबसाइट","Расскажите о сервисе":"अपनी सेवा के बारे में बताएँ",
  "Контакт для связи":"संपर्क जानकारी","@username или email":"@username या ईमेल","Отправить заявку":"अनुरोध भेजें",
  "Finder":"Finder","В боте":"बॉट में","Тест ":"ट्रायल ","Откройте приложение через Telegram, чтобы отправить сообщение.":"संदेश भेजने के लिए ऐप को Telegram के ज़रिए खोलें।",
  "Или укажи другую сумму в Stars":"या Stars की दूसरी राशि दर्ज करें","Укажи любую сумму в Telegram Stars.":"Telegram Stars में कोई भी राशि दर्ज करें।",
  "Введите целое число от 1 до 100 000 Stars":"1 से 100,000 Stars तक पूर्ण संख्या दर्ज करें।",
  "Оплата прошла! Спасибо за поддержку VPN Finder.":"भुगतान सफल हुआ! VPN Finder का समर्थन करने के लिए धन्यवाद।",
  "Откройте VPN Finder через Telegram, чтобы оплатить Stars":"Stars से भुगतान करने के लिए VPN Finder को Telegram में खोलें।",
  "Угостить чашкой кофе":"हमें एक कॉफ़ी पिलाएँ",
  "Поддержи VPN Finder любой суммой в USDT. Минимум — 2,50 USDT (примерно от 200 ₽).":"किसी भी राशि के USDT से VPN Finder का समर्थन करें। न्यूनतम राशि 2.50 USDT है।",
  "Перед отправкой проверь сеть: нужен именно USDT в TON. Криптоперевод не подтверждается автоматически и не выдаёт значок Stars-поддержки.":"भेजने से पहले नेटवर्क जाँचें: केवल TON नेटवर्क पर USDT स्वीकार है। क्रिप्टो ट्रांसफ़र की स्वतः पुष्टि नहीं होती और इससे Stars समर्थन बैज नहीं मिलता।",
  "Не удалось скопировать Выдели значение и скопируй вручную":"कॉपी नहीं हो सका। मान चुनकर मैन्युअल रूप से कॉपी करें।",
  "Выбери сумму поддержки":"समर्थन राशि चुनें","КРИПТОВАЛЮТА":"क्रिप्टोकरेंसी",
  "Задайте вопрос, поделитесь идеей или расскажите о проблеме. Мы прочитаем сообщение и ответим здесь же.":"प्रश्न पूछें, सुझाव साझा करें या समस्या बताएँ। हम आपका संदेश पढ़कर यहीं जवाब देंगे।",
  "Откройте приложение в Telegram, чтобы посмотреть статистику.":"आँकड़े देखने के लिए ऐप को Telegram में खोलें।",
  "Оплата прошла! Значок появится в профиле":"भुगतान सफल हुआ! बैज आपकी प्रोफ़ाइल में दिखाई देगा।",
  "Не удалось сохранить оценку. Попробуйте ещё раз.":"रेटिंग सहेजी नहीं जा सकी। फिर से प्रयास करें।",
  "Сообщения. Новых сообщений: ":"संदेश। नए संदेश: ","Вы: ":"आप: ","Вчера":"कल",
  "Развиваем платформу и расширяем каталог VPN-сервисов":"प्लेटफ़ॉर्म को बेहतर बना रहे हैं और VPN सेवाओं की सूची बढ़ा रहे हैं",
  "VPN Finder готовится к запуску":"VPN Finder लॉन्च के लिए तैयार हो रहा है",
  "Проект активно развивается: мы совершенствуем платформу и постепенно добавляем новые VPN-сервисы, чтобы выбирать подходящее решение было ещё удобнее.":"प्रोजेक्ट लगातार विकसित हो रहा है। हम प्लेटफ़ॉर्म को बेहतर बना रहे हैं और नई VPN सेवाएँ जोड़ रहे हैं, ताकि सही विकल्प चुनना आसान हो।",
  "Каталог VPN-сервисов постоянно расширяется.":"VPN सेवाओं की सूची लगातार बढ़ रही है।",
  "Мы открыты к сотрудничеству с владельцами и командами VPN-проектов.":"हम VPN प्रोजेक्ट के मालिकों और टीमों के साथ साझेदारी के लिए तैयार हैं।",
  "Скоро состоится запуск VPN Finder. Следите за обновлениями!":"VPN Finder जल्द लॉन्च होगा। अपडेट के लिए जुड़े रहें!",
  "Новости стали удобнее":"समाचार देखना अब और आसान है","Откройте новости, чтобы прочитать публикацию.":"पोस्ट पढ़ने के लिए समाचार खोलें।",
  "Помоги проекту развиваться и делать поиск VPN удобнее.":"प्रोजेक्ट को आगे बढ़ाने और VPN खोजना आसान बनाने में मदद करें।",
  "VPN FINDER · ДЛЯ ВЛАДЕЛЬЦЕВ":"VPN FINDER · सेवा प्रदाताओं के लिए",
  "Оф сайт или ссылка ТГ":"वेबसाइट या Telegram लिंक","Сайт или ссылка на Telegram":"वेबसाइट या Telegram लिंक",
  "@username, email или другой контакт":"@username, ईमेल या अन्य संपर्क",
  "Голубая стеклянная сфера с золотой звездой":"सुनहरे सितारे वाला नीला काँच का गोला",
  "Глянцевая голубая подарочная коробка с золотым бантом":"सुनहरी रिबन वाला चमकदार नीला उपहार बॉक्स",
  "Мониторинг":"मॉनिटरिंग","Активность аудитории":"उपयोगकर्ता गतिविधि","Качество данных":"डेटा गुणवत्ता","Технические проверки":"तकनीकी जाँच",
  "Отправляйте только TON и токены в сети TON. Перевод из другой сети может быть потерян.":"केवल TON नेटवर्क पर TON और टोकन भेजें। दूसरे नेटवर्क से भेजी गई राशि खो सकती है।",
  "QR-код адреса TON-кошелька":"TON वॉलेट पते का QR कोड","Адрес TON-кошелька":"TON वॉलेट का पता",
  "Подключение TON Connect временно недоступно.":"TON Connect कनेक्शन अस्थायी रूप से उपलब्ध नहीं है।",
  "Hybrid · условия согласуются":"हाइब्रिड · शर्तें आपसी सहमति से","устройств":"डिवाइस","не указан":"उल्लेख नहीं किया गया",
  "Обход белых списков":"व्हाइटलिस्ट बायपास",
  "Добавить VPN-сервис в каталог Finder":"Finder कैटलॉग में VPN सेवा जोड़ें","Кабинет":"डैशबोर्ड",
  "Партнёрские выплаты":"पार्टनर भुगतान","Telegram-бот или канал":"Telegram बॉट या चैनल",
  "PNG, JPG или WebP · до 2 МБ":"PNG, JPG या WebP · अधिकतम 2 MB",
  "Заявки":"अनुरोध","Добавить другой кошелёк":"दूसरा वॉलेट जोड़ें",
  "Эффективность VPN-сервисов":"VPN सेवाओं का प्रदर्शन","История проверок отсутствует":"जाँच का इतिहास उपलब्ध नहीं है",
  "Время последней проверки не определено":"पिछली जाँच का समय निर्धारित नहीं है",
  "Последняя проверка завершилась ошибкой":"पिछली जाँच में त्रुटि हुई",
  "За последние 5 минут подозрительные события не зарегистрированы.":"पिछले 5 मिनट में कोई संदिग्ध घटना दर्ज नहीं हुई।",
  "Неверная Telegram-авторизация":"Telegram प्रमाणीकरण अमान्य है",
  "Попытка доступа к функциям владельца":"मालिक के फ़ंक्शन तक पहुँचने का प्रयास",
  "Попытка доступа к чужому сообщению":"दूसरे उपयोगकर्ता के संदेश तक पहुँचने का प्रयास",
  "Профиль Telegram не зарегистрирован":"Telegram प्रोफ़ाइल पंजीकृत नहीं है",
  "Превышен лимит аналитики":"एनालिटिक्स सीमा पार हो गई",
  "Превышен лимит переходов":"क्लिक सीमा पार हो गई",
  "Неверный секрет Telegram webhook":"Telegram webhook सीक्रेट अमान्य है",
  "Внутренняя ошибка сервиса":"सेवा में आंतरिक त्रुटि",
  "Превышена обычная частота запросов":"अनुरोधों की सामान्य सीमा पार हो गई",
  "Записанных событий пока нет.":"अभी तक कोई घटना दर्ज नहीं हुई है।",
  "Нет подтверждённых проверок":"कोई पुष्ट जाँच उपलब्ध नहीं है",
  "Пока нет пользовательских измерений":"अभी उपयोगकर्ता मापन उपलब्ध नहीं हैं",
  "Автоматическая проверка восстановления не настроена":"स्वचालित रिकवरी जाँच कॉन्फ़िगर नहीं है",
  "Откройте приложение в Telegram, чтобы сменить тему.":"थीम बदलने के लिए ऐप को Telegram में खोलें।",
  "Нет доступа.":"पहुँच की अनुमति नहीं है।","Не удалось загрузить отзывы.":"समीक्षाएँ लोड नहीं हो सकीं।",
  "Связаться. Новых сообщений:":"संपर्क करें। नए संदेश:"
};


Object.assign(translations.hi, {
  "Один отзыв на пользователя для каждого сервиса. Его можно изменить позже.":"हर उपयोगकर्ता प्रत्येक सेवा के लिए केवल एक समीक्षा दे सकता है। इसे बाद में संपादित किया जा सकता है।",
  "Ошибки JavaScript":"JavaScript त्रुटियाँ","Активные за 7 дней":"पिछले 7 दिनों में सक्रिय",
  "Последние партнёрские переходы":"हाल के पार्टनर रेफ़रल क्लिक","Открыли приложение":"ऐप खोला",
  "Добавление в избранное":"पसंदीदा में जोड़ा","Удаление из сравнения":"तुलना से हटाया",
  "Тема":"थीम","Сессии":"सेशन","Статистика":"आँकड़े","Источники трафика":"ट्रैफ़िक स्रोत",
  "Фильтры":"फ़िल्टर","Новости":"समाचार","Стоимость":"कीमत","Сумма в USDT":"USDT में राशि",
  "Новости. Есть новое обновление":"समाचार: नया अपडेट उपलब्ध है","Кошелёк":"वॉलेट",
  "Покажите QR-код отправителю или поделитесь адресом кошелька.":"भेजने वाले को QR कोड दिखाएँ या अपने वॉलेट का पता साझा करें।",
  "QR-код временно недоступен":"QR कोड अभी उपलब्ध नहीं है",
  "Слишком много запросов. Попробуйте позже.":"बहुत अधिक अनुरोध किए गए। कृपया थोड़ी देर बाद प्रयास करें।",
  "Детали операции":"लेन-देन का विवरण","Опубликована":"प्रकाशित",
  "Приглашение":"आमंत्रण","Уникальные":"अद्वितीय उपयोगकर्ता","Предложить изменения":"बदलाव सुझाएँ",
  "Изменений пока нет.":"अभी कोई बदलाव नहीं है।","Одобрить":"स्वीकृत करें",
  "Код приглашения · 7 дней":"आमंत्रण कोड · 7 दिन","Количество стран":"देशों की संख्या",
  "Предлагаемый размер комиссии":"प्रस्तावित कमीशन दर","Отправить на модерацию":"मॉडरेशन के लिए भेजें",
  "Код приглашения скопирован.":"आमंत्रण कोड कॉपी हो गया।","Изменить данные":"जानकारी संपादित करें",
  "Не удалось получить данные блокчейна.":"ब्लॉकचेन से डेटा प्राप्त नहीं हो सका।",
  "на экран «Домой».":"होम स्क्रीन पर।","Поддержка VPN Finder":"VPN Finder सहायता",
  "История инцидентов":"घटनाओं का इतिहास",
  "Отзыв не прошёл модерацию. Вы можете отправить новую версию.":"समीक्षा मॉडरेशन में स्वीकृत नहीं हुई। आप संशोधित संस्करण भेज सकते हैं।",
  "Не удалось удалить отзыв. Попробуйте ещё раз.":"समीक्षा हटाई नहीं जा सकी। फिर से प्रयास करें।",
  "К последним сообщениям":"नवीनतम संदेशों पर जाएँ",
  "Ошибки браузера ограничены пятью событиями на один запуск приложения. Время загрузки измеряется по Navigation Timing API.":"हर ऐप लॉन्च पर अधिकतम पाँच ब्राउज़र त्रुटियाँ दर्ज की जाती हैं। लोड समय Navigation Timing API से मापा जाता है।",
  "Ошибка JavaScript":"JavaScript त्रुटि",
  "Сейчас собираются продуктовые события. Отдельный сбор ошибок JavaScript, времени загрузки и отказов запросов ещё не подключён, поэтому показатели не имитируются.":"अभी उत्पाद संबंधी घटनाएँ एकत्र की जा रही हैं। JavaScript त्रुटियों, लोड समय और अनुरोध विफलताओं की अलग ट्रैकिंग अभी सक्रिय नहीं है, इसलिए ऐसे आँकड़े दिखाए नहीं जाते।",
  "Партнёрские переходы":"पार्टनर रेफ़रल क्लिक",
  "Добавление Finder VPN на экран Домой":"Finder VPN को होम स्क्रीन पर जोड़ें",
  "Finder VPN теперь можно открывать с домашнего экрана.":"अब Finder VPN को होम स्क्रीन से खोला जा सकता है।",
  "Добавление на экран Домой не поддерживается на этом устройстве или в этой версии Telegram.":"इस डिवाइस या Telegram के इस संस्करण में होम स्क्रीन पर जोड़ने की सुविधा उपलब्ध नहीं है।",
  "Не удалось добавить Finder VPN. Попробуйте ещё раз.":"Finder VPN नहीं जोड़ा जा सका। फिर से प्रयास करें।",
  "Откройте Finder VPN в актуальной версии Telegram, чтобы добавить его на экран Домой.":"Finder VPN को होम स्क्रीन पर जोड़ने के लिए Telegram के नवीनतम संस्करण में खोलें।",
  "Мы работаем над сервисом и пополняем каталог новыми VPN. Открыты к сотрудничеству с владельцами сервисов. Чтобы предложить свой VPN, отправьте заявку через форму «Владельцам VPN». После рассмотрения мы добавим сервис в каталог.":"हम सेवा को बेहतर बना रहे हैं और कैटलॉग में नई VPN सेवाएँ जोड़ रहे हैं। हम सेवा मालिकों के साथ सहयोग के लिए तैयार हैं। अपनी VPN सेवा जोड़ने के लिए «VPN सेवा प्रदाताओं के लिए» फ़ॉर्म से अनुरोध भेजें। समीक्षा के बाद सेवा कैटलॉग में जोड़ी जाएगी।",
  "Поддержать VPN Finder":"VPN Finder का समर्थन करें",
  "Больше внимания вашему VPN":"आपकी VPN सेवा को अधिक पहचान",
  "24 ноября 2026":"24 नवंबर 2026",
  "Хотите добавить свой сервис или обсудить сотрудничество? Напишите нам через разделом":"अपनी सेवा जोड़ना चाहते हैं या साझेदारी पर बात करना चाहते हैं? इस अनुभाग के माध्यम से हमें लिखें",
  "«Владельцам VPN»":"«VPN सेवा प्रदाताओं के लिए»",
  "Для владельцев VPN":"VPN सेवा प्रदाताओं के लिए",
  "Владелец оплачивает размещение одного VPN-сервиса в каталоге на выбранный срок. До публикации сведения о сервисе проходят проверку. При необходимости мы можем запросить уточнения.":"मालिक चुनी गई अवधि के लिए कैटलॉग में एक VPN सेवा सूचीबद्ध करने का भुगतान करता है। प्रकाशित करने से पहले सेवा की जानकारी की जाँच की जाती है। आवश्यकता होने पर अतिरिक्त जानकारी माँगी जा सकती है।",
  "Продление на следующий срок оплачивается по той же стоимости, что и выбранный тариф. Срок размещения начинается с даты публикации сервиса в каталоге, а не с даты оплаты.":"अगली अवधि का नवीनीकरण चुने गए प्लान की समान कीमत पर होगा। लिस्टिंग की अवधि भुगतान की तारीख से नहीं, बल्कि कैटलॉग में सेवा प्रकाशित होने की तारीख से शुरू होती है।",
  "Владелец отправляет информацию о VPN-сервисе и контакт для связи.":"मालिक VPN सेवा की जानकारी और संपर्क विवरण भेजता है।",
  "Мы проверяем сведения и при необходимости запрашиваем уточнения.":"हम जानकारी की जाँच करते हैं और आवश्यकता होने पर स्पष्टीकरण माँगते हैं।",
  "До публикации согласовываются срок размещения и оплата.":"प्रकाशन से पहले लिस्टिंग की अवधि और भुगतान तय किए जाते हैं।",
  "После одобрения и подтверждения оплаты сервис публикуется в каталоге. С этого дня начинается срок размещения.":"स्वीकृति और भुगतान की पुष्टि के बाद सेवा कैटलॉग में प्रकाशित की जाती है। लिस्टिंग की अवधि उसी दिन से शुरू होती है।",
  "По вопросам размещения, оплаты и работы каталога можно обратиться в поддержку VPN Finder.":"लिस्टिंग, भुगतान या कैटलॉग के उपयोग से जुड़े सवालों के लिए VPN Finder सहायता से संपर्क करें।",
  "Помоги проекту развиваться и делать поиск VPN удобнее":"प्रोजेक्ट को आगे बढ़ाने और VPN खोजना आसान बनाने में मदद करें",
  "Переведи любую удобную сумму на адрес ниже Перед отправкой проверь сеть TON":"नीचे दिए गए पते पर अपनी सुविधानुसार राशि भेजें। भेजने से पहले TON नेटवर्क की जाँच करें।",
  "Выберите удобную сумму и оплатите USDT в сети TRON на защищённой странице PayHot":"उपयुक्त राशि चुनें और PayHot के सुरक्षित पेज पर TRON नेटवर्क के ज़रिए USDT से भुगतान करें।",
  "Telegram-бот или канал":"Telegram बॉट या चैनल",
  "Запрос отклонён: Telegram-подпись не прошла проверку. Доступ не предоставлен.":"अनुरोध अस्वीकार किया गया: Telegram हस्ताक्षर सत्यापन में विफल रहा। पहुँच नहीं दी गई।",
  "Запрос отклонён: проверка прав владельца не пройдена.":"अनुरोध अस्वीकार किया गया: मालिक के अधिकारों का सत्यापन विफल रहा।",
  "Запрос отклонён: доступ к чужому сообщению запрещён.":"अनुरोध अस्वीकार किया गया: दूसरे उपयोगकर्ता के संदेश तक पहुँच प्रतिबंधित है।",
  "Операция не продолжена: профиль не зарегистрирован. Это может быть штатным при первом входе.":"कार्रवाई आगे नहीं बढ़ी: प्रोफ़ाइल पंजीकृत नहीं है। पहली बार लॉगिन करते समय ऐसा होना सामान्य हो सकता है।",
  "Сработал лимит аналитики: запрос ограничен.":"एनालिटिक्स अनुरोध सीमा लागू हुई: अनुरोध सीमित कर दिया गया।",
  "Сработал лимит переходов: запрос ограничен.":"क्लिक अनुरोध सीमा लागू हुई: अनुरोध सीमित कर दिया गया।",
  "Webhook-запрос отклонён: секрет не совпал. При повторениях проверьте конфигурацию webhook.":"Webhook अनुरोध अस्वीकार किया गया: सीक्रेट मेल नहीं खाता। बार-बार होने पर webhook कॉन्फ़िगरेशन जाँचें।",
  "Техническая ошибка. Она сама по себе не доказывает атаку или перехват данных; требуется диагностика.":"तकनीकी त्रुटि अपने आप में हमले या डेटा इंटरसेप्शन का प्रमाण नहीं है; जाँच आवश्यक है।",
  "Наблюдатель зафиксировал превышение частоты запросов. В режиме наблюдения запросы не блокировались.":"मॉनिटर ने अनुरोधों की दर सीमा से अधिक दर्ज की। निगरानी मोड में अनुरोध ब्लॉक नहीं किए गए।",
  "Действие защиты не определено: требуется проверка события.":"सुरक्षा कार्रवाई निर्धारित नहीं है: घटना की जाँच आवश्यक है।",
  "Критических:":"गंभीर:","Не удалось создать счёт Stars Проверьте соединение и попробуйте ещё раз":"Stars इनवॉइस नहीं बनाया जा सका। कनेक्शन जाँचें और फिर से प्रयास करें।",
  "Размер логотипа не должен превышать 2 МБ.":"लोगो का आकार 2 MB से अधिक नहीं होना चाहिए।"
});


Object.assign(translations.hi, {
  "Активные за 7 дней":"पिछले 7 दिनों में सक्रिय",
  "Открыли приложение":"ऐप खोला",
  "Удаление из сравнения":"तुलना से हटाया",
  "Сессии":"सेशन",
  "Статистика":"आँकड़े",
  "Источники трафика":"ट्रैफ़िक स्रोत",
  "Новости":"समाचार",
  "Стоимость":"कीमत",
  "Сумма в USDT":"USDT में राशि",
  "Кошелёк":"वॉलेट",
  "Опубликована":"प्रकाशित",
  "Уникальные":"अद्वितीय",
  "Предложить изменения":"बदलाव सुझाएँ",
  "Одобрить":"स्वीकृत करें",
  "Количество стран":"देशों की संख्या",
  "Отправить на модерацию":"मॉडरेशन के लिए भेजें",
  "Изменить данные":"जानकारी संपादित करें",
  "Поддержка VPN Finder":"VPN Finder सहायता",
  "Не удалось создать счёт Stars Проверьте соединение и попробуйте ещё раз":"Stars इनवॉइस नहीं बनाया जा सका। इंटरनेट कनेक्शन जाँचें और फिर से प्रयास करें।"
});

let appLanguage = (() => {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    return ["en","ru","zh","hi","id","pt","vi","uk","ar","fa","es","de","ja"].includes(saved) ? saved : (() => { const code = String(tg?.initDataUnsafe?.user?.language_code || "").toLowerCase(); return code.startsWith("zh") ? "zh" : code.startsWith("hi") ? "hi" : code.startsWith("id") ? "id" : code.startsWith("pt") ? "pt" : code.startsWith("vi") ? "vi" : code.startsWith("uk") ? "uk" : code.startsWith("ar") ? "ar" : code.startsWith("fa") ? "fa" : code.startsWith("es") ? "es" : code.startsWith("de") ? "de" : code.startsWith("ja") ? "ja" : code.startsWith("en") ? "en" : "ru"; })();
  } catch (_) { return "ru"; }
})();
Object.assign(translations.en, {
  "Поверните устройство вертикально":"Rotate your device to portrait",
  "Мониторинг":"Monitoring","Обновить":"Refresh","Критическая проблема":"Critical issue","Есть предупреждения":"Warnings present","Серьёзных отклонений нет":"No significant issues",
  "Активные проблемы":"Active issues","События за час":"Events in the last hour","Ошибки за час":"Errors in the last hour","Переходы за 24 часа":"Clicks in 24 hours",
  "Состояние системы":"System status","Автоматические проверки":"Automated checks","Приём аналитических событий":"Analytics event intake","Проверка пройдена":"Check passed",
  "Последнее событие":"Last event","Последняя успешная запись":"Last successful write","p95 загрузки приложения":"App load p95","Последняя проверка":"Last check",
  "Пока нет данных":"No data yet","Отсутствие новых событий само по себе не считается сбоем: при низкой посещаемости это нормально. Доступность функции приёма событий проверяется отдельно.":"No new events do not automatically mean an outage; this is normal with low traffic. The event intake endpoint is checked separately.",
  "Автоматические уведомления":"Automatic alerts","Telegram владельцу":"Telegram to owner","Техническое состояние":"Technical health","Доступность приёма событий, ошибки и скорость загрузки":"Event intake, errors and load speed",
  "Партнёрские переходы":"Partner clicks","Падение общего числа переходов и переходов по отдельным VPN":"Drops in total clicks and individual VPN providers",
  "Активность аудитории":"Audience activity","Существенное снижение числа активных пользователей":"Significant decline in active users",
  "Качество данных":"Data quality","События без Telegram ID и некорректные данные":"Events without Telegram ID and invalid data",
  "Технические проверки":"Technical checks","Бизнес-показатели":"Business metrics","Каждые 5 минут":"Every 5 minutes","Каждый час":"Every hour",
  "Отправить тестовое уведомление":"Send test notification","Отправляем…":"Sending…","Тест отправлен":"Test sent","Не удалось отправить":"Could not send",
  "История инцидентов":"Incident history","Инцидентов пока нет. Система будет сохранять здесь обнаруженные отклонения.":"No incidents yet. Detected issues will appear here.",
  "Критично":"Critical","Внимание":"Warning","Информация":"Info","Активно":"Active","Устранено":"Resolved","Повторений: ":"Occurrences: ",
  "История проверок":"Check history","Последние 20":"Last 20","Техническая":"Technical","Бизнес":"Business","Успешно":"Success","Ошибка":"Error",
  "Проверки ещё не запускались.":"No checks have run yet.","Загружаем состояние системы…":"Loading system status…",
  "Не удалось загрузить мониторинг. Попробуйте обновить экран.":"Could not load monitoring. Try refreshing the screen.",
  "Нет доступа к мониторингу.":"Monitoring access denied.","Откройте приложение в Telegram, чтобы посмотреть мониторинг.":"Open the app in Telegram to view monitoring."
});

Object.assign(translations.en, {
  "Популярное":"Popular",
  "Каналы":"Channels","Боты":"Bots","Раскрыть":"Expand","Свернуть":"Collapse","Посмотреть все":"View all",
  "Настройки":"Settings","О проекте":"About","Управление":"Management","Информация":"Information",
  "Кошелёк":"Wallet","Не подключён":"Not connected","Подключён":"Connected","Недоступен":"Unavailable",
  "Пополнить кошелёк":"Receive funds","Покажите QR-код отправителю или поделитесь адресом кошелька.":"Show this QR code to the sender or share your wallet address.",
  "Ваш адрес TON":"Your TON address","Адрес кошелька":"Wallet address","Копировать адрес":"Copy address",
  "Поделиться адресом":"Share address","QR-код временно недоступен":"QR code temporarily unavailable",
  "Отправляйте только TON и токены в сети TON. Перевод из другой сети может быть потерян.":"Only send TON and tokens on the TON network. Transfers from other networks may be lost.",
  "Общая стоимость активов":"Total asset value","Получить":"Receive","Обозреватель":"Explorer","Активы":"Assets",
  "Последние операции":"Recent transactions","Операций пока нет":"No transactions yet","Отключить кошелёк":"Disconnect wallet",
  "Подключите TON-кошелёк, чтобы видеть баланс, токены и историю операций.":"Connect a TON wallet to view your balance, tokens and transaction history.",
  "Подключение защищено TON Connect":"Connection secured by TON Connect","Не удалось загрузить данные":"Could not load data",
  "Повторить":"Try again","Слишком много запросов. Попробуйте позже.":"Too many requests. Please try again later.",
  "Сервис данных временно недоступен.":"The data service is temporarily unavailable.","Токен":"Token",
  "QR-код адреса TON-кошелька":"TON wallet address QR code","Мой адрес TON-кошелька":"My TON wallet address",
  "Адрес TON-кошелька":"TON wallet address","Получение":"Received","Операция":"Transaction",
  "Детали операции":"Transaction details","В обработке":"Processing","Неуспешно":"Failed","Успешно":"Successful",
  "Действие":"Action","Не предоставлен":"Not provided","Адрес скопирован":"Address copied",
  "Скопировано":"Copied","Не удалось скопировать адрес":"Could not copy address",
  "Отключить кошелёк?":"Disconnect wallet?","Вы сможете подключить его снова.":"You can reconnect it at any time.",
  "Отмена":"Cancel","Отключить":"Disconnect","Вы уверены, что хотите отключить кошелёк?":"Are you sure you want to disconnect your wallet?",
  "Подключение TON Connect временно недоступно.":"TON Connect is temporarily unavailable.",
  "Сервис":"Service","Характеристики":"Specifications","Партнёрство":"Partnership","Контакт":"Contact",
  "Черновик":"Draft","Отправлена":"Submitted","На проверке":"Under review","Нужны изменения":"Changes required",
  "Одобрена":"Approved","Опубликована":"Published","Отклонена":"Rejected","На модерации":"Pending moderation",
  "Активен":"Active","Приостановлен":"Paused","Приглашение":"Invitation","Отозвано":"Revoked","В обработке":"Processing",
  "Откройте Mini App через Telegram.":"Open the Mini App through Telegram.",
  "Не удалось подтвердить Telegram.":"Could not verify your Telegram account.",
  "Не удалось выполнить запрос.":"Could not complete the request.",
  "Нужно внести изменения.":"Changes are required.","Мы проверяем заявку. Статус обновится здесь.":"Your application is being reviewed. Its status will be updated here.",
  "Просмотры":"Views","Переходы":"Clicks","Уникальные":"Unique","Подтверждённые":"Verified","просмотров ·":"views ·","переходов ·":"clicks ·","уникальных":"unique",
  "Hybrid · условия согласуются":"Hybrid · terms to be agreed","По договорённости":"By agreement","Импорт":"Import",
  "Вручную":"Manually","Ожидает решения команды":"Awaiting the team's decision","Ваши партнёрства":"Your partnerships",
  "устройств":"devices","стран":"countries","Обход белых списков":"Whitelist bypass","Без обхода белых списков":"No whitelist bypass",
  "не указан":"not specified","Описание не указано":"No description provided","Тарифы:":"Plans:",
  "Комиссия:":"Commission:","Подтверждение:":"Confirmation:","Скопировать ссылку":"Copy link",
  "Предложить изменения":"Suggest changes","Сервис ещё не добавлен.":"No service has been added yet.",
  "Добавить VPN-сервис":"Add VPN service","Изменение №":"Update #","История изменений":"Change history",
  "Изменений пока нет.":"No changes yet.","Мой VPN":"My VPN","Кабинет пока недоступен.":"Partner dashboard is not available yet.",
  "Исправить заявку":"Edit application","Заявка":"Application","Сайт:":"Website:","Контакт:":"Contact:",
  "Возможности:":"Features:","Партнёрство:":"Partnership:","Комментарий:":"Comment:",
  "Одобрить":"Approve","Запросить изменения":"Request changes","Отклонить":"Reject",
  "Партнёрская ссылка для каталога":"Affiliate link for the directory","Опубликовать":"Publish",
  "Новых заявок нет.":"No new applications.","Изменения":"Changes","Новых изменений нет.":"No new changes.",
  "Пригласить владельца":"Invite an owner","Создать приглашение":"Create invitation","Код приглашения · 7 дней":"Invitation code · 7 days",
  "Скопировать код":"Copy code","Заявки и модерация":"Applications and moderation","Партнёры":"Partners",
  "Логотип":"Logo","Убрать логотип":"Remove logo","Минимальная цена":"Minimum price","Валюта":"Currency",
  "Количество устройств":"Number of devices","Количество стран":"Number of countries","Пробный период, дней":"Free trial, days",
  "Лимит трафика":"Data limit","Платформы · через запятую":"Platforms · comma-separated",
  "Тарифы · название — цена — срок":"Plans · name — price — duration","Возможности · по одной на строку":"Features · one per line",
  "Обход белых списков":"Whitelist bypass","Поддерживается":"Supported","Не поддерживается":"Not supported",
  "Условия возврата":"Refund policy","Модель вознаграждения":"Commission model","Предлагаемый размер комиссии":"Proposed commission",
  "Валюта комиссии":"Commission currency","Способ подтверждения":"Verification method","Telegram для связи":"Telegram contact",
  "Отправить на модерацию":"Submit for moderation","Отмена":"Cancel","Название партнёра":"Partner name",
  "Telegram ID владельца":"Owner Telegram ID","Введите код приглашения.":"Enter the invitation code.",
  "Приглашение принято.":"Invitation accepted.","Приглашение создано.":"Invitation created.",
  "Код приглашения скопирован.":"Invitation code copied.","Ссылка скопирована.":"Link copied.",
  "Сначала добавьте VPN-сервис, чтобы открыть кабинет.":"Add a VPN service first to open the dashboard.",
  "Не удалось открыть изображение. Выберите PNG, JPG или WebP.":"Could not open the image. Choose a PNG, JPG or WebP file.",
  "Размер изображения слишком большой.":"The image file is too large.","Не удалось обработать изображение.":"Could not process the image.",
  "Не удалось подготовить логотип в допустимом размере.":"Could not resize the logo to an accepted size.",
  "Не удалось загрузить логотип.":"Could not upload the logo.","Отправляем на модерацию…":"Submitting for moderation…",
  "Изменения отправлены на модерацию.":"Changes submitted for moderation.",
  "Создаём приглашение…":"Creating invitation…","Одобрить изменения?":"Approve these changes?",
  "Отклонить?":"Reject?","Опубликовать VPN в каталоге?":"Publish this VPN in the directory?",
  "Запросить изменения?":"Request changes?","Добавьте комментарий для владельца.":"Add a comment for the owner.",
  "Укажите партнёрскую ссылку для каталога.":"Enter the affiliate link for the directory.",
  "Готово":"Done","Логотип выбран":"Logo selected",
  "Владельцам VPN":"For VPN providers","Добавить VPN сервис в каталог finder":"Add a VPN service to the Finder directory",
  "Партнерам VPN Finder":"VPN Finder partners","Подключить сервис":"Connect service",
  "Кабинет партнёра":"Partner dashboard","Изменить данные":"Edit details",
  "Название":"Name","Официальный сайт":"Official website","Описание":"Description",
  "Логотип · ссылка":"Logo · URL","Тарифы":"Plans","Условия возврата":"Refund policy",
  "Проверка":"Review","Владелец":"Owner","Отправляем…":"Sending…","Ошибка":"Error",
  "Подключите кошелёк":"Connect wallet","Не удалось получить данные блокчейна.":"Could not retrieve blockchain data.",
  "Данные получены из TON-блокчейна":"Data retrieved from the TON blockchain",
  "Тип операции":"Transaction type","Сумма":"Amount","Отправитель":"Sender","Получатель":"Recipient",
  "Дата":"Date","Комиссия сети":"Network fee","ID события":"Event ID","Пополнение кошелька":"Wallet deposit",
  "Токен не проверен":"Unverified token","не проверен":"unverified"
});


Object.assign(translations.id, {
  "Пока нет оценок":"Belum ada penilaian","Пока нет отзывов. Будьте первым.":"Belum ada ulasan. Jadilah yang pertama.",
  "Оценить сервис":"Beri nilai layanan","Отзывы":"Ulasan","Написать отзыв":"Tulis ulasan","Изменить отзыв":"Edit ulasan",
  "Ваш отзыв":"Ulasan Anda","Ваша оценка":"Penilaian Anda","Отзыв":"Ulasan","Опубликовать":"Terbitkan",
  "Поиск":"Cari","Очистить поиск":"Hapus pencarian","Популярное":"Populer","Каналы":"Kanal","Боты":"Bot",
  "Раскрыть":"Tampilkan","Свернуть":"Ciutkan","Посмотреть все":"Lihat semua","Фильтры":"Filter","Все":"Semua",
  "Бесплатно":"Gratis","Сравнение":"Perbandingan","Избранное":"Favorit","Профиль":"Profil","Язык":"Bahasa",
  "Русский":"Русский","English":"English","Выберите язык приложения":"Pilih bahasa aplikasi","简体中文":"简体中文",
  "Тема":"Tema","Светлая":"Terang","Тёмная":"Gelap","Системная":"Sistem","Поддержка":"Dukungan",
  "Настройки":"Pengaturan","О проекте":"Tentang","Информация":"Informasi","Кошелёк":"Dompet",
  "Не подключён":"Belum terhubung","Подключён":"Terhubung","Недоступен":"Tidak tersedia","Пополнить кошелёк":"Isi saldo dompet",
  "Получить":"Terima","Активы":"Aset","Последние операции":"Transaksi terbaru","Операций пока нет":"Belum ada transaksi",
  "Отключить кошелёк":"Putuskan dompet","Подключите кошелёк":"Hubungkan dompet","Повторить":"Coba lagi",
  "Загрузка":"Memuat","Загрузка профиля…":"Memuat profil…","Не удалось загрузить профиль":"Gagal memuat profil",
  "Откройте приложение через Telegram":"Buka aplikasi melalui Telegram","Откройте приложение в Telegram, чтобы сменить язык.":"Buka aplikasi di Telegram untuk mengubah bahasa.",
  "Новости":"Berita","Ваше сообщение":"Pesan Anda","Название VPN":"Nama VPN","Контакт для связи":"Kontak",
  "Выберите сервисы":"Pilih layanan","Стоимость":"Harga","Платформы":"Platform","Отправляем…":"Mengirim…",
  "Поддержать проект":"Dukung proyek","Спасибо за поддержку VPN Finder!":"Terima kasih telah mendukung VPN Finder!",
  "Оплата отменена":"Pembayaran dibatalkan","Сумма в USDT":"Jumlah dalam USDT","Скопировать сумму":"Salin jumlah",
  "Сумма скопирована.":"Jumlah disalin.","Каталог Finder":"Katalog Finder","В этой категории пока нет сервисов":"Belum ada layanan dalam kategori ini",
  "Сортировка:":"Urutkan:","Сначала дешевле":"Harga terendah","Топ":"Teratas","Разделы профиля":"Bagian profil",
  "Управление":"Kelola","Сообщение":"Pesan","Новости. Есть новое обновление":"Berita: ada pembaruan baru",
  "Не удалось загрузить данные":"Gagal memuat data","Слишком много запросов. Попробуйте позже.":"Terlalu banyak permintaan. Coba lagi nanti.",
  "Сервис":"Layanan","Черновик":"Draf","Отправлена":"Terkirim","На проверке":"Sedang ditinjau",
  "Нужны изменения":"Perlu perubahan","Одобрена":"Disetujui","Опубликована":"Dipublikasikan","Отклонена":"Ditolak",
  "На модерации":"Dalam moderasi","Активен":"Aktif","Приостановлен":"Ditangguhkan","Приглашение":"Undangan",
  "Отозвано":"Dicabut","Ваши партнёрства":"Kemitraan Anda","Описание не указано":"Deskripsi belum tersedia",
  "Тарифы:":"Paket:","Комиссия:":"Komisi:","Скопировать ссылку":"Salin tautan","Предложить изменения":"Ajukan perubahan",
  "Сервис ещё не добавлен.":"Layanan belum ditambahkan.","Добавить VPN-сервис":"Tambahkan layanan VPN",
  "История изменений":"Riwayat perubahan","Изменений пока нет.":"Belum ada perubahan.","Исправить заявку":"Perbaiki pengajuan",
  "Заявка":"Pengajuan","Сайт:":"Situs:","Контакт:":"Kontak:","Возможности:":"Fitur:","Партнёрство:":"Kemitraan:",
  "Комментарий:":"Komentar:","Одобрить":"Setujui","Запросить изменения":"Minta perubahan","Отклонить":"Tolak",
  "Новых заявок нет.":"Tidak ada pengajuan baru.","Изменения":"Perubahan","Новых изменений нет.":"Tidak ada perubahan baru.",
  "Пригласить владельца":"Undang pemilik layanan","Создать приглашение":"Buat undangan","Скопировать код":"Salin kode",
  "Заявки и модерация":"Pengajuan dan moderasi","Партнёры":"Mitra","Логотип":"Logo","Убрать логотип":"Hapus logo",
  "Минимальная цена":"Harga minimum","Валюта":"Mata uang","Количество устройств":"Jumlah perangkat",
  "Количество стран":"Jumlah negara","Пробный период, дней":"Masa uji coba, hari","Лимит трафика":"Batas data",
  "Поддерживается":"Didukung","Не поддерживается":"Tidak didukung","Условия возврата":"Ketentuan pengembalian dana",
  "Модель вознаграждения":"Model imbalan","Способ подтверждения":"Metode konfirmasi","Telegram для связи":"Telegram untuk kontak",
  "Отправить на модерацию":"Kirim untuk moderasi","Название партнёра":"Nama mitra","Ошибка":"Kesalahan",
  "Готово":"Selesai","Владельцам VPN":"Untuk pemilik VPN","Подключить сервис":"Tambahkan layanan",
  "Кабинет партнёра":"Dasbor mitra","Изменить данные":"Ubah data","Название":"Nama","Официальный сайт":"Situs resmi",
  "Описание":"Deskripsi","Тарифы":"Paket","Проверка":"Verifikasi","Владелец":"Pemilik",
  "Поддержка VPN Finder":"Dukungan VPN Finder","Поддержать VPN Finder":"Dukung VPN Finder",
  "Открыть кабинет":"Buka dasbor","Возможности платформы":"Fitur platform","Перейти к оплате":"Lanjutkan ke pembayaran",
  "Бизнес-мониторинг":"Pemantauan bisnis","Система работает":"Sistem berfungsi","Критическая проблема":"Masalah kritis",
  "Есть предупреждения":"Ada peringatan","Состояние системы":"Status sistem","Автоматические проверки":"Pemeriksaan otomatis",
  "Последнее событие":"Peristiwa terakhir","Пока нет данных":"Belum ada data","Активные проблемы":"Masalah aktif",
  "История инцидентов":"Riwayat insiden","Критично":"Kritis","Внимание":"Perhatian","Активно":"Aktif","Устранено":"Diselesaikan",
  "Удалить":"Hapus","Отзыв ожидает проверки":"Ulasan menunggu pemeriksaan","Удалить отзыв":"Hapus ulasan",
  "К последним сообщениям":"Ke pesan terbaru","Сегодня":"Hari ini","7 дней":"7 hari","30 дней":"30 hari","Всё время":"Sepanjang waktu",
  "Обзор":"Ringkasan","Аудитория":"Audiens","Воронка":"Corong","VPN-сервисы":"Layanan VPN","Финансы":"Keuangan",
  "География":"Geografi","Техника":"Teknis","Новые за период":"Baru dalam periode","Активные за период":"Aktif dalam periode",
  "Вернувшиеся":"Pengguna kembali","Просмотры":"Tayangan","Пользователи":"Pengguna","Финансовая аналитика":"Analisis keuangan",
  "Сессии":"Sesi","События":"Peristiwa","Переходы":"Klik","Источники":"Sumber","Статистика":"Statistik",
  "Источники трафика":"Sumber lalu lintas","Тип":"Jenis","Статус":"Status","Сумма":"Jumlah","Комиссия":"Komisi",
  "Отмена":"Batal","Закрыть":"Tutup","Открыть":"Buka","Подключён":"Terhubung","Не удалось выполнить запрос.":"Permintaan gagal."
});
Object.assign(translations.pt, {
  "Пока нет оценок":"Ainda não há avaliações","Пока нет отзывов. Будьте первым.":"Ainda não há avaliações. Seja o primeiro.",
  "Оценить сервис":"Avaliar serviço","Отзывы":"Avaliações","Написать отзыв":"Escrever avaliação","Изменить отзыв":"Editar avaliação",
  "Ваш отзыв":"Sua avaliação","Ваша оценка":"Sua nota","Отзыв":"Avaliação","Опубликовать":"Publicar",
  "Поиск":"Buscar","Очистить поиск":"Limpar busca","Популярное":"Popular","Каналы":"Canais","Боты":"Bots",
  "Раскрыть":"Expandir","Свернуть":"Recolher","Посмотреть все":"Ver todos","Фильтры":"Filtros","Все":"Todos",
  "Бесплатно":"Grátis","Сравнение":"Comparação","Избранное":"Favoritos","Профиль":"Perfil","Язык":"Idioma",
  "Русский":"Русский","English":"English","Выберите язык приложения":"Selecione o idioma do aplicativo","简体中文":"简体中文",
  "Тема":"Tema","Светлая":"Claro","Тёмная":"Escuro","Системная":"Sistema","Поддержка":"Suporte",
  "Настройки":"Configurações","О проекте":"Sobre","Информация":"Informações","Кошелёк":"Carteira",
  "Не подключён":"Desconectada","Подключён":"Conectada","Недоступен":"Indisponível","Пополнить кошелёк":"Adicionar saldo",
  "Получить":"Receber","Активы":"Ativos","Последние операции":"Transações recentes","Операций пока нет":"Ainda não há transações",
  "Отключить кошелёк":"Desconectar carteira","Подключите кошелёк":"Conecte a carteira","Повторить":"Tentar novamente",
  "Загрузка":"Carregando","Загрузка профиля…":"Carregando perfil…","Не удалось загрузить профиль":"Não foi possível carregar o perfil",
  "Откройте приложение через Telegram":"Abra o aplicativo pelo Telegram","Откройте приложение в Telegram, чтобы сменить язык.":"Abra o aplicativo no Telegram para alterar o idioma.",
  "Новости":"Notícias","Ваше сообщение":"Sua mensagem","Название VPN":"Nome da VPN","Контакт для связи":"Contato",
  "Выберите сервисы":"Selecione os serviços","Стоимость":"Preço","Платформы":"Plataformas","Отправляем…":"Enviando…",
  "Поддержать проект":"Apoiar o projeto","Спасибо за поддержку VPN Finder!":"Obrigado por apoiar o VPN Finder!",
  "Оплата отменена":"Pagamento cancelado","Сумма в USDT":"Valor em USDT","Скопировать сумму":"Copiar valor",
  "Сумма скопирована.":"Valor copiado.","Каталог Finder":"Catálogo Finder","В этой категории пока нет сервисов":"Ainda não há serviços nesta categoria",
  "Сортировка:":"Ordenar:","Сначала дешевле":"Menor preço primeiro","Топ":"Destaques","Разделы профиля":"Seções do perfil",
  "Управление":"Gerenciar","Сообщение":"Mensagem","Новости. Есть новое обновление":"Notícias: há uma nova atualização",
  "Не удалось загрузить данные":"Não foi possível carregar os dados","Слишком много запросов. Попробуйте позже.":"Muitas solicitações. Tente novamente mais tarde.",
  "Сервис":"Serviço","Черновик":"Rascunho","Отправлена":"Enviada","На проверке":"Em análise",
  "Нужны изменения":"Alterações necessárias","Одобрена":"Aprovada","Опубликована":"Publicada","Отклонена":"Rejeitada",
  "На модерации":"Em moderação","Активен":"Ativo","Приостановлен":"Suspenso","Приглашение":"Convite",
  "Отозвано":"Revogado","Ваши партнёрства":"Suas parcerias","Описание не указано":"Descrição não informada",
  "Тарифы:":"Planos:","Комиссия:":"Comissão:","Скопировать ссылку":"Copiar link","Предложить изменения":"Sugerir alterações",
  "Сервис ещё не добавлен.":"O serviço ainda não foi adicionado.","Добавить VPN-сервис":"Adicionar serviço VPN",
  "История изменений":"Histórico de alterações","Изменений пока нет.":"Ainda não há alterações.","Исправить заявку":"Corrigir solicitação",
  "Заявка":"Solicitação","Сайт:":"Site:","Контакт:":"Contato:","Возможности:":"Recursos:","Партнёрство:":"Parceria:",
  "Комментарий:":"Comentário:","Одобрить":"Aprovar","Запросить изменения":"Solicitar alterações","Отклонить":"Rejeitar",
  "Новых заявок нет.":"Não há novas solicitações.","Изменения":"Alterações","Новых изменений нет.":"Não há novas alterações.",
  "Пригласить владельца":"Convidar proprietário","Создать приглашение":"Criar convite","Скопировать код":"Copiar código",
  "Заявки и модерация":"Solicitações e moderação","Партнёры":"Parceiros","Логотип":"Logotipo","Убрать логотип":"Remover logotipo",
  "Минимальная цена":"Preço mínimo","Валюта":"Moeda","Количество устройств":"Número de dispositivos",
  "Количество стран":"Número de países","Пробный период, дней":"Período de teste, dias","Лимит трафика":"Limite de tráfego",
  "Поддерживается":"Compatível","Не поддерживается":"Não compatível","Условия возврата":"Política de reembolso",
  "Модель вознаграждения":"Modelo de remuneração","Способ подтверждения":"Método de confirmação","Telegram для связи":"Telegram para contato",
  "Отправить на модерацию":"Enviar para moderação","Название партнёра":"Nome do parceiro","Ошибка":"Erro",
  "Готово":"Concluído","Владельцам VPN":"Para proprietários de VPN","Подключить сервис":"Adicionar serviço",
  "Кабинет партнёра":"Painel do parceiro","Изменить данные":"Editar dados","Название":"Nome","Официальный сайт":"Site oficial",
  "Описание":"Descrição","Тарифы":"Planos","Проверка":"Verificação","Владелец":"Proprietário",
  "Поддержка VPN Finder":"Suporte do VPN Finder","Поддержать VPN Finder":"Apoiar o VPN Finder",
  "Открыть кабинет":"Abrir painel","Возможности платформы":"Recursos da plataforma","Перейти к оплате":"Ir para pagamento",
  "Бизнес-мониторинг":"Monitoramento do negócio","Система работает":"Sistema funcionando","Критическая проблема":"Problema crítico",
  "Есть предупреждения":"Há avisos","Состояние системы":"Status do sistema","Автоматические проверки":"Verificações automáticas",
  "Последнее событие":"Último evento","Пока нет данных":"Ainda não há dados","Активные проблемы":"Problemas ativos",
  "История инцидентов":"Histórico de incidentes","Критично":"Crítico","Внимание":"Atenção","Активно":"Ativo","Устранено":"Resolvido",
  "Удалить":"Excluir","Отзыв ожидает проверки":"Avaliação aguardando análise","Удалить отзыв":"Excluir avaliação",
  "К последним сообщениям":"Ir para as mensagens mais recentes","Сегодня":"Hoje","7 дней":"7 dias","30 дней":"30 dias","Всё время":"Todo o período",
  "Обзор":"Visão geral","Аудитория":"Público","Воронка":"Funil","VPN-сервисы":"Serviços VPN","Финансы":"Finanças",
  "География":"Geografia","Техника":"Técnico","Новые за период":"Novos no período","Активные за период":"Ativos no período",
  "Вернувшиеся":"Recorrentes","Просмотры":"Visualizações","Пользователи":"Usuários","Финансовая аналитика":"Análise financeira",
  "Сессии":"Sessões","События":"Eventos","Переходы":"Cliques","Источники":"Fontes","Статистика":"Estatísticas",
  "Источники трафика":"Fontes de tráfego","Тип":"Tipo","Статус":"Status","Сумма":"Valor","Комиссия":"Comissão",
  "Отмена":"Cancelar","Закрыть":"Fechar","Открыть":"Abrir","Не удалось выполнить запрос.":"Não foi possível concluir a solicitação."
});
Object.assign(translations.vi, {
  "Пока нет оценок":"Chưa có đánh giá","Пока нет отзывов. Будьте первым.":"Chưa có bài đánh giá nào. Hãy là người đầu tiên.",
  "Оценить сервис":"Đánh giá dịch vụ","Отзывы":"Đánh giá","Написать отзыв":"Viết đánh giá","Изменить отзыв":"Sửa đánh giá",
  "Ваш отзыв":"Đánh giá của bạn","Ваша оценка":"Điểm đánh giá của bạn","Отзыв":"Đánh giá","Опубликовать":"Đăng",
  "Поиск":"Tìm kiếm","Очистить поиск":"Xóa tìm kiếm","Популярное":"Phổ biến","Каналы":"Kênh","Боты":"Bot",
  "Раскрыть":"Mở rộng","Свернуть":"Thu gọn","Посмотреть все":"Xem tất cả","Фильтры":"Bộ lọc","Все":"Tất cả",
  "Бесплатно":"Miễn phí","Сравнение":"So sánh","Избранное":"Yêu thích","Профиль":"Hồ sơ","Язык":"Ngôn ngữ",
  "Русский":"Русский","English":"English","Выберите язык приложения":"Chọn ngôn ngữ ứng dụng","简体中文":"简体中文",
  "Тема":"Giao diện","Светлая":"Sáng","Тёмная":"Tối","Системная":"Theo hệ thống","Поддержка":"Hỗ trợ",
  "Настройки":"Cài đặt","О проекте":"Giới thiệu","Информация":"Thông tin","Кошелёк":"Ví",
  "Не подключён":"Chưa kết nối","Подключён":"Đã kết nối","Недоступен":"Không khả dụng","Пополнить кошелёк":"Nạp ví",
  "Получить":"Nhận","Активы":"Tài sản","Последние операции":"Giao dịch gần đây","Операций пока нет":"Chưa có giao dịch",
  "Отключить кошелёк":"Ngắt kết nối ví","Подключите кошелёк":"Kết nối ví","Повторить":"Thử lại",
  "Загрузка":"Đang tải","Загрузка профиля…":"Đang tải hồ sơ…","Не удалось загрузить профиль":"Không thể tải hồ sơ",
  "Откройте приложение через Telegram":"Mở ứng dụng qua Telegram","Откройте приложение в Telegram, чтобы сменить язык.":"Mở ứng dụng trong Telegram để đổi ngôn ngữ.",
  "Новости":"Tin tức","Ваше сообщение":"Tin nhắn của bạn","Название VPN":"Tên VPN","Контакт для связи":"Thông tin liên hệ",
  "Выберите сервисы":"Chọn dịch vụ","Стоимость":"Giá","Платформы":"Nền tảng","Отправляем…":"Đang gửi…",
  "Поддержать проект":"Ủng hộ dự án","Спасибо за поддержку VPN Finder!":"Cảm ơn bạn đã ủng hộ VPN Finder!",
  "Оплата отменена":"Đã hủy thanh toán","Сумма в USDT":"Số tiền bằng USDT","Скопировать сумму":"Sao chép số tiền",
  "Сумма скопирована.":"Đã sao chép số tiền.","Каталог Finder":"Danh mục Finder","В этой категории пока нет сервисов":"Chưa có dịch vụ trong danh mục này",
  "Сортировка:":"Sắp xếp:","Сначала дешевле":"Giá thấp trước","Топ":"Nổi bật","Разделы профиля":"Mục hồ sơ",
  "Управление":"Quản lý","Сообщение":"Tin nhắn","Новости. Есть новое обновление":"Tin tức: có cập nhật mới",
  "Не удалось загрузить данные":"Không thể tải dữ liệu","Слишком много запросов. Попробуйте позже.":"Quá nhiều yêu cầu. Vui lòng thử lại sau.",
  "Сервис":"Dịch vụ","Черновик":"Bản nháp","Отправлена":"Đã gửi","На проверке":"Đang xét duyệt",
  "Нужны изменения":"Cần chỉnh sửa","Одобрена":"Đã duyệt","Опубликована":"Đã xuất bản","Отклонена":"Bị từ chối",
  "На модерации":"Đang kiểm duyệt","Активен":"Đang hoạt động","Приостановлен":"Đã tạm dừng","Приглашение":"Lời mời",
  "Отозвано":"Đã thu hồi","Ваши партнёрства":"Đối tác của bạn","Описание не указано":"Chưa có mô tả",
  "Тарифы:":"Gói dịch vụ:","Комиссия:":"Hoa hồng:","Скопировать ссылку":"Sao chép liên kết","Предложить изменения":"Đề xuất chỉnh sửa",
  "Сервис ещё не добавлен.":"Dịch vụ chưa được thêm.","Добавить VPN-сервис":"Thêm dịch vụ VPN",
  "История изменений":"Lịch sử chỉnh sửa","Изменений пока нет.":"Chưa có thay đổi.","Исправить заявку":"Chỉnh sửa yêu cầu",
  "Заявка":"Yêu cầu","Сайт:":"Trang web:","Контакт:":"Liên hệ:","Возможности:":"Tính năng:","Партнёрство:":"Hợp tác:",
  "Комментарий:":"Ghi chú:","Одобрить":"Phê duyệt","Запросить изменения":"Yêu cầu chỉnh sửa","Отклонить":"Từ chối",
  "Новых заявок нет.":"Không có yêu cầu mới.","Изменения":"Thay đổi","Новых изменений нет.":"Không có thay đổi mới.",
  "Пригласить владельца":"Mời chủ sở hữu","Создать приглашение":"Tạo lời mời","Скопировать код":"Sao chép mã",
  "Заявки и модерация":"Yêu cầu và kiểm duyệt","Партнёры":"Đối tác","Логотип":"Logo","Убрать логотип":"Xóa logo",
  "Минимальная цена":"Giá tối thiểu","Валюта":"Tiền tệ","Количество устройств":"Số lượng thiết bị",
  "Количество стран":"Số quốc gia","Пробный период, дней":"Thời gian dùng thử, ngày","Лимит трафика":"Giới hạn dữ liệu",
  "Поддерживается":"Được hỗ trợ","Не поддерживается":"Không được hỗ trợ","Условия возврата":"Điều khoản hoàn tiền",
  "Модель вознаграждения":"Mô hình thưởng","Способ подтверждения":"Phương thức xác nhận","Telegram для связи":"Telegram liên hệ",
  "Отправить на модерацию":"Gửi kiểm duyệt","Название партнёра":"Tên đối tác","Ошибка":"Lỗi",
  "Готово":"Xong","Владельцам VPN":"Dành cho chủ VPN","Подключить сервис":"Thêm dịch vụ",
  "Кабинет партнёра":"Bảng điều khiển đối tác","Изменить данные":"Sửa thông tin","Название":"Tên","Официальный сайт":"Trang web chính thức",
  "Описание":"Mô tả","Тарифы":"Gói dịch vụ","Проверка":"Xác minh","Владелец":"Chủ sở hữu",
  "Поддержка VPN Finder":"Hỗ trợ VPN Finder","Поддержать VPN Finder":"Ủng hộ VPN Finder",
  "Открыть кабинет":"Mở bảng điều khiển","Возможности платформы":"Tính năng nền tảng","Перейти к оплате":"Tiến hành thanh toán",
  "Бизнес-мониторинг":"Giám sát hoạt động","Система работает":"Hệ thống đang hoạt động","Критическая проблема":"Sự cố nghiêm trọng",
  "Есть предупреждения":"Có cảnh báo","Состояние системы":"Trạng thái hệ thống","Автоматические проверки":"Kiểm tra tự động",
  "Последнее событие":"Sự kiện gần nhất","Пока нет данных":"Chưa có dữ liệu","Активные проблемы":"Sự cố đang hoạt động",
  "История инцидентов":"Lịch sử sự cố","Критично":"Nghiêm trọng","Внимание":"Chú ý","Активно":"Đang hoạt động","Устранено":"Đã khắc phục",
  "Удалить":"Xóa","Отзыв ожидает проверки":"Đánh giá đang chờ duyệt","Удалить отзыв":"Xóa đánh giá",
  "К последним сообщениям":"Đến tin nhắn mới nhất","Сегодня":"Hôm nay","7 дней":"7 ngày","30 дней":"30 ngày","Всё время":"Toàn bộ thời gian",
  "Обзор":"Tổng quan","Аудитория":"Người dùng","Воронка":"Phễu chuyển đổi","VPN-сервисы":"Dịch vụ VPN","Финансы":"Tài chính",
  "География":"Địa lý","Техника":"Kỹ thuật","Новые за период":"Người dùng mới","Активные за период":"Người dùng hoạt động",
  "Вернувшиеся":"Người dùng quay lại","Просмотры":"Lượt xem","Пользователи":"Người dùng","Финансовая аналитика":"Phân tích tài chính",
  "Сессии":"Phiên","События":"Sự kiện","Переходы":"Lượt nhấp","Источники":"Nguồn","Статистика":"Thống kê",
  "Источники трафика":"Nguồn lưu lượng","Тип":"Loại","Статус":"Trạng thái","Сумма":"Số tiền","Комиссия":"Hoa hồng",
  "Отмена":"Hủy","Закрыть":"Đóng","Открыть":"Mở","Не удалось выполнить запрос.":"Không thể thực hiện yêu cầu."
});
Object.assign(translations.uk, {
  "Пока нет оценок":"Поки немає оцінок","Пока нет отзывов. Будьте первым.":"Відгуків ще немає. Будьте першим.",
  "Оценить сервис":"Оцінити сервіс","Отзывы":"Відгуки","Написать отзыв":"Написати відгук","Изменить отзыв":"Змінити відгук",
  "Ваш отзыв":"Ваш відгук","Ваша оценка":"Ваша оцінка","Отзыв":"Відгук","Опубликовать":"Опублікувати",
  "Поиск":"Пошук","Очистить поиск":"Очистити пошук","Популярное":"Популярне","Каналы":"Канали","Боты":"Боти",
  "Раскрыть":"Розгорнути","Свернуть":"Згорнути","Посмотреть все":"Переглянути все","Фильтры":"Фільтри","Все":"Усі",
  "Бесплатно":"Безкоштовно","Сравнение":"Порівняння","Избранное":"Обране","Профиль":"Профіль","Язык":"Мова",
  "Русский":"Русский","English":"English","Выберите язык приложения":"Виберіть мову застосунку","简体中文":"简体中文",
  "Тема":"Тема","Светлая":"Світла","Тёмная":"Темна","Системная":"Системна","Поддержка":"Підтримка",
  "Настройки":"Налаштування","О проекте":"Про проєкт","Информация":"Інформація","Кошелёк":"Гаманець",
  "Не подключён":"Не підключено","Подключён":"Підключено","Недоступен":"Недоступний","Пополнить кошелёк":"Поповнити гаманець",
  "Получить":"Отримати","Активы":"Активи","Последние операции":"Останні операції","Операций пока нет":"Операцій поки немає",
  "Отключить кошелёк":"Від’єднати гаманець","Подключите кошелёк":"Підключіть гаманець","Повторить":"Повторити",
  "Загрузка":"Завантаження","Загрузка профиля…":"Завантаження профілю…","Не удалось загрузить профиль":"Не вдалося завантажити профіль",
  "Откройте приложение через Telegram":"Відкрийте застосунок через Telegram","Откройте приложение в Telegram, чтобы сменить язык.":"Відкрийте застосунок у Telegram, щоб змінити мову.",
  "Новости":"Новини","Ваше сообщение":"Ваше повідомлення","Название VPN":"Назва VPN","Контакт для связи":"Контакт для зв’язку",
  "Выберите сервисы":"Виберіть сервіси","Стоимость":"Вартість","Платформы":"Платформи","Отправляем…":"Надсилаємо…",
  "Поддержать проект":"Підтримати проєкт","Спасибо за поддержку VPN Finder!":"Дякуємо за підтримку VPN Finder!",
  "Оплата отменена":"Оплату скасовано","Сумма в USDT":"Сума в USDT","Скопировать сумму":"Скопіювати суму",
  "Сумма скопирована.":"Суму скопійовано.","Каталог Finder":"Каталог Finder","В этой категории пока нет сервисов":"У цій категорії поки немає сервісів",
  "Сортировка:":"Сортування:","Сначала дешевле":"Спочатку дешевші","Топ":"Топ","Разделы профиля":"Розділи профілю",
  "Управление":"Керування","Сообщение":"Повідомлення","Новости. Есть новое обновление":"Новини: є нове оновлення",
  "Не удалось загрузить данные":"Не вдалося завантажити дані","Слишком много запросов. Попробуйте позже.":"Забагато запитів. Спробуйте пізніше.",
  "Сервис":"Сервіс","Черновик":"Чернетка","Отправлена":"Надіслано","На проверке":"На перевірці",
  "Нужны изменения":"Потрібні зміни","Одобрена":"Схвалено","Опубликована":"Опубліковано","Отклонена":"Відхилено",
  "На модерации":"На модерації","Активен":"Активний","Приостановлен":"Призупинено","Приглашение":"Запрошення",
  "Отозвано":"Відкликано","Ваши партнёрства":"Ваші партнерства","Описание не указано":"Опис не вказано",
  "Тарифы:":"Тарифи:","Комиссия:":"Комісія:","Скопировать ссылку":"Скопіювати посилання","Предложить изменения":"Запропонувати зміни",
  "Сервис ещё не добавлен.":"Сервіс ще не додано.","Добавить VPN-сервис":"Додати VPN-сервіс",
  "История изменений":"Історія змін","Изменений пока нет.":"Поки немає змін.","Исправить заявку":"Виправити заявку",
  "Заявка":"Заявка","Сайт:":"Сайт:","Контакт:":"Контакт:","Возможности:":"Можливості:","Партнёрство:":"Партнерство:",
  "Комментарий:":"Коментар:","Одобрить":"Схвалити","Запросить изменения":"Запросити зміни","Отклонить":"Відхилити",
  "Новых заявок нет.":"Нових заявок немає.","Изменения":"Зміни","Новых изменений нет.":"Нових змін немає.",
  "Пригласить владельца":"Запросити власника","Создать приглашение":"Створити запрошення","Скопировать код":"Скопіювати код",
  "Заявки и модерация":"Заявки та модерація","Партнёры":"Партнери","Логотип":"Логотип","Убрать логотип":"Прибрати логотип",
  "Минимальная цена":"Мінімальна ціна","Валюта":"Валюта","Количество устройств":"Кількість пристроїв",
  "Количество стран":"Кількість країн","Пробный период, дней":"Пробний період, днів","Лимит трафика":"Ліміт трафіку",
  "Поддерживается":"Підтримується","Не поддерживается":"Не підтримується","Условия возврата":"Умови повернення коштів",
  "Модель вознаграждения":"Модель винагороди","Способ подтверждения":"Спосіб підтвердження","Telegram для связи":"Telegram для зв’язку",
  "Отправить на модерацию":"Надіслати на модерацію","Название партнёра":"Назва партнера","Ошибка":"Помилка",
  "Готово":"Готово","Владельцам VPN":"Власникам VPN","Подключить сервис":"Підключити сервіс",
  "Кабинет партнёра":"Кабінет партнера","Изменить данные":"Змінити дані","Название":"Назва","Официальный сайт":"Офіційний сайт",
  "Описание":"Опис","Тарифы":"Тарифи","Проверка":"Перевірка","Владелец":"Власник",
  "Поддержка VPN Finder":"Підтримка VPN Finder","Поддержать VPN Finder":"Підтримати VPN Finder",
  "Открыть кабинет":"Відкрити кабінет","Возможности платформы":"Можливості платформи","Перейти к оплате":"Перейти до оплати",
  "Бизнес-мониторинг":"Моніторинг бізнесу","Система работает":"Система працює","Критическая проблема":"Критична проблема",
  "Есть предупреждения":"Є попередження","Состояние системы":"Стан системи","Автоматические проверки":"Автоматичні перевірки",
  "Последнее событие":"Остання подія","Пока нет данных":"Поки немає даних","Активные проблемы":"Активні проблеми",
  "История инцидентов":"Історія інцидентів","Критично":"Критично","Внимание":"Увага","Активно":"Активно","Устранено":"Усунено",
  "Удалить":"Видалити","Отзыв ожидает проверки":"Відгук очікує на перевірку","Удалить отзыв":"Видалити відгук",
  "К последним сообщениям":"До останніх повідомлень","Сегодня":"Сьогодні","7 дней":"7 днів","30 дней":"30 днів","Всё время":"За весь час",
  "Обзор":"Огляд","Аудитория":"Аудиторія","Воронка":"Воронка","VPN-сервисы":"VPN-сервіси","Финансы":"Фінанси",
  "География":"Географія","Техника":"Технічне","Новые за период":"Нові за період","Активные за период":"Активні за період",
  "Вернувшиеся":"Ті, хто повернувся","Просмотры":"Перегляди","Пользователи":"Користувачі","Финансовая аналитика":"Фінансова аналітика",
  "Сессии":"Сесії","События":"Події","Переходы":"Переходи","Источники":"Джерела","Статистика":"Статистика",
  "Источники трафика":"Джерела трафіку","Тип":"Тип","Статус":"Статус","Сумма":"Сума","Комиссия":"Комісія",
  "Отмена":"Скасувати","Закрыть":"Закрити","Открыть":"Відкрити","Не удалось выполнить запрос.":"Не вдалося виконати запит."
});

Object.assign(translations.ar, {"Пока нет оценок":"لا توجد تقييمات بعد","Пока нет отзывов. Будьте первым.":"لا توجد مراجعات بعد. كن أول من يكتب مراجعة.","Оценить сервис":"قيّم الخدمة","Отзывы":"المراجعات","Написать отзыв":"اكتب مراجعة","Изменить отзыв":"تعديل المراجعة","Ваш отзыв":"مراجعتك","Ваша оценка":"تقييمك","Отзыв":"مراجعة","Опубликовать":"نشر","Поиск":"بحث","Очистить поиск":"مسح البحث","Популярное":"الأكثر شيوعًا","Каналы":"القنوات","Боты":"الروبوتات","Раскрыть":"عرض المزيد","Свернуть":"عرض أقل","Посмотреть все":"عرض الكل","Фильтры":"الفلاتر","Все":"الكل","Бесплатно":"مجاني","Сравнение":"مقارنة","Избранное":"المفضلة","Профиль":"الملف الشخصي","Язык":"اللغة","Русский":"الروسية","English":"الإنجليزية","Выберите язык приложения":"اختر لغة التطبيق","Тема":"المظهر","Светлая":"فاتح","Тёмная":"داكن","Системная":"حسب النظام","Поддержка":"الدعم","Настройки":"الإعدادات","О проекте":"حول التطبيق","Информация":"معلومات","Кошелёк":"المحفظة","Не подключён":"غير متصل","Подключён":"متصل","Недоступен":"غير متاح","Пополнить кошелёк":"إضافة رصيد إلى المحفظة","Получить":"استلام","Активы":"الأصول","Последние операции":"أحدث العمليات","Операций пока нет":"لا توجد عمليات بعد","Отключить кошелёк":"قطع اتصال المحفظة","Подключите кошелёк":"اربط المحفظة","Повторить":"إعادة المحاولة","Загрузка":"جارٍ التحميل","Загрузка профиля…":"جارٍ تحميل الملف الشخصي…","Не удалось загрузить профиль":"تعذر تحميل الملف الشخصي","Откройте приложение через Telegram":"افتح التطبيق عبر تيليجرام","Откройте приложение в Telegram, чтобы сменить язык.":"افتح التطبيق في تيليجرام لتغيير اللغة.","Новости":"الأخبار","Ваше сообщение":"رسالتك","Название VPN":"اسم VPN","Контакт для связи":"جهة الاتصال","Выберите сервисы":"اختر الخدمات","Стоимость":"السعر","Платформы":"المنصات","Отправляем…":"جارٍ الإرسال…","Поддержать проект":"ادعم المشروع","Спасибо за поддержку VPN Finder!":"شكرًا لدعم VPN Finder!","Оплата отменена":"تم إلغاء الدفع","Сумма в USDT":"المبلغ بعملة USDT","Скопировать сумму":"نسخ المبلغ","Сумма скопирована.":"تم نسخ المبلغ.","Каталог Finder":"دليل Finder","В этой категории пока нет сервисов":"لا توجد خدمات في هذه الفئة حاليًا","Сортировка:":"ترتيب:","Сначала дешевле":"الأقل سعرًا أولًا","Топ":"الأفضل","Разделы профиля":"أقسام الملف الشخصي","Управление":"إدارة","Сообщение":"رسالة","Не удалось загрузить данные":"تعذر تحميل البيانات","Слишком много запросов. Попробуйте позже.":"طلبات كثيرة جدًا. حاول لاحقًا.","Сервис":"الخدمة","Черновик":"مسودة","Отправлена":"تم الإرسال","На проверке":"قيد المراجعة","Нужны изменения":"تعديلات مطلوبة","Одобрена":"تمت الموافقة","Опубликована":"تم النشر","Отклонена":"مرفوضة","На модерации":"قيد الإشراف","Активен":"نشط","Приостановлен":"موقوف مؤقتًا","Приглашение":"دعوة","Отозвано":"تم الإلغاء","Ваши партнёрства":"شراكاتك","Описание не указано":"لم تتم إضافة وصف","Тарифы:":"الخطط:","Комиссия:":"العمولة:","Скопировать ссылку":"نسخ الرابط","Предложить изменения":"اقتراح تعديلات","Сервис ещё не добавлен.":"لم تتم إضافة الخدمة بعد.","Добавить VPN-сервис":"إضافة خدمة VPN","История изменений":"سجل التغييرات","Изменений пока нет.":"لا توجد تغييرات بعد.","Исправить заявку":"تعديل الطلب","Заявка":"الطلب","Сайт:":"الموقع:","Контакт:":"جهة الاتصال:","Возможности:":"الميزات:","Партнёрство:":"الشراكة:","Комментарий:":"تعليق:","Одобрить":"موافقة","Запросить изменения":"طلب تعديلات","Отклонить":"رفض","Новых заявок нет.":"لا توجد طلبات جديدة.","Изменения":"التغييرات","Новых изменений нет.":"لا توجد تغييرات جديدة.","Пригласить владельца":"دعوة المالك","Создать приглашение":"إنشاء دعوة","Скопировать код":"نسخ الرمز","Заявки и модерация":"الطلبات والإشراف","Партнёры":"الشركاء","Логотип":"الشعار","Убрать логотип":"إزالة الشعار","Минимальная цена":"الحد الأدنى للسعر","Валюта":"العملة","Количество устройств":"عدد الأجهزة","Количество стран":"عدد البلدان","Пробный период, дней":"فترة التجربة بالأيام","Лимит трафика":"حد البيانات","Поддерживается":"مدعوم","Не поддерживается":"غير مدعوم","Условия возврата":"شروط الاسترداد","Модель вознаграждения":"نموذج المكافآت","Способ подтверждения":"طريقة التحقق","Telegram для связи":"تيليجرام للتواصل","Отправить на модерацию":"إرسال للمراجعة","Название партнёра":"اسم الشريك","Ошибка":"خطأ","Готово":"تم","Владельцам VPN":"لمالكي VPN","Подключить сервис":"إضافة خدمة","Кабинет партнёра":"لوحة الشريك","Изменить данные":"تعديل البيانات","Название":"الاسم","Официальный сайт":"الموقع الرسمي","Описание":"الوصف","Тарифы":"الخطط","Проверка":"التحقق","Владелец":"المالك","Поддержка VPN Finder":"دعم VPN Finder","Поддержать VPN Finder":"ادعم VPN Finder","Открыть кабинет":"فتح اللوحة","Возможности платформы":"ميزات المنصة","Перейти к оплате":"المتابعة إلى الدفع","Бизнес-мониторинг":"مراقبة الأعمال","Система работает":"النظام يعمل","Критическая проблема":"مشكلة حرجة","Есть предупреждения":"توجد تحذيرات","Состояние системы":"حالة النظام","Автоматические проверки":"الفحوصات التلقائية","Последнее событие":"آخر حدث","Пока нет данных":"لا توجد بيانات بعد","Активные проблемы":"المشكلات النشطة","История инцидентов":"سجل الحوادث","Критично":"حرج","Внимание":"تنبيه","Активно":"نشط","Устранено":"تم الحل","Удалить":"حذف","Отзыв ожидает проверки":"المراجعة بانتظار التحقق","Удалить отзыв":"حذف المراجعة","К последним сообщениям":"الانتقال إلى أحدث الرسائل","Сегодня":"اليوم","7 дней":"7 أيام","30 дней":"30 يومًا","Всё время":"كل الوقت","Обзор":"نظرة عامة","Аудитория":"الجمهور","Воронка":"مسار التحويل","VPN-сервисы":"خدمات VPN","Финансы":"المالية","География":"الجغرافيا","Техника":"التقنية","Новые за период":"الجدد خلال الفترة","Активные за период":"النشطون خلال الفترة","Вернувшиеся":"العائدون","Просмотры":"المشاهدات","Пользователи":"المستخدمون","Финансовая аналитика":"التحليلات المالية","Сессии":"الجلسات","События":"الأحداث","Переходы":"النقرات","Источники":"المصادر","Статистика":"الإحصاءات","Источники трафика":"مصادر الزيارات","Тип":"النوع","Статус":"الحالة","Сумма":"المبلغ","Комиссия":"العمولة","Отмена":"إلغاء","Закрыть":"إغلاق","Открыть":"فتح","Не удалось выполнить запрос.":"تعذر تنفيذ الطلب."});
Object.assign(translations.fa, {"Пока нет оценок":"هنوز امتیازی ثبت نشده است","Пока нет отзывов. Будьте первым.":"هنوز نظری ثبت نشده است. اولین نفر باشید.","Оценить сервис":"امتیاز دادن به سرویس","Отзывы":"نظرات","Написать отзыв":"نوشتن نظر","Изменить отзыв":"ویرایش نظر","Ваш отзыв":"نظر شما","Ваша оценка":"امتیاز شما","Отзыв":"نظر","Опубликовать":"انتشار","Поиск":"جستجو","Очистить поиск":"پاک کردن جستجو","Популярное":"محبوب","Каналы":"کانال‌ها","Боты":"ربات‌ها","Раскрыть":"نمایش بیشتر","Свернуть":"بستن","Посмотреть все":"مشاهده همه","Фильтры":"فیلترها","Все":"همه","Бесплатно":"رایگان","Сравнение":"مقایسه","Избранное":"علاقه‌مندی‌ها","Профиль":"پروفایل","Язык":"زبان","Русский":"روسی","English":"انگلیسی","Выберите язык приложения":"زبان برنامه را انتخاب کنید","Тема":"پوسته","Светлая":"روشن","Тёмная":"تیره","Системная":"مطابق سیستم","Поддержка":"پشتیبانی","Настройки":"تنظیمات","О проекте":"درباره پروژه","Информация":"اطلاعات","Кошелёк":"کیف پول","Не подключён":"متصل نیست","Подключён":"متصل است","Недоступен":"در دسترس نیست","Пополнить кошелёк":"افزایش موجودی کیف پول","Получить":"دریافت","Активы":"دارایی‌ها","Последние операции":"تراکنش‌های اخیر","Операций пока нет":"هنوز تراکنشی وجود ندارد","Отключить кошелёк":"قطع اتصال کیف پول","Подключите кошелёк":"کیف پول را متصل کنید","Повторить":"تلاش دوباره","Загрузка":"در حال بارگذاری","Загрузка профиля…":"در حال بارگذاری پروفایل…","Не удалось загрузить профиль":"بارگذاری پروفایل ناموفق بود","Откройте приложение через Telegram":"برنامه را از طریق تلگرام باز کنید","Откройте приложение в Telegram, чтобы сменить язык.":"برای تغییر زبان، برنامه را در تلگرام باز کنید.","Новости":"اخبار","Ваше сообщение":"پیام شما","Название VPN":"نام VPN","Контакт для связи":"راه ارتباطی","Выберите сервисы":"سرویس‌ها را انتخاب کنید","Стоимость":"قیمت","Платформы":"پلتفرم‌ها","Отправляем…":"در حال ارسال…","Поддержать проект":"حمایت از پروژه","Спасибо за поддержку VPN Finder!":"از حمایت شما از VPN Finder سپاسگزاریم!","Оплата отменена":"پرداخت لغو شد","Сумма в USDT":"مبلغ به USDT","Скопировать сумму":"کپی مبلغ","Сумма скопирована.":"مبلغ کپی شد.","Каталог Finder":"فهرست Finder","В этой категории пока нет сервисов":"هنوز سرویسی در این دسته وجود ندارد","Сортировка:":"مرتب‌سازی:","Сначала дешевле":"ابتدا ارزان‌تر","Топ":"برترها","Разделы профиля":"بخش‌های پروفایل","Управление":"مدیریت","Сообщение":"پیام","Не удалось загрузить данные":"بارگذاری داده‌ها ناموفق بود","Слишком много запросов. Попробуйте позже.":"تعداد درخواست‌ها زیاد است. بعداً دوباره تلاش کنید.","Сервис":"سرویس","Черновик":"پیش‌نویس","Отправлена":"ارسال شد","На проверке":"در حال بررسی","Нужны изменения":"نیازمند اصلاح","Одобрена":"تأیید شد","Опубликована":"منتشر شد","Отклонена":"رد شد","На модерации":"در حال بازبینی","Активен":"فعال","Приостановлен":"متوقف شده","Приглашение":"دعوت","Отозвано":"لغو شد","Ваши партнёрства":"همکاری‌های شما","Описание не указано":"توضیحی ثبت نشده است","Тарифы:":"طرح‌ها:","Комиссия:":"کارمزد:","Скопировать ссылку":"کپی پیوند","Предложить изменения":"پیشنهاد تغییرات","Сервис ещё не добавлен.":"سرویس هنوز اضافه نشده است.","Добавить VPN-сервис":"افزودن سرویس VPN","История изменений":"تاریخچه تغییرات","Изменений пока нет.":"هنوز تغییری ثبت نشده است.","Исправить заявку":"اصلاح درخواست","Заявка":"درخواست","Сайт:":"وب‌سایت:","Контакт:":"تماس:","Возможности:":"امکانات:","Партнёрство:":"همکاری:","Комментарий:":"توضیح:","Одобрить":"تأیید","Запросить изменения":"درخواست اصلاح","Отклонить":"رد کردن","Новых заявок нет.":"درخواست جدیدی وجود ندارد.","Изменения":"تغییرات","Новых изменений нет.":"تغییر جدیدی وجود ندارد.","Пригласить владельца":"دعوت از مالک","Создать приглашение":"ایجاد دعوت","Скопировать код":"کپی کد","Заявки и модерация":"درخواست‌ها و بازبینی","Партнёры":"شرکا","Логотип":"لوگو","Убрать логотип":"حذف لوگو","Минимальная цена":"حداقل قیمت","Валюта":"ارز","Количество устройств":"تعداد دستگاه‌ها","Количество стран":"تعداد کشورها","Пробный период, дней":"دوره آزمایشی، روز","Лимит трафика":"محدودیت ترافیک","Поддерживается":"پشتیبانی می‌شود","Не поддерживается":"پشتیبانی نمی‌شود","Условия возврата":"شرایط بازپرداخت","Модель вознаграждения":"مدل پاداش","Способ подтверждения":"روش تأیید","Telegram для связи":"تلگرام برای ارتباط","Отправить на модерацию":"ارسال برای بازبینی","Название партнёра":"نام شریک","Ошибка":"خطا","Готово":"انجام شد","Владельцам VPN":"ویژه مالکان VPN","Подключить сервис":"افزودن سرویس","Кабинет партнёра":"پنل شریک","Изменить данные":"ویرایش اطلاعات","Название":"نام","Официальный сайт":"وب‌سایت رسمی","Описание":"توضیحات","Тарифы":"طرح‌ها","Проверка":"بررسی","Владелец":"مالک","Поддержка VPN Finder":"پشتیبانی VPN Finder","Поддержать VPN Finder":"حمایت از VPN Finder","Открыть кабинет":"باز کردن پنل","Возможности платформы":"امکانات پلتفرم","Перейти к оплате":"ادامه پرداخت","Бизнес-мониторинг":"پایش کسب‌وکار","Система работает":"سیستم فعال است","Критическая проблема":"مشکل بحرانی","Есть предупреждения":"هشدارهایی وجود دارد","Состояние системы":"وضعیت سیستم","Автоматические проверки":"بررسی‌های خودکار","Последнее событие":"آخرین رویداد","Пока нет данных":"هنوز داده‌ای وجود ندارد","Активные проблемы":"مشکلات فعال","История инцидентов":"تاریخچه رخدادها","Критично":"بحرانی","Внимание":"توجه","Активно":"فعال","Устранено":"رفع شد","Удалить":"حذف","Отзыв ожидает проверки":"نظر در انتظار بررسی","Удалить отзыв":"حذف نظر","К последним сообщениям":"رفتن به آخرین پیام‌ها","Сегодня":"امروز","7 дней":"۷ روز","30 дней":"۳۰ روز","Всё время":"تمام مدت","Обзор":"نمای کلی","Аудитория":"مخاطبان","Воронка":"قیف","VPN-сервисы":"سرویس‌های VPN","Финансы":"مالی","География":"جغرافیا","Техника":"فنی","Новые за период":"کاربران جدید در این بازه","Активные за период":"کاربران فعال در این بازه","Вернувшиеся":"کاربران بازگشته","Просмотры":"بازدیدها","Пользователи":"کاربران","Финансовая аналитика":"تحلیل مالی","Сессии":"نشست‌ها","События":"رویدادها","Переходы":"کلیک‌ها","Источники":"منابع","Статистика":"آمار","Источники трафика":"منابع ترافیک","Тип":"نوع","Статус":"وضعیت","Сумма":"مبلغ","Комиссия":"کارمزد","Отмена":"لغو","Закрыть":"بستن","Открыть":"باز کردن","Не удалось выполнить запрос.":"اجرای درخواست ناموفق بود."});
Object.assign(translations.es, {"Пока нет оценок":"Aún no hay valoraciones","Пока нет отзывов. Будьте первым.":"Todavía no hay reseñas. Sé el primero.","Оценить сервис":"Valorar servicio","Отзывы":"Reseñas","Написать отзыв":"Escribir reseña","Изменить отзыв":"Editar reseña","Ваш отзыв":"Tu reseña","Ваша оценка":"Tu valoración","Отзыв":"Reseña","Опубликовать":"Publicar","Поиск":"Buscar","Очистить поиск":"Borrar búsqueda","Популярное":"Popular","Каналы":"Canales","Боты":"Bots","Раскрыть":"Mostrar más","Свернуть":"Mostrar menos","Посмотреть все":"Ver todo","Фильтры":"Filtros","Все":"Todos","Бесплатно":"Gratis","Сравнение":"Comparar","Избранное":"Favoritos","Профиль":"Perfil","Язык":"Idioma","Русский":"Ruso","English":"Inglés","Выберите язык приложения":"Elige el idioma de la aplicación","Тема":"Tema","Светлая":"Claro","Тёмная":"Oscuro","Системная":"Sistema","Поддержка":"Soporte","Настройки":"Ajustes","О проекте":"Acerca del proyecto","Информация":"Información","Кошелёк":"Cartera","Не подключён":"Desconectada","Подключён":"Conectada","Недоступен":"No disponible","Пополнить кошелёк":"Añadir fondos","Получить":"Recibir","Активы":"Activos","Последние операции":"Operaciones recientes","Операций пока нет":"Aún no hay operaciones","Отключить кошелёк":"Desconectar cartera","Подключите кошелёк":"Conecta tu cartera","Повторить":"Reintentar","Загрузка":"Cargando","Загрузка профиля…":"Cargando perfil…","Не удалось загрузить профиль":"No se pudo cargar el perfil","Откройте приложение через Telegram":"Abre la aplicación desde Telegram","Откройте приложение в Telegram, чтобы сменить язык.":"Abre la aplicación en Telegram para cambiar el idioma.","Новости":"Noticias","Ваше сообщение":"Tu mensaje","Название VPN":"Nombre de VPN","Контакт для связи":"Contacto","Выберите сервисы":"Selecciona servicios","Стоимость":"Precio","Платформы":"Plataformas","Отправляем…":"Enviando…","Поддержать проект":"Apoyar el proyecto","Спасибо за поддержку VPN Finder!":"¡Gracias por apoyar VPN Finder!","Оплата отменена":"Pago cancelado","Сумма в USDT":"Importe en USDT","Скопировать сумму":"Copiar importe","Сумма скопирована.":"Importe copiado.","Каталог Finder":"Catálogo Finder","В этой категории пока нет сервисов":"Todavía no hay servicios en esta categoría","Сортировка:":"Ordenar:","Сначала дешевле":"Precio más bajo primero","Топ":"Destacados","Разделы профиля":"Secciones del perfil","Управление":"Gestionar","Сообщение":"Mensaje","Не удалось загрузить данные":"No se pudieron cargar los datos","Слишком много запросов. Попробуйте позже.":"Demasiadas solicitudes. Inténtalo más tarde.","Сервис":"Servicio","Черновик":"Borrador","Отправлена":"Enviada","На проверке":"En revisión","Нужны изменения":"Requiere cambios","Одобрена":"Aprobada","Опубликована":"Publicada","Отклонена":"Rechazada","На модерации":"En moderación","Активен":"Activo","Приостановлен":"Suspendido","Приглашение":"Invitación","Отозвано":"Revocada","Ваши партнёрства":"Tus colaboraciones","Описание не указано":"Sin descripción","Тарифы:":"Planes:","Комиссия:":"Comisión:","Скопировать ссылку":"Copiar enlace","Предложить изменения":"Sugerir cambios","Сервис ещё не добавлен.":"El servicio aún no se ha añadido.","Добавить VPN-сервис":"Añadir servicio VPN","История изменений":"Historial de cambios","Изменений пока нет.":"Aún no hay cambios.","Исправить заявку":"Corregir solicitud","Заявка":"Solicitud","Сайт:":"Sitio web:","Контакт:":"Contacto:","Возможности:":"Funciones:","Партнёрство:":"Colaboración:","Комментарий:":"Comentario:","Одобрить":"Aprobar","Запросить изменения":"Solicitar cambios","Отклонить":"Rechazar","Новых заявок нет.":"No hay solicitudes nuevas.","Изменения":"Cambios","Новых изменений нет.":"No hay cambios nuevos.","Пригласить владельца":"Invitar al propietario","Создать приглашение":"Crear invitación","Скопировать код":"Copiar código","Заявки и модерация":"Solicitudes y moderación","Партнёры":"Socios","Логотип":"Logotipo","Убрать логотип":"Quitar logotipo","Минимальная цена":"Precio mínimo","Валюта":"Moneda","Количество устройств":"Número de dispositivos","Количество стран":"Número de países","Пробный период, дней":"Prueba gratuita, días","Лимит трафика":"Límite de datos","Поддерживается":"Compatible","Не поддерживается":"No compatible","Условия возврата":"Política de reembolso","Модель вознаграждения":"Modelo de recompensa","Способ подтверждения":"Método de verificación","Telegram для связи":"Telegram de contacto","Отправить на модерацию":"Enviar a moderación","Название партнёра":"Nombre del socio","Ошибка":"Error","Готово":"Listo","Владельцам VPN":"Para propietarios de VPN","Подключить сервис":"Añadir servicio","Кабинет партнёра":"Panel del socio","Изменить данные":"Editar datos","Название":"Nombre","Официальный сайт":"Sitio web oficial","Описание":"Descripción","Тарифы":"Planes","Проверка":"Verificación","Владелец":"Propietario","Поддержка VPN Finder":"Soporte de VPN Finder","Поддержать VPN Finder":"Apoyar VPN Finder","Открыть кабинет":"Abrir panel","Возможности платформы":"Funciones de la plataforma","Перейти к оплате":"Ir al pago","Бизнес-мониторинг":"Supervisión del negocio","Система работает":"Sistema operativo","Критическая проблема":"Problema crítico","Есть предупреждения":"Hay advertencias","Состояние системы":"Estado del sistema","Автоматические проверки":"Comprobaciones automáticas","Последнее событие":"Último evento","Пока нет данных":"Aún no hay datos","Активные проблемы":"Problemas activos","История инцидентов":"Historial de incidentes","Критично":"Crítico","Внимание":"Atención","Активно":"Activo","Устранено":"Resuelto","Удалить":"Eliminar","Отзыв ожидает проверки":"Reseña pendiente de revisión","Удалить отзыв":"Eliminar reseña","К последним сообщениям":"Ir a los mensajes recientes","Сегодня":"Hoy","7 дней":"7 días","30 дней":"30 días","Всё время":"Todo el tiempo","Обзор":"Resumen","Аудитория":"Audiencia","Воронка":"Embudo","VPN-сервисы":"Servicios VPN","Финансы":"Finanzas","География":"Geografía","Техника":"Técnico","Новые за период":"Nuevos en el período","Активные за период":"Activos en el período","Вернувшиеся":"Usuarios recurrentes","Просмотры":"Visualizaciones","Пользователи":"Usuarios","Финансовая аналитика":"Análisis financiero","Сессии":"Sesiones","События":"Eventos","Переходы":"Clics","Источники":"Fuentes","Статистика":"Estadísticas","Источники трафика":"Fuentes de tráfico","Тип":"Tipo","Статус":"Estado","Сумма":"Importe","Комиссия":"Comisión","Отмена":"Cancelar","Закрыть":"Cerrar","Открыть":"Abrir","Не удалось выполнить запрос.":"No se pudo completar la solicitud."});
Object.assign(translations.de, {"Пока нет оценок":"Noch keine Bewertungen","Пока нет отзывов. Будьте первым.":"Noch keine Rezensionen. Sei der Erste.","Оценить сервис":"Dienst bewerten","Отзывы":"Rezensionen","Написать отзыв":"Rezension schreiben","Изменить отзыв":"Rezension bearbeiten","Ваш отзыв":"Deine Rezension","Ваша оценка":"Deine Bewertung","Отзыв":"Rezension","Опубликовать":"Veröffentlichen","Поиск":"Suchen","Очистить поиск":"Suche löschen","Популярное":"Beliebt","Каналы":"Kanäle","Боты":"Bots","Раскрыть":"Mehr anzeigen","Свернуть":"Weniger anzeigen","Посмотреть все":"Alle ansehen","Фильтры":"Filter","Все":"Alle","Бесплатно":"Kostenlos","Сравнение":"Vergleich","Избранное":"Favoriten","Профиль":"Profil","Язык":"Sprache","Русский":"Russisch","English":"Englisch","Выберите язык приложения":"App-Sprache auswählen","Тема":"Design","Светлая":"Hell","Тёмная":"Dunkel","Системная":"System","Поддержка":"Support","Настройки":"Einstellungen","О проекте":"Über das Projekt","Информация":"Informationen","Кошелёк":"Wallet","Не подключён":"Nicht verbunden","Подключён":"Verbunden","Недоступен":"Nicht verfügbar","Пополнить кошелёк":"Wallet aufladen","Получить":"Empfangen","Активы":"Vermögenswerte","Последние операции":"Letzte Transaktionen","Операций пока нет":"Noch keine Transaktionen","Отключить кошелёк":"Wallet trennen","Подключите кошелёк":"Wallet verbinden","Повторить":"Erneut versuchen","Загрузка":"Wird geladen","Загрузка профиля…":"Profil wird geladen…","Не удалось загрузить профиль":"Profil konnte nicht geladen werden","Откройте приложение через Telegram":"Öffne die App über Telegram","Откройте приложение в Telegram, чтобы сменить язык.":"Öffne die App in Telegram, um die Sprache zu ändern.","Новости":"Neuigkeiten","Ваше сообщение":"Deine Nachricht","Название VPN":"VPN-Name","Контакт для связи":"Kontakt","Выберите сервисы":"Dienste auswählen","Стоимость":"Preis","Платформы":"Plattformen","Отправляем…":"Wird gesendet…","Поддержать проект":"Projekt unterstützen","Спасибо за поддержку VPN Finder!":"Vielen Dank für deine Unterstützung von VPN Finder!","Оплата отменена":"Zahlung abgebrochen","Сумма в USDT":"Betrag in USDT","Скопировать сумму":"Betrag kopieren","Сумма скопирована.":"Betrag kopiert.","Каталог Finder":"Finder-Katalog","В этой категории пока нет сервисов":"In dieser Kategorie gibt es noch keine Dienste","Сортировка:":"Sortierung:","Сначала дешевле":"Preis aufsteigend","Топ":"Top","Разделы профиля":"Profilbereiche","Управление":"Verwalten","Сообщение":"Nachricht","Не удалось загрузить данные":"Daten konnten nicht geladen werden","Слишком много запросов. Попробуйте позже.":"Zu viele Anfragen. Bitte später erneut versuchen.","Сервис":"Dienst","Черновик":"Entwurf","Отправлена":"Gesendet","На проверке":"In Prüfung","Нужны изменения":"Änderungen erforderlich","Одобрена":"Genehmigt","Опубликована":"Veröffentlicht","Отклонена":"Abgelehnt","На модерации":"In Moderation","Активен":"Aktiv","Приостановлен":"Ausgesetzt","Приглашение":"Einladung","Отозвано":"Widerrufen","Ваши партнёрства":"Deine Partnerschaften","Описание не указано":"Keine Beschreibung angegeben","Тарифы:":"Tarife:","Комиссия:":"Provision:","Скопировать ссылку":"Link kopieren","Предложить изменения":"Änderungen vorschlagen","Сервис ещё не добавлен.":"Der Dienst wurde noch nicht hinzugefügt.","Добавить VPN-сервис":"VPN-Dienst hinzufügen","История изменений":"Änderungsverlauf","Изменений пока нет.":"Noch keine Änderungen.","Исправить заявку":"Antrag korrigieren","Заявка":"Antrag","Сайт:":"Website:","Контакт:":"Kontakt:","Возможности:":"Funktionen:","Партнёрство:":"Partnerschaft:","Комментарий:":"Kommentar:","Одобрить":"Genehmigen","Запросить изменения":"Änderungen anfordern","Отклонить":"Ablehnen","Новых заявок нет.":"Keine neuen Anträge.","Изменения":"Änderungen","Новых изменений нет.":"Keine neuen Änderungen.","Пригласить владельца":"Eigentümer einladen","Создать приглашение":"Einladung erstellen","Скопировать код":"Code kopieren","Заявки и модерация":"Anträge und Moderation","Партнёры":"Partner","Логотип":"Logo","Убрать логотип":"Logo entfernen","Минимальная цена":"Mindestpreis","Валюта":"Währung","Количество устройств":"Anzahl der Geräte","Количество стран":"Anzahl der Länder","Пробный период, дней":"Testzeitraum in Tagen","Лимит трафика":"Datenlimit","Поддерживается":"Unterstützt","Не поддерживается":"Nicht unterstützt","Условия возврата":"Rückerstattungsbedingungen","Модель вознаграждения":"Vergütungsmodell","Способ подтверждения":"Bestätigungsmethode","Telegram для связи":"Telegram-Kontakt","Отправить на модерацию":"Zur Moderation senden","Название партнёра":"Partnername","Ошибка":"Fehler","Готово":"Fertig","Владельцам VPN":"Für VPN-Anbieter","Подключить сервис":"Dienst hinzufügen","Кабинет партнёра":"Partner-Dashboard","Изменить данные":"Daten bearbeiten","Название":"Name","Официальный сайт":"Offizielle Website","Описание":"Beschreibung","Тарифы":"Tarife","Проверка":"Prüfung","Владелец":"Eigentümer","Поддержка VPN Finder":"VPN Finder Support","Поддержать VPN Finder":"VPN Finder unterstützen","Открыть кабинет":"Dashboard öffnen","Возможности платформы":"Plattformfunktionen","Перейти к оплате":"Zur Zahlung","Бизнес-мониторинг":"Geschäftsmonitoring","Система работает":"System läuft","Критическая проблема":"Kritisches Problem","Есть предупреждения":"Warnungen vorhanden","Состояние системы":"Systemstatus","Автоматические проверки":"Automatische Prüfungen","Последнее событие":"Letztes Ereignis","Пока нет данных":"Noch keine Daten","Активные проблемы":"Aktive Probleme","История инцидентов":"Vorfallsverlauf","Критично":"Kritisch","Внимание":"Achtung","Активно":"Aktiv","Устранено":"Behoben","Удалить":"Löschen","Отзыв ожидает проверки":"Rezension wartet auf Prüfung","Удалить отзыв":"Rezension löschen","К последним сообщениям":"Zu den neuesten Nachrichten","Сегодня":"Heute","7 дней":"7 Tage","30 дней":"30 Tage","Всё время":"Gesamter Zeitraum","Обзор":"Übersicht","Аудитория":"Zielgruppe","Воронка":"Trichter","VPN-сервисы":"VPN-Dienste","Финансы":"Finanzen","География":"Geografie","Техника":"Technik","Новые за период":"Neu im Zeitraum","Активные за период":"Aktiv im Zeitraum","Вернувшиеся":"Wiederkehrende","Просмотры":"Aufrufe","Пользователи":"Nutzer","Финансовая аналитика":"Finanzanalyse","Сессии":"Sitzungen","События":"Ereignisse","Переходы":"Klicks","Источники":"Quellen","Статистика":"Statistik","Источники трафика":"Traffic-Quellen","Тип":"Typ","Статус":"Status","Сумма":"Betrag","Комиссия":"Provision","Отмена":"Abbrechen","Закрыть":"Schließen","Открыть":"Öffnen","Не удалось выполнить запрос.":"Anfrage konnte nicht ausgeführt werden."});
Object.assign(translations.ja, {"Пока нет оценок":"評価はまだありません","Пока нет отзывов. Будьте первым.":"レビューはまだありません。最初のレビューを投稿しましょう。","Оценить сервис":"サービスを評価","Отзывы":"レビュー","Написать отзыв":"レビューを書く","Изменить отзыв":"レビューを編集","Ваш отзыв":"あなたのレビュー","Ваша оценка":"あなたの評価","Отзыв":"レビュー","Опубликовать":"公開","Поиск":"検索","Очистить поиск":"検索をクリア","Популярное":"人気","Каналы":"チャンネル","Боты":"ボット","Раскрыть":"もっと見る","Свернуть":"閉じる","Посмотреть все":"すべて見る","Фильтры":"フィルター","Все":"すべて","Бесплатно":"無料","Сравнение":"比較","Избранное":"お気に入り","Профиль":"プロフィール","Язык":"言語","Русский":"ロシア語","English":"英語","Выберите язык приложения":"アプリの言語を選択","Тема":"テーマ","Светлая":"ライト","Тёмная":"ダーク","Системная":"システム設定","Поддержка":"サポート","Настройки":"設定","О проекте":"このアプリについて","Информация":"情報","Кошелёк":"ウォレット","Не подключён":"未接続","Подключён":"接続済み","Недоступен":"利用不可","Пополнить кошелёк":"ウォレットにチャージ","Получить":"受け取る","Активы":"資産","Последние операции":"最近の取引","Операций пока нет":"取引はまだありません","Отключить кошелёк":"ウォレットを切断","Подключите кошелёк":"ウォレットを接続","Повторить":"再試行","Загрузка":"読み込み中","Загрузка профиля…":"プロフィールを読み込み中…","Не удалось загрузить профиль":"プロフィールを読み込めませんでした","Откройте приложение через Telegram":"Telegramからアプリを開いてください","Откройте приложение в Telegram, чтобы сменить язык.":"言語を変更するにはTelegramでアプリを開いてください。","Новости":"お知らせ","Ваше сообщение":"メッセージ","Название VPN":"VPN名","Контакт для связи":"連絡先","Выберите сервисы":"サービスを選択","Стоимость":"料金","Платформы":"プラットフォーム","Отправляем…":"送信中…","Поддержать проект":"プロジェクトを応援","Спасибо за поддержку VPN Finder!":"VPN Finderを応援していただきありがとうございます！","Оплата отменена":"支払いがキャンセルされました","Сумма в USDT":"USDT金額","Скопировать сумму":"金額をコピー","Сумма скопирована.":"金額をコピーしました。","Каталог Finder":"Finderカタログ","В этой категории пока нет сервисов":"このカテゴリにはまだサービスがありません","Сортировка:":"並べ替え:","Сначала дешевле":"価格の安い順","Топ":"トップ","Разделы профиля":"プロフィール項目","Управление":"管理","Сообщение":"メッセージ","Не удалось загрузить данные":"データを読み込めませんでした","Слишком много запросов. Попробуйте позже.":"リクエストが多すぎます。しばらくしてからお試しください。","Сервис":"サービス","Черновик":"下書き","Отправлена":"送信済み","На проверке":"確認中","Нужны изменения":"修正が必要","Одобрена":"承認済み","Опубликована":"公開済み","Отклонена":"却下","На модерации":"審査中","Активен":"有効","Приостановлен":"一時停止","Приглашение":"招待","Отозвано":"取り消し済み","Ваши партнёрства":"パートナーシップ","Описание не указано":"説明はありません","Тарифы:":"プラン:","Комиссия:":"手数料:","Скопировать ссылку":"リンクをコピー","Предложить изменения":"変更を提案","Сервис ещё не добавлен.":"サービスはまだ追加されていません。","Добавить VPN-сервис":"VPNサービスを追加","История изменений":"変更履歴","Изменений пока нет.":"変更はまだありません。","Исправить заявку":"申請を修正","Заявка":"申請","Сайт:":"ウェブサイト:","Контакт:":"連絡先:","Возможности:":"機能:","Партнёрство:":"パートナーシップ:","Комментарий:":"コメント:","Одобрить":"承認","Запросить изменения":"修正を依頼","Отклонить":"却下","Новых заявок нет.":"新しい申請はありません。","Изменения":"変更","Новых изменений нет.":"新しい変更はありません。","Пригласить владельца":"オーナーを招待","Создать приглашение":"招待を作成","Скопировать код":"コードをコピー","Заявки и модерация":"申請と審査","Партнёры":"パートナー","Логотип":"ロゴ","Убрать логотип":"ロゴを削除","Минимальная цена":"最低価格","Валюта":"通貨","Количество устройств":"デバイス数","Количество стран":"対応国数","Пробный период, дней":"無料試用期間（日）","Лимит трафика":"データ上限","Поддерживается":"対応","Не поддерживается":"非対応","Условия возврата":"返金条件","Модель вознаграждения":"報酬モデル","Способ подтверждения":"確認方法","Telegram для связи":"連絡用Telegram","Отправить на модерацию":"審査に送信","Название партнёра":"パートナー名","Ошибка":"エラー","Готово":"完了","Владельцам VPN":"VPNサービス提供者向け","Подключить сервис":"サービスを追加","Кабинет партнёра":"パートナーダッシュボード","Изменить данные":"情報を編集","Название":"名前","Официальный сайт":"公式サイト","Описание":"説明","Тарифы":"プラン","Проверка":"確認","Владелец":"オーナー","Поддержка VPN Finder":"VPN Finderサポート","Поддержать VPN Finder":"VPN Finderを応援","Открыть кабинет":"ダッシュボードを開く","Возможности платформы":"プラットフォームの機能","Перейти к оплате":"支払いへ進む","Бизнес-мониторинг":"サービス監視","Система работает":"システムは正常です","Критическая проблема":"重大な問題","Есть предупреждения":"警告があります","Состояние системы":"システム状態","Автоматические проверки":"自動チェック","Последнее событие":"最新イベント","Пока нет данных":"データはまだありません","Активные проблемы":"進行中の問題","История инцидентов":"インシデント履歴","Критично":"重大","Внимание":"注意","Активно":"有効","Устранено":"解決済み","Удалить":"削除","Отзыв ожидает проверки":"レビューは確認待ちです","Удалить отзыв":"レビューを削除","К последним сообщениям":"最新メッセージへ","Сегодня":"今日","7 дней":"過去7日間","30 дней":"過去30日間","Всё время":"全期間","Обзор":"概要","Аудитория":"ユーザー層","Воронка":"ファネル","VPN-сервисы":"VPNサービス","Финансы":"財務","География":"地域","Техника":"技術","Новые за период":"期間中の新規ユーザー","Активные за период":"期間中のアクティブユーザー","Вернувшиеся":"再訪ユーザー","Просмотры":"閲覧数","Пользователи":"ユーザー","Финансовая аналитика":"財務分析","Сессии":"セッション","События":"イベント","Переходы":"クリック","Источники":"流入元","Статистика":"統計","Источники трафика":"トラフィックソース","Тип":"種類","Статус":"ステータス","Сумма":"金額","Комиссия":"手数料","Отмена":"キャンセル","Закрыть":"閉じる","Открыть":"開く","Не удалось выполнить запрос.":"リクエストを完了できませんでした。"});
const t = value => translations[appLanguage]?.[value] || (appLanguage !== "ru" ? translations.en?.[value] : null) || value;
const appLocale = () => ({zh:"zh-CN",hi:"hi-IN",id:"id-ID",pt:"pt-BR",vi:"vi-VN",uk:"uk-UA",ar:"ar",fa:"fa-IR",es:"es-ES",de:"de-DE",ja:"ja-JP",en:"en-US",ru:"ru-RU"}[appLanguage] || "ru-RU");
const appDateLocale = () => ({zh:"zh-CN",hi:"hi-IN",id:"id-ID",pt:"pt-BR",vi:"vi-VN",uk:"uk-UA",ar:"ar",fa:"fa-IR",es:"es-ES",de:"de-DE",ja:"ja-JP",en:"en-US",ru:"ru-RU"}[appLanguage] || "ru-RU");

Object.assign(translations.en, {
  "Для быстрого доступа добавьте":"Add Finder to your Home Screen",
  "на экран «Домой».":"for quick access.",
  "О VPN Finder":"About VPN Finder",
  "VPN Finder — независимый каталог сторонних VPN-сервисов. Он помогает пользователям знакомиться с сервисами и сравнивать опубликованные сведения о них.":"VPN Finder is an independent directory of third-party VPN services. It helps users discover services and compare the information published about them.",
  "VPN Finder не предоставляет VPN-доступ, не управляет инфраструктурой сторонних сервисов и не продаёт их подписки. Каждый сервис самостоятельно отвечает за свою работу, условия и поддержку пользователей.":"VPN Finder does not provide VPN access, operate third-party infrastructure, or sell their subscriptions. Each service is solely responsible for its operation, terms and user support.",
  "Размещение VPN-сервиса":"VPN service listing",
  "Владелец оплачивает размещение одного VPN-сервиса в каталоге на выбранный срок. До публикации сведения о сервисе проходят проверку. При необходимости мы можем запросить уточнения.":"The owner pays to list one VPN service in the directory for the selected period. Service details are reviewed before publication. We may request additional information if needed.",
  "30 дней":"30 days","6 месяцев":"6 months","1 год":"1 year",
  "Продление на следующий срок оплачивается по той же стоимости, что и выбранный тариф. Срок размещения начинается с даты публикации сервиса в каталоге, а не с даты оплаты.":"Renewal for the next period is charged at the same rate as the selected plan. The listing period starts on the date the service is published in the directory, not on the payment date.",
  "Порядок размещения":"Listing process",
  "Владелец отправляет информацию о VPN-сервисе и контакт для связи.":"The owner submits information about the VPN service and contact details.",
  "Мы проверяем сведения и при необходимости запрашиваем уточнения.":"We review the information and request clarification if necessary.",
  "До публикации согласовываются срок размещения и оплата.":"The listing period and payment are agreed before publication.",
  "После одобрения и подтверждения оплаты сервис публикуется в каталоге. С этого дня начинается срок размещения.":"Once approved and payment is confirmed, the service is published in the directory. The listing period starts on that date.",
  "Связаться с нами":"Contact us",
  "По вопросам размещения, оплаты и работы каталога можно обратиться в поддержку VPN Finder.":"For questions about listings, payments and the directory, contact VPN Finder support.",
  "Связаться с поддержкой":"Contact support",
  "Поддержи VPN Finder":"Support VPN Finder",
  "Помоги проекту развиваться и делать поиск VPN удобнее":"Help the project grow and make finding a VPN easier",
  "Переведи любую удобную сумму на адрес ниже Перед отправкой проверь сеть TON":"Send any amount to the address below. Make sure to select the TON network before sending.",
  "USDT в сети TRON":"USDT on the TRON network",
  "Выберите удобную сумму и оплатите USDT в сети TRON на защищённой странице PayHot":"Choose an amount and pay in USDT on the TRON network via the secure PayHot page.",
  "Поддержка":"Support",
  "Добавить VPN-сервис в каталог Finder":"Add a VPN service to the Finder directory",
  "Приложения":"Apps","Сайты":"Websites","Сортировка: приложения":"Sort apps","Сортировка: сайты":"Sort websites",
  "Кабинет":"Dashboard","Размещение в каталоге":"Directory listing","Аналитика переходов":"Click analytics",
  "Партнёрские выплаты":"Affiliate payouts","Уже есть приглашение?":"Already have an invitation?","Принять":"Accept",
  "Telegram-бот или канал":"Telegram bot or channel","Или загрузить изображение":"Or upload an image",
  "PNG, JPG или WebP · до 2 МБ":"PNG, JPG or WebP · up to 2 MB","Импорт отчёта":"Report import",
  "Заявки":"Applications","Сортировка каналов":"Sort channels","Сортировка ботов":"Sort bots",
  "Добавить другой кошелёк":"Add another wallet","Обновить баланс":"Refresh balance",
  "Стоимость размещения":"Listing price","Скопировать адрес кошелька":"Copy wallet address",
  "Открыть кабинет":"Open dashboard","Возможности платформы":"Platform features",
  "VPN Finder — продвижение VPN-сервиса":"VPN Finder — promote your VPN service",
  "Предпросмотр логотипа":"Logo preview"
});


Object.assign(translations.en, {
  "Поддержка VPN Finder":"VPN Finder support",
  "Перейти к оплате":"Proceed to payment","Смена языка":"Language change",
  "Эффективность VPN-сервисов":"VPN service performance",
  "История проверок отсутствует":"No check history available",
  "Время последней проверки не определено":"The time of the last check is unknown",
  "Последняя проверка завершилась ошибкой":"The last check failed",
  "Результат устарел ·":"Result is outdated ·","Проверено ·":"Checked ·",
  "Бизнес-мониторинг":"Business monitoring","Система работает":"System operational",
  "За последние 5 минут подозрительные события не зарегистрированы.":"No suspicious events were detected in the last 5 minutes.",
  "Неверная Telegram-авторизация":"Invalid Telegram authentication",
  "Попытка доступа к функциям владельца":"Attempt to access owner-only features",
  "Попытка доступа к чужому сообщению":"Attempt to access another user's message",
  "Профиль Telegram не зарегистрирован":"Telegram profile is not registered",
  "Превышен лимит аналитики":"Analytics rate limit exceeded",
  "Превышен лимит переходов":"Click rate limit exceeded",
  "Неверный секрет Telegram webhook":"Invalid Telegram webhook secret",
  "Внутренняя ошибка сервиса":"Internal service error",
  "Превышена обычная частота запросов":"Request rate exceeded",
  "Запрос отклонён: Telegram-подпись не прошла проверку. Доступ не предоставлен.":"Request rejected: Telegram signature verification failed. Access was not granted.",
  "Запрос отклонён: проверка прав владельца не пройдена.":"Request rejected: owner permission check failed.",
  "Запрос отклонён: доступ к чужому сообщению запрещён.":"Request rejected: access to another user's message is forbidden.",
  "Операция не продолжена: профиль не зарегистрирован. Это может быть штатным при первом входе.":"Operation not continued: profile is not registered. This may be expected on first sign-in.",
  "Сработал лимит аналитики: запрос ограничен.":"Analytics rate limit triggered: request was restricted.",
  "Сработал лимит переходов: запрос ограничен.":"Click rate limit triggered: request was restricted.",
  "Webhook-запрос отклонён: секрет не совпал. При повторениях проверьте конфигурацию webhook.":"Webhook request rejected: secret mismatch. If this repeats, check the webhook configuration.",
  "Техническая ошибка. Она сама по себе не доказывает атаку или перехват данных; требуется диагностика.":"A technical error. On its own, it does not prove an attack or data interception; investigation is required.",
  "Наблюдатель зафиксировал превышение частоты запросов. В режиме наблюдения запросы не блокировались.":"The monitor detected an excessive request rate. Requests were not blocked in monitoring mode.",
  "Действие защиты не определено: требуется проверка события.":"The protective action is unknown; the event needs review.",
  "Записанных событий пока нет.":"No events have been recorded yet.",
  "мс":"ms","из":"of","проверок в норме":"checks are healthy",
  "Нет подтверждённых проверок":"No verified checks",
  "Критических:":"Critical:","· предупреждений:":"· warnings:",
  "p95 загрузки:":"Load p95:","· ошибок за час:":"· errors in the last hour:",
  "Пока нет пользовательских измерений":"No user measurements yet",
  "Автоматическая проверка восстановления не настроена":"Automatic recovery checks are not configured",
  "Сообщения. Новых сообщений:":"Messages. New messages:",
  "Вы:":"You:","Повторений:":"Occurrences:",
  "Откройте приложение в Telegram, чтобы сменить тему.":"Open the app in Telegram to change the theme.",
  "Не удалось создать счёт Stars Проверьте соединение и попробуйте ещё раз":"Could not create a Stars invoice. Check your connection and try again.",
  "Нет доступа.":"Access denied.","Откройте приложение в Telegram.":"Open the app in Telegram.",
  "Не удалось загрузить отзывы.":"Could not load reviews.",
  "Удалить":"Delete","Редактировать отзыв":"Edit review",
  "Отзыв ожидает проверки":"Review pending moderation",
  "Удалить отзыв":"Delete review",
  "Отзыв не прошёл модерацию. Вы можете отправить новую версию.":"Your review was not approved. You can submit a new version.",
  "Отзыв отправлен на модерацию. Он появится после проверки.":"Your review has been submitted for moderation. It will appear after approval.",
  "От":"From","VPN-сервис":"VPN service","О сервисе":"About this service",
  "Не удалось выполнить действие. Попробуйте ещё раз.":"Could not complete the action. Please try again.",
  "Удалить этот отзыв?":"Delete this review?","Отклонить этот отзыв?":"Reject this review?",
  "Не удалось удалить отзыв. Попробуйте ещё раз.":"Could not delete the review. Please try again.",
  "Удалить ваш отзыв?":"Delete your review?","Сообщение удалено":"Message deleted",
  "К последним сообщениям":"Latest messages","Сохранить изменения":"Save changes",
  "Сообщения. Новых сообщений:":"Messages. New messages:",
  "Связаться. Новых сообщений:":"Contact. New messages:",
  "Размер логотипа не должен превышать 2 МБ.":"Logo size must not exceed 2 MB.",
  "Загружаем логотип…":"Uploading logo…","Заявка отправлена.":"Application submitted.",
  "Текущий логотип":"Current logo","Выберите PNG, JPG или WebP до 2 МБ.":"Choose a PNG, JPG or WebP file up to 2 MB.",
  "· Подтверждение:":"· Confirmation:","· не проверен":"· unverified",
  "TON Connect UI SDK не загружен":"TON Connect UI SDK is not loaded"
});

/* ENGLISH_COVERAGE_PATCH_20261229 */
Object.assign(translations.en, {
  "Предложения Finder": "Featured on Finder",
  "Рекламное размещение в Finder. Нажмите, чтобы развернуть": "Promotional placement on Finder. Tap to expand",
  "Слайды баннеров": "Banner slides",
  "Первый баннер": "First banner",
  "Второй баннер": "Second banner",
  "Третий баннер": "Third banner",
  "Четвёртый баннер": "Fourth banner",
  "Пятый баннер": "Fifth banner",
  "Включить автопрокрутку": "Start automatic playback",
  "Категории каталога": "Directory categories",
  "Воспроизвести музыку": "Play music",
  "Музыка из профиля Telegram": "Music from your Telegram profile",
  "Предыдущий трек": "Previous track",
  "Воспроизвести": "Play",
  "Следующий трек": "Next track",
  "Очередь": "Queue",
  "Позиция воспроизведения": "Playback position",
  "Перемотка недоступна": "Seeking is unavailable",
  "Моя сущность": "My Entity",
  "Живая сущность и светящийся круг": "Living entity with a glowing ring",
  "Язык интерфейса": "Interface language",
  "Срок размещения": "Listing period",
  "Преимущества размещения": "Listing benefits",
  "Преимущества": "Benefits",
  "Присутствие в каталоге": "Presence in the directory",
  "Новая аудитория": "New audience",
  "Дополнительное продвижение": "Additional promotion",
  "Статистика переходов": "Click statistics",
  "Партнёрская программа": "Partner program",
  "Разные форматы": "Multiple formats",
  "Поиск по каталогу": "Directory search",
  "О Finder": "About Finder",
  "Финансы Finder": "Finder finances",
  "Внешние кошельки": "External wallets",
  "Добавить кошелёк": "Add wallet",
  "Обновить кошельки": "Refresh wallets",
  "Место, где ваш сервис найдёт свою аудиторию.": "Where your service finds its audience.",
  "ВАРИАНТЫ РАЗМЕЩЕНИЯ": "LISTING PLANS",
  "На 1 год": "1 year",
  "12 месяцев • 1 799 ₽": "12 months • ₽1,799",
  "149,92 ₽/месяц": "₽149.92/month",
  "На 6 месяцев": "6 months",
  "6 месяцев • 999 ₽": "6 months • ₽999",
  "166,50 ₽/месяц": "₽166.50/month",
  "Ежемесячно": "Monthly",
  "30 дней • 199 ₽": "30 days • ₽199",
  "199 ₽/месяц": "₽199/month",
  "ПРЕИМУЩЕСТВА РАЗМЕЩЕНИЯ": "LISTING BENEFITS",
  "Покажите свой проект аудитории цифровых сервисов Finder.": "Showcase your project to Finder’s digital services audience.",
  "Находите пользователей, которые уже ищут подобные решения.": "Reach users who are already looking for solutions like yours.",
  "Привлекайте внимание к сервису форматами продвижения.": "Draw attention to your service with promotional placements.",
  "Оценивайте интерес пользователей и результаты размещения.": "Measure user interest and listing performance.",
  "Расширяйте привлечение клиентов через партнёров Finder.": "Reach more customers through Finder partners.",
  "Боты, каналы, приложения и сайты в одном каталоге.": "Bots, channels, apps and websites in one directory.",
  "Пользователи могут найти сервис по его названию.": "Users can find your service by its name.",
  "Ваш сервис получает отдельную карточку с описанием, логотипом и ссылками.": "Your service gets its own listing with a description, logo and links.",
  "Название, описание, логотип и важные сведения собраны в одной карточке сервиса.": "Your service name, description, logo and key details are brought together in one listing.",
  "Пользователи находят ваш проект среди предложений по нужной теме.": "Users can discover your project in the relevant category.",
  "Карточка остаётся доступной пользователям весь выбранный период размещения.": "Your listing remains available throughout the selected listing period.",
  "Расскажите о проекте людям, которые ещё не знакомы с вашим продуктом.": "Introduce your project to people who have not discovered it yet.",
  "Пользователи находят подходящие решения по названию и тематике.": "Users can find relevant solutions by name or category.",
  "Ваш проект заметен тем, кто просматривает подходящую категорию.": "Your project is visible to users browsing the relevant category.",
  "Размещение помогает рассказать о сервисе новой аудитории за пределами ваших каналов.": "A listing helps you reach audiences beyond your existing channels.",
  "Дополнительные варианты размещения помогут выделить ваш сервис.": "Additional placement options help your service stand out.",
  "Дополнительные варианты размещения помогут выделить карточку среди других.": "Promotional placements help your listing stand out.",
  "Карточка показывается рядом с предложениями по близкой тематике.": "Your listing can appear alongside services in related categories.",
  "Пользователи увидят ваше предложение в подходящих разделах каталога.": "Users can discover your service in relevant sections of the directory.",
  "Следите за интересом пользователей и результатами размещения.": "Track user interest and the results of your listing.",
  "Смотрите, сколько раз пользователи открывали страницу вашего сервиса.": "See how many times users opened your service page.",
  "Основные показатели размещения собраны в личном кабинете владельца.": "Key listing metrics are available in the owner dashboard.",
  "Сравнивайте активность в разные периоды размещения и продвижения.": "Compare activity across different listing and promotion periods.",
  "Привлекайте новых клиентов с помощью партнёрских рекомендаций.": "Attract new customers through partner referrals.",
  "Партнёры рассказывают о вашем сервисе людям, которые им доверяют.": "Partners introduce your service to audiences who trust their recommendations.",
  "Переходы и результаты рекомендаций учитываются при подключённой интеграции.": "Clicks and referral results are tracked when the relevant integration is enabled.",
  "Размер вознаграждения и способ учёта обсуждаются при подключении.": "Commission rates and tracking arrangements are agreed when you join.",
  "Добавляйте сайты и приложения, которыми удобно пользоваться на разных устройствах.": "List websites and apps that work across different devices.",
  "Размещайте Telegram-ботов и каналы вместе с другими цифровыми продуктами.": "List Telegram bots and channels alongside other digital products.",
  "Пользователи могут выбирать сайты, приложения, боты и каналы в одном месте.": "Users can discover websites, apps, bots and channels in one place.",
  "Finder — каталог цифровых сервисов. Здесь можно находить приложения, сайты, каналы и боты, знакомиться с их возможностями и выбирать подходящие решения.": "Finder is a directory of digital services. Discover apps, websites, channels and bots, explore what they offer, and find the right solutions for you.",
  "Finder предоставляет площадку для знакомства с сервисами, но не управляет их работой. За содержание, качество услуг, собственные условия и поддержку пользователей отвечают владельцы соответствующих сервисов.": "Finder provides a platform for discovering services but does not operate them. Each service owner is responsible for its content, service quality, terms and user support.",
  "Политика конфиденциальности": "Privacy Policy",
  "Для работы Finder могут обрабатываться данные Telegram-профиля, сведения из отправленных заявок и обращений, а также информация о взаимодействии с приложением и технические данные.": "To operate Finder, we may process Telegram profile data, information submitted through applications and support requests, app interaction data, and technical information.",
  "Эти сведения используются для работы каталога, обработки заявок, ответов на обращения, обеспечения безопасности и улучшения сервиса.": "This information is used to operate the directory, process applications, respond to enquiries, maintain security and improve the service.",
  "Для отдельных операций могут привлекаться технические и платёжные партнёры. Платёжные данные обрабатываются соответствующими платёжными посредниками.": "Technical and payment partners may be involved in specific operations. Payment data is processed by the relevant payment providers.",
  "По вопросам доступа к персональным данным, их исправления или удаления можно обратиться в поддержку Finder.": "To request access to, correction or deletion of your personal data, contact Finder Support.",
  "Оператор персональных данных: Qad Netherlands B.V., KvK 30152748, Kingsfordweg 151, 1043 GR Amsterdam, Netherlands.": "Data controller: Qad Netherlands B.V., KvK 30152748, Kingsfordweg 151, 1043 GR Amsterdam, Netherlands.",
  "Публичная оферта": "Public Offer",
  "Настоящие условия регулируют размещение цифровых сервисов в каталоге Finder. Исполнитель по договору: Qad Netherlands B.V., зарегистрированная в Нидерландах под номером KvK 30152748.": "These terms govern the listing of digital services in the Finder directory. The contracting party is Qad Netherlands B.V., registered in the Netherlands under KvK number 30152748.",
  "Отправляя заявку и оплачивая выбранный срок размещения, владелец сервиса принимает условия оферты. Finder принимает заявку, проводит модерацию и публикует одобренный сервис.": "By submitting an application and paying for the selected listing period, the service owner accepts the terms of this offer. Finder receives the application, reviews it and publishes approved services.",
  "Оплата производится через доступных платёжных посредников. Перечень способов оплаты может изменяться и дополняться. Стоимость и срок размещения показываются до оплаты.": "Payments are processed through the available payment providers. Payment methods may change or be added. The price and listing period are shown before payment.",
  "Юридический адрес исполнителя: Kingsfordweg 151, 1043 GR Amsterdam, Netherlands.": "Registered business address: Kingsfordweg 151, 1043 GR Amsterdam, Netherlands.",
  "Условия размещения": "Listing Terms",
  "Владелец сервиса предоставляет достоверные сведения, описание, ссылку и необходимые материалы, а также подтверждает право на их использование.": "The service owner must provide accurate details, a description, a link and all required materials, and confirm that they have the right to use them.",
  "Перед публикацией заявка проходит модерацию. Finder может запросить уточнения или отказать в размещении, если сведения неполные, недостоверные либо материалы не соответствуют требованиям каталога.": "Applications are reviewed before publication. Finder may request clarification or refuse a listing if the information is incomplete or inaccurate, or if the materials do not meet the directory requirements.",
  "Владелец отвечает за законность своего сервиса, предоставленную информацию, соблюдение прав третьих лиц и поддержку пользователей своего продукта.": "The owner is responsible for the legality of their service, the information provided, respect for third-party rights and support for their product’s users.",
  "Срок размещения начинается с даты публикации сервиса в каталоге. Продление оформляется отдельно.": "The listing period begins on the date the service is published in the directory. Renewals are arranged separately.",
  "Оплата и возвраты": "Payments and Refunds",
  "Оплата производится выбранным способом через платёжных посредников. Доступные варианты и итоговая стоимость отображаются при оформлении заявки.": "Payment is made using the selected method through a payment provider. Available options and the total price are displayed during checkout.",
  "Если заявка не одобрена, вопрос возврата оплаты рассматривается индивидуально.": "If an application is not approved, any refund request will be considered individually.",
  "Поддержка и обращения": "Support and Enquiries",
  "В поддержку Finder можно направить вопросы о работе каталога, предложения по развитию, обращения по размещению и оплате, а также запросы по персональным данным.": "You can contact Finder Support with questions about the directory, suggestions, listing or payment enquiries, and personal data requests.",
  "Команда Finder рассматривает обращения и при необходимости связывается с пользователем для уточнения деталей.": "The Finder team reviews enquiries and may contact you if further information is needed.",
  "Аудит безопасности": "Security audit",
  "Статус не подтверждён": "Status not verified",
  "В норме": "Healthy",
  "Проблема": "Issue",
  "Не удалось получить данные журнала безопасности.": "Could not retrieve security log data.",
  "История событий недоступна.": "Event history is unavailable.",
  "Результат устарел · ": "Outdated result · ",
  "Проверено · ": "Checked · ",
  " мс": " ms",
  " из ": " of ",
  "Критических: ": "Critical: ",
  " · предупреждений: ": " · warnings: ",
  "p95 загрузки: ": "Load p95: ",
  " · ошибок за час: ": " · errors in the last hour: ",
  "Ожидает трафика": "Waiting for traffic",
  "Откройте Finder через Telegram.": "Open Finder through Telegram.",
  "Не удалось загрузить профиль.": "Could not load profile.",
  "Финансовый раздел временно недоступен.": "The finance section is temporarily unavailable.",
  "Пополнение баланса": "Top up balance",
  "Оплата сервиса": "Service payment",
  "Корректировка": "Adjustment",
  "Возврат средств": "Refund",
  "Операция Finder": "Finder transaction",
  "Не удалось загрузить баланс.": "Could not load balance.",
  "ИИ на связи": "AI is online",
  "Нет связи с Telegram": "No connection to Telegram",
  "ИИ выбирает движение…": "AI is choosing a movement…",
  "ИИ анализирует событие…": "AI is analysing the event…",
  "ИИ бережёт ресурс · локальный режим": "AI is conserving resources · local mode",
  "ИИ бережёт ресурс": "AI is conserving resources",
  "ИИ изменил форму": "AI changed its form",
  "ИИ не ответил": "AI did not respond",
  "Срок истёк": "Expired",
  "Оплата не завершена. Продолжите заявку, чтобы открыть счёт.": "Payment is incomplete. Continue your application to open the invoice.",
  "Продолжить заявку": "Continue application",
  " устройств": " devices",
  "Активных заявок пока нет.": "There are no active applications yet.",
  "История заявок пока пуста.": "Your application history is empty.",
  "Разделы кабинета": "Dashboard sections",
  "Сервисы": "Services",
  "Аналитика": "Analytics",
  "Откройте Finder через Telegram, чтобы оплатить размещение.": "Open Finder through Telegram to pay for your listing.",
  "Открываем оплату…": "Opening payment…",
  "Оплата прошла. Обновляем срок…": "Payment successful. Updating the listing period…",
  "Оплата отменена.": "Payment canceled.",
  "Не удалось открыть оплату.": "Could not open payment.",
  " мес.": " months",
  " дней": " days",
  "Комментарий владельцу": "Note to the owner",
  "Сохраняем карточку…": "Saving listing…",
  "Карточка сохранена.": "Listing saved.",
  "Сохраняем заявку…": "Saving application…",
  "Сначала выберите тариф размещения.": "Select a listing plan first.",
  "Оплата прошла. Заявка отправлена на модерацию.": "Payment successful. Your application has been submitted for review.",
  "Оплата отменена. Заявка сохранена.": "Payment canceled. Your application has been saved.",
  "Не удалось открыть оплату. Повторите попытку.": "Could not open payment. Please try again.",
  "Заявка отправлена повторно.": "Application resubmitted.",
  "Опубликовать сервис в каталоге?": "Publish this service in the directory?",
  "Укажите причину отклонения.": "Enter a reason for rejection.",
  "Не удалось открыть кабинет. Перезапустите Finder.": "Could not open the dashboard. Restart Finder.",
  "Отправить на модерацию": "Submit for review",
  "Владелец": "Owner",
  "Партнёрам": "For partners",
  "Обсудить": "Discuss",
  "Тут может быть": "Your ad could be here",
  "ваша реклама": "your advertisement",
  "Кабинет": "Account",
  "Открыть кабинет": "Open account",
  "Боты": "Bots",
  "Добавить сервис": "Add service",
  "Добавить свой сервис": "Add your service",
  "Владельцам VPN": "For service owners",
  "Добавьте VPN сервис": "Add your service",
  "Расскажите о своём VPN — мы рассмотрим заявку для каталога Finder.": "Tell us about your service. We’ll review your application for the Finder directory.",
  "Добавьте свой сервис в каталог VPN Finder.": "Add your service to the Finder directory.",
  "Добавьте сервис в каталог Finder и станьте заметнее для новых пользователей.": "List your service on Finder and get discovered by more users.",
  "Мы работаем над сервисом и пополняем каталог новыми VPN. Открыты к сотрудничеству с владельцами сервисов. Чтобы предложить свой VPN, отправьте заявку через форму «Владельцам VPN». После рассмотрения мы добавим сервис в каталог.": "We’re improving Finder and expanding its directory of digital services. We welcome applications from service owners. Submit your service through the “For service owners” form. Once reviewed and approved, it will be added to the directory.",
  "Добавить VPN-сервис": "Add service",
  "Добавить VPN-сервис в каталог Finder": "Add a service to the Finder directory",
  "Добавить VPN сервис в каталог finder": "Add a service to the Finder directory",
  "Добавить VPN-сервис в каталог": "Add a service to the directory",
  "Добавить VPN в каталог": "Add a service to the directory",
  "VPN Finder — продвижение VPN-сервиса": "Finder — promote your digital service",
  "Размещение VPN-сервиса": "Service listing",
  "Владелец оплачивает размещение одного VPN-сервиса в каталоге на выбранный срок. До публикации сведения о сервисе проходят проверку. При необходимости мы можем запросить уточнения.": "The owner pays to list one service in the directory for the selected period. Service details are reviewed before publication. We may request additional information if needed.",
  "Владелец отправляет информацию о VPN-сервисе и контакт для связи.": "The owner submits information about the service and contact details.",
  "Эффективность VPN-сервисов": "Service performance",
  "VPN-сервис": "Service",
  "VPN-сервисы": "Services",
  "Кабинет пока недоступен.": "The account is not available yet.",
  "Сначала добавьте VPN-сервис, чтобы открыть кабинет.": "Add a service first to access your account.",
  "Опубликовать VPN в каталоге?": "Publish this service in the directory?",
  "Укажите партнёрскую ссылку для каталога.": "Enter the partner link for the directory.",
  "Сайт": "Website",
  "Нет": "No",
  "Способы оплаты": "Payment methods",
  "Тарифы и цены": "Plans and pricing",
  "Оценка": "Rating",
  "Оценок": "Ratings",
  "Анимированный алмаз TON Connect": "Animated TON Connect diamond",
});

Object.assign(translations.en, {
  "ИИ": "AI",
  "Проверяю связь с ИИ…": "Checking connection to AI…",
  "ЯЗЫК ИНТЕРФЕЙСА": "INTERFACE LANGUAGE",
  "Отдельная карточка": "A dedicated listing",
  "Тематические категории": "Relevant categories",
  "Постоянное присутствие": "Ongoing visibility",
  "Поиск по интересам": "Interest-based discovery",
  "Открытие через категории": "Discovery through categories",
  "Дополнительный источник": "An additional channel",
  "Выделение среди предложений": "Stand out from the crowd",
  "Тематические подборки": "Curated collections",
  "Больше точек контакта": "More ways to be discovered",
  "Динамика переходов": "Click trends",
  "Показатели в кабинете": "Dashboard insights",
  "Оценка результата": "Performance overview",
  "Дополнительные каналы": "Additional channels",
  "Учёт привлечения": "Referral tracking",
  "Условия сотрудничества": "Partnership terms",
  "Сайты и приложения": "Websites and apps",
  "Боты и каналы": "Bots and channels",
  "Единый каталог": "One unified directory",
  "Нужный продукт можно быстро найти по названию или теме.": "Find the right product quickly by name or category.",
  "По названию": "By name",
  "Достаточно ввести название, чтобы быстро найти нужную карточку.": "Just enter a name to find the listing you need.",
  "Через каталог": "Through the directory",
  "Карточка появляется в списке предложений выбранной категории.": "Your listing appears among the suggestions in its selected category.",
  "Быстрое обнаружение": "Easy discovery",
  "Поиск помогает быстро найти решение по названию или теме.": "Search makes it easy to find solutions by name or category.",
  "Подключить за 1 799 ₽ на 1 год": "List your service for ₽1,799 per year",
  "О FINDER": "ABOUT FINDER",
  "Finder представляет собой каталог цифровых сервисов, который помогает пользователям находить подходящие продукты, а владельцам знакомить новую аудиторию со своими проектами.": "Finder is a digital services directory that helps users discover useful products and gives service owners a way to introduce their projects to new audiences.",
  "Размещение оплачивается за выбранный период. Перед публикацией каждый сервис проходит проверку.": "Listings are paid for the selected period. Every service is reviewed before publication.",
  "Подключая сервис, вы соглашаетесь с": "By listing a service, you agree to the",
  "условиями размещения": "Listing Terms",
  "Добавить сервис в каталог Finder": "Add a service to the Finder directory",
  "Новый сервис": "New service",
  "Категория": "Category",
  "Формат": "Format",
  "Бот": "Bot",
  "Канал": "Channel",
});

window.finderTranslate = t;
window.finderGetLanguage = () => appLanguage;

updateSupportSoundToggle();
const originalTextNodes = new WeakMap();
const originalAttributes = new WeakMap();
function translateTextNode(node) {
  if (!originalTextNodes.has(node)) originalTextNodes.set(node, node.nodeValue);
  const original = originalTextNodes.get(node);
  const trimmed = original.trim();
  if (!trimmed) return;
  const translated = t(trimmed);
  const next = translated !== trimmed ? original.replace(trimmed, translated) : original;
  if (node.nodeValue !== next) node.nodeValue = next;
}
function translateElementAttributes(root) {
  const selector = "[placeholder],[aria-label],[title],[alt]";
  const elements = [];
  if (root.nodeType === Node.ELEMENT_NODE && root.matches?.(selector)) elements.push(root);
  if (root.querySelectorAll) elements.push(...root.querySelectorAll(selector));
  for (const el of elements) {
    ["placeholder","aria-label","title","alt"].forEach(attr => {
      const value = el.getAttribute(attr);
      if (!value) return;
      let originals = originalAttributes.get(el);
      if (!originals) { originals = {}; originalAttributes.set(el, originals); }
      if (!(attr in originals) || (value !== originals[attr] && value !== t(originals[attr]))) originals[attr] = value;
      const translated = t(originals[attr]);
      if (el.getAttribute(attr) !== translated) el.setAttribute(attr, translated);
    });
  }
}
function translateSubtree(root) {
  if (root.nodeType === Node.TEXT_NODE) translateTextNode(root);
  else if (root.nodeType === Node.ELEMENT_NODE || root.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
    translateElementAttributes(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) translateTextNode(node);
  }
}
function translateStaticContent() {
  document.documentElement.lang = ({zh:"zh-CN",pt:"pt-BR",fa:"fa-IR",es:"es-ES",de:"de-DE",ja:"ja-JP",ar:"ar",en:"en",ru:"ru",hi:"hi",id:"id",vi:"vi",uk:"uk"}[appLanguage] || appLanguage);
  document.documentElement.dir = ["ar","fa"].includes(appLanguage) ? "rtl" : "ltr";
  translateSubtree(document.body);
  updateLanguageLabel();
  updateThemeLabel();
  window.dispatchEvent(new CustomEvent("finder:language-change", { detail: { language: appLanguage } }));
}
const languageMutationObserver = new MutationObserver(records => {
  for (const record of records) {
    if (record.type === "childList") record.addedNodes.forEach(translateSubtree);
    else if (record.type === "attributes") translateElementAttributes(record.target);
    else if (record.type === "characterData") translateTextNode(record.target);
  }
});
languageMutationObserver.observe(document.body, {
  childList: true, subtree: true, attributes: true, characterData: true,
  attributeFilter: ["placeholder","aria-label","title","alt"]
});
function updateLanguageLabel() {
  const value = byId("profile-language-value");
  if (value) value.textContent = ({en:"English",zh:"简体中文",hi:"हिन्दी",id:"Bahasa Indonesia",pt:"Português (Brasil)",vi:"Tiếng Việt",uk:"Українська",ar:"العربية",fa:"فارسی",es:"Español",de:"Deutsch",ja:"日本語",ru:"Русский"}[appLanguage] || "Русский");
}
function updateThemeLabel() {
  const value = byId("profile-theme-value");
  if (!value) return;
  const labels = { light: "Светлая", dark: "Тёмная", system: "Системная" };
  value.textContent = t(labels[themePreference] || "Системная");
}
function chooseTheme() {
  if (typeof tg?.showPopup !== "function") {
    try { tg?.showAlert?.(t("Откройте приложение в Telegram, чтобы сменить тему.")); } catch (_) {}
    return;
  }
  const options = [
    ["light", "Светлая"],
    ["dark", "Тёмная"],
    ["system", "Системная"]
  ];
  tg.showPopup({
    title: t("Тема"),
    message: t("Выберите тему приложения"),
    buttons: [
      ...options.map(([id, label]) => ({
        id,
        type: "default",
        text: (themePreference === id ? "✓ " : "") + t(label)
      }))
    ]
  }, buttonId => {
    if (!["light", "dark", "system"].includes(buttonId) || themePreference === buttonId) return;
    themePreference = buttonId;
    try { localStorage.setItem(THEME_KEY, themePreference); } catch (_) {}
    applyTelegramColors();
    updateThemeLabel();
    try { tg?.HapticFeedback?.selectionChanged(); } catch (_) {}
  });
}
function applyAppLanguage(language) {
  if (!["ru","en","zh","hi","id","pt","vi","uk","ar","fa","es","de","ja"].includes(language) || appLanguage === language) return;
  appLanguage = language;
  try { localStorage.setItem(LANGUAGE_KEY, appLanguage); } catch (_) {}
  translateStaticContent();
  updateLanguageScreenLabels();
  renderLanguageOptions();
  updateThemeLabel();
  renderCatalog();
  renderFavorites();
  renderCompare();
  navHaptic();
}
const SUPPORTED_APP_LANGUAGES = [
  { code: "ar", title: "Arabic", native: "العربية", search: "arabic العربية" , flag: "sa"},
  { code: "de", title: "German", native: "Deutsch", search: "german deutsch" , flag: "de"},
  { code: "en", title: "English", native: "English", search: "english" , flag: "gb"},
  { code: "es", title: "Spanish", native: "Español", search: "spanish español castellano" , flag: "es"},
  { code: "fa", title: "Persian", native: "فارسی", search: "persian farsi فارسی" , flag: "ir"},
  { code: "ja", title: "Japanese", native: "日本語", search: "japanese 日本語" , flag: "jp"},
  { code: "hi", title: "Hindi", native: "हिन्दी", search: "hindi हिन्दी हिंदी" , flag: "in"},
  { code: "id", title: "Indonesian", native: "Bahasa Indonesia", search: "indonesian bahasa indonesia" , flag: "id"},
  { code: "pt", title: "Portuguese (Brazil)", native: "Português (Brasil)", search: "portuguese brazil português brasileiro" , flag: "br"},
  { code: "ru", title: "Russian", native: "Русский", search: "russian русский" , flag: "ru"},
  { code: "uk", title: "Ukrainian", native: "Українська", search: "ukrainian українська" , flag: "ua"},
  { code: "vi", title: "Vietnamese", native: "Tiếng Việt", search: "vietnamese tiếng việt" , flag: "vn"},
  { code: "zh", title: "Chinese (Simplified)", native: "简体中文", search: "chinese simplified 简体中文 中文" , flag: "cn"}
];
function animateLanguageSelection(option) {
  const check = option?.querySelector(".language-option-check");
  if (!check) return;
  let scaleX = 1;
  let scaleY = 1;
  let velocityX = 0.12;
  let velocityY = -0.045;
  const stiffness = 0.15;
  const damping = 0.75;
  const animate = () => {
    velocityX = (velocityX + (1 - scaleX) * stiffness) * damping;
    velocityY = (velocityY + (1 - scaleY) * stiffness) * damping;
    scaleX += velocityX;
    scaleY += velocityY;
    if (Math.abs(velocityX) < 0.00008 && Math.abs(velocityY) < 0.00008 &&
        Math.abs(scaleX - 1) < 0.0003 && Math.abs(scaleY - 1) < 0.0003) {
      scaleX = 1;
      scaleY = 1;
      check.style.setProperty("--language-check-scale-x", "1");
      check.style.setProperty("--language-check-scale-y", "1");
      return;
    }
    check.style.setProperty("--language-check-scale-x", scaleX.toFixed(4));
    check.style.setProperty("--language-check-scale-y", scaleY.toFixed(4));
    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);
}
function renderLanguageOptions() {
  const list = byId("language-options");
  const input = byId("language-search");
  if (!list) return;
  const query = String(input?.value || "").trim().toLocaleLowerCase();
  const matches = SUPPORTED_APP_LANGUAGES.filter(language =>
    [language.title, language.native, language.search, language.code]
      .join(" ").toLocaleLowerCase().includes(query)
  );
  list.innerHTML = matches.map(language => {
    const selected = language.code === appLanguage;
    return '<button class="language-option' + (selected ? ' is-selected' : '') +
      '" type="button" data-language-choice="' + language.code + '" role="option" aria-selected="' + selected + '">' +
      '<svg class="language-option-flag" viewBox="0 0 40 40" aria-hidden="true"><use href="#flag-' + language.code + '"></use></svg>' +
      '<span class="language-option-copy"><span class="language-option-title">' + esc(language.title) +
      '</span><span class="language-option-native">' + esc(language.native) +
      '</span></span><svg class="language-option-check' + (selected ? ' is-visible' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 7"></path></svg>' +
      '</button>';
  }).join("");
  const empty = byId("language-empty");
  if (empty) empty.hidden = matches.length > 0;
}
function updateLanguageScreenLabels() {
  const title = byId("language-screen-title");
  const section = byId("language-screen-section-title");
  const search = byId("language-search");
  const empty = byId("language-empty");
  const labels = {
    ru: { title: "Язык", section: "ЯЗЫК ИНТЕРФЕЙСА", search: "Поиск", empty: "Ничего не найдено" },
    en: { title: "Language", section: "INTERFACE LANGUAGE", search: "Search", empty: "No languages found" },
    zh: { title: "语言", section: "界面语言", search: "搜索", empty: "没有找到语言" },
    hi: { title: "भाषा", section: "इंटरफ़ेस भाषा", search: "खोजें", empty: "कोई भाषा नहीं मिली" },
    id: { title: "Bahasa", section: "BAHASA ANTARMUKA", search: "Cari", empty: "Bahasa tidak ditemukan" },
    pt: { title: "Idioma", section: "IDIOMA DA INTERFACE", search: "Buscar", empty: "Nenhum idioma encontrado" },
    vi: { title: "Ngôn ngữ", section: "NGÔN NGỮ GIAO DIỆN", search: "Tìm kiếm", empty: "Không tìm thấy ngôn ngữ" },
    uk: { title: "Мова", section: "МОВА ІНТЕРФЕЙСУ", search: "Пошук", empty: "Мови не знайдено" },
    ar: { title: "اللغة", section: "لغة الواجهة", search: "بحث", empty: "لم يتم العثور على لغات" },
    fa: { title: "زبان", section: "زبان رابط کاربری", search: "جستجو", empty: "زبانی پیدا نشد" },
    es: { title: "Idioma", section: "IDIOMA DE LA INTERFAZ", search: "Buscar", empty: "No se encontraron idiomas" },
    de: { title: "Sprache", section: "OBERFLÄCHENSPRACHE", search: "Suchen", empty: "Keine Sprachen gefunden" },
    ja: { title: "言語", section: "表示言語", search: "検索", empty: "言語が見つかりません" }
  };
  const copy = labels[appLanguage] || labels.ru;
  if (title) title.textContent = copy.title;
  if (section) section.textContent = copy.section;
  if (search) search.placeholder = copy.search;
  if (search) search.setAttribute("aria-label", copy.search);
  if (empty) empty.textContent = copy.empty;
}
function chooseLanguage() {
  const input = byId("language-search");
  if (input) input.value = "";
  updateLanguageScreenLabels();
  renderLanguageOptions();
  showScreen("language");
}

translateStaticContent();
updateThemeLabel();
byId("language-selector")?.addEventListener("click", chooseLanguage);
byId("language-search")?.addEventListener("input", renderLanguageOptions);
byId("language-options")?.addEventListener("click", event => {
  const option = event.target.closest("[data-language-choice]");
  if (!option) return;
  const language = option.dataset.languageChoice;
  if (!SUPPORTED_APP_LANGUAGES.some(item => item.code === language) || language === appLanguage) return;
  applyAppLanguage(language);
  animateLanguageSelection(byId("language-options")?.querySelector('[data-language-choice="' + language + '"]'));
});
byId("theme-selector")?.addEventListener("click", chooseTheme);

const HOME_SCREEN_PROMPT_KEY = "vpn-finder-home-screen-prompt-hidden";
function initHomeScreenPrompt() {
  const prompt = byId("home-screen-prompt");
  const hideButton = byId("hide-home-screen-prompt");
  const addButton = byId("add-home-screen");
  const status = byId("home-screen-status");
  if (!prompt || !hideButton || !addButton || !status) return;

  const showStatus = message => {
    status.textContent = message;
    status.hidden = !message;
  };
  const dismissPrompt = () => {
    prompt.hidden = true;
    try { localStorage.setItem(HOME_SCREEN_PROMPT_KEY, "1"); } catch (_) {}
  };
  const markAdded = () => {
    addButton.textContent = t("Добавлено на экран Домой");
    addButton.disabled = true;
    showStatus(t("Finder VPN теперь можно открывать с домашнего экрана."));
    // Dismiss only after Telegram confirms the shortcut was added.
    dismissPrompt();
  };

  try {
    prompt.hidden = localStorage.getItem(HOME_SCREEN_PROMPT_KEY) === "1";
  } catch (_) {
    prompt.hidden = false;
  }
  hideButton.addEventListener("click", dismissPrompt);

  if (tg?.onEvent) {
    tg.onEvent("homeScreenAdded", markAdded);
    tg.onEvent("homeScreenFailed", event => {
      showStatus(event?.error === "UNSUPPORTED"
        ? t("Добавление на экран Домой не поддерживается на этом устройстве или в этой версии Telegram.")
        : t("Не удалось добавить Finder VPN. Попробуйте ещё раз."));
    });
  }

  addButton.addEventListener("click", () => {
    if (typeof tg?.addToHomeScreen !== "function") {
      showStatus(t("Откройте Finder VPN в актуальной версии Telegram, чтобы добавить его на экран Домой."));
      return;
    }
    showStatus("");
    tg.addToHomeScreen();
  });

  if (typeof tg?.checkHomeScreenStatus === "function") {
    tg.checkHomeScreenStatus(result => {
      if (result === "added") markAdded();
      else if (result === "unsupported") {
        showStatus(t("Добавление на экран Домой не поддерживается на этом устройстве или в этой версии Telegram."));
        addButton.disabled = true;
      }
    });
  }
}
initHomeScreenPrompt();
const screens = [...document.querySelectorAll("[data-screen]")];
const nav = [...document.querySelectorAll(".nav-item")];
const state = {
  services: [],
  ratings: new Map(),
  reviews: new Map(),
  myReviews: new Map(),
  ratingPending: new Set(),
  filter: "all",
  catalogCategory: "all",
  query: "",
  catalogExpanded: false,
  catalogSort: "recommended",
  catalogCostFilter: "all",
  expandedServiceId: null,
  featuredIds: [],
  catalogPopularity: { featured_ids: [], featured_by_category: {}, featured_by_type: {}, featured_by_category_type: {} },
  favorites: new Set(readSet("vpn-finder-favorites")),
  compare: new Set(readSet("vpn-finder-compare"))
};
const CATALOG_SORT_KEY = "vpn-finder-catalog-sort";
const CATALOG_SORT_OPTIONS = new Set(["recommended", "rating", "price-asc", "price-desc", "newest"]);
try {
  const savedCatalogSort = localStorage.getItem(CATALOG_SORT_KEY);
  if (["recommended", "rating", "newest", "name"].includes(savedCatalogSort)) state.catalogSort = savedCatalogSort;
  else if (savedCatalogSort === "price-asc" || savedCatalogSort === "price-desc") state.catalogSort = "recommended";
} catch (_) {}

function readSet(key) {
  try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch (_) { return []; }
}
function saveSet(key, value) {
  try { localStorage.setItem(key, JSON.stringify([...value])); } catch (_) {}
}
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));
}
function money(value) {
  return new Intl.NumberFormat(appLocale()).format(value);
}
function servicePriceText(service) {
  const amount = service.min_price ?? service.min_price_rub;
  if (amount == null || !Number.isFinite(Number(amount))) return null;
  const currency = String(service.price_currency || "RUB").toUpperCase();
  try {
    return new Intl.NumberFormat(appLocale(), {
      style: "currency", currency, currencyDisplay: "symbol",
      minimumFractionDigits: 0, maximumFractionDigits: 2
    }).format(Number(amount));
  } catch (_) {
    return money(amount) + " " + currency;
  }
}
function displayServiceName(service) {
  const clean = String(service?.name || "")
    .replace(/vpn/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("ru-RU");
  return clean ? clean[0].toLocaleUpperCase("ru-RU") + clean.slice(1) : "";
}
function haptic() {
  try { tg?.HapticFeedback?.selectionChanged(); } catch (_) {}
}
function navHaptic() {
  try {
    const feedback = tg?.HapticFeedback;
    if (typeof feedback?.impactOccurred === "function") feedback.impactOccurred("light");
    else feedback?.selectionChanged?.();
  } catch (_) {}
}
function messageSentHaptic() {
  try {
    const feedback = tg?.HapticFeedback;
    if (typeof feedback?.impactOccurred === "function") feedback.impactOccurred("light");
    else feedback?.selectionChanged?.();
  } catch (_) {}
}
let moveIndicator = () => {};
let triggerProfileJelly = () => {};
const BACK_SCREENS = new Set(["entity", "language", "news", "terms", "contact", "cabinet", "owners", "owner-promo", "analytics", "monitoring", "review-moderation", "support", "support-inbox", "partner-apply", "partner-dashboard", "partner-admin", "service-detail", "wallet"]);
let activeServiceDetailId = null;
let serviceDetailReturnScrollTop = 0;
let ownersBackScreen = "catalog";
let ownerPromoBackScreen = "catalog";
let screenNavigationHistory = [];
let savedProfileMenuScrollTop = 0;
let isRestoringProfileMenuScroll = false;
let profileWindowScrollTracking = false;

// Update this version whenever a new news publication is added.
const NEWS_LATEST_ID = "2026-11-24-project-growth-v1";
function newsSeenStorageKey() {
  const telegramId = Number(tg?.initDataUnsafe?.user?.id || 0);
  return "vpn-finder-news-seen:" + (telegramId || "guest");
}
function updateNewsBadge() {
  const row = document.querySelector('.profile-menu-row[data-go="news"]');
  const badge = row?.querySelector(".news-unread-badge");
  if (!row || !badge) return;
  let isUnread = true;
  try { isUnread = localStorage.getItem(newsSeenStorageKey()) !== NEWS_LATEST_ID; } catch (_) {}
  badge.hidden = !isUnread;
  row.setAttribute("aria-label", isUnread ? t("Новости. Есть новое обновление") : t("Новости"));
}
function markNewsAsRead() {
  try { localStorage.setItem(newsSeenStorageKey(), NEWS_LATEST_ID); } catch (_) {}
  updateNewsBadge();
}
updateNewsBadge();

let supportLottieInstance = null;
let supportLottieLoading = null;

async function loadTelegramStarAnimation() {
  const assetPath = "./assets/animations/utya-kiss.tgs.txt?v=20261202-utya-kiss-v2";
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const url = attempt === 0 ? assetPath : assetPath + "&retry=" + Date.now();
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error("Utya kiss animation asset unavailable (" + response.status + ")");
      const base64 = (await response.text()).replace(/\s/g, "");
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      if (!("DecompressionStream" in window)) throw new Error("Gzip decompression is not supported");
      const compressed = new Blob([bytes]);
      const stream = compressed.stream().pipeThrough(new DecompressionStream("gzip"));
      return await new Response(stream).json();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("Utya kiss animation could not be loaded");
}
function initSupportStarAnimation() {
  const container = byId("support-star-animation");
  if (!container || supportLottieInstance || supportLottieLoading) return;
  supportLottieLoading = (async () => {
    try {
      await ensureOwnerPromoLottie();
      const animationData = await loadTelegramStarAnimation();
      if (!container.isConnected) return;
      supportLottieInstance = window.lottie.loadAnimation({
        container,
        renderer: "svg",
        loop: true,
        autoplay: false,
        animationData
      });
      supportLottieInstance.addEventListener("DOMLoaded", () => {
        supportLottieInstance?.setSpeed(1.0);
        if (byId("screen-support")?.classList.contains("active")) supportLottieInstance?.play();
      });
    } catch (error) {
      console.error("Utya kiss animation could not be loaded after retry.", error);
      if (container.isConnected) container.replaceChildren();
    } finally {
      supportLottieLoading = null;
    }
  })();
}
function setSupportStarAnimationActive(active) {
  if (active) {
    initSupportStarAnimation();
    supportLottieInstance?.play();
  } else {
    supportLottieInstance?.pause();
  }
}

// Prepare support Utya during app startup so the first visit has no loading delay.
initSupportStarAnimation();


let ownerPromoLottieInstance = null;
let ownerPromoLottieLoading = null;
async function ensureOwnerPromoLottie() {
  if (window.lottie?.loadAnimation) return window.lottie;
  const response = await fetch("./assets/vendor/lottie.min.js?v=20261202-owner-utia-rig-v6", { cache: "force-cache" });
  if (!response.ok) throw new Error("Lottie renderer unavailable (" + response.status + ")");
  const source = await response.text();
  // Evaluate the UMD bundle in the page's global scope so its browser export is attached to window.lottie.
  (0, eval)(source);
  if (!window.lottie?.loadAnimation) throw new Error("Lottie renderer did not expose its browser API");
  return window.lottie;
}

async function loadOwnerPromoTgsAnimation() {
  const response = await fetch("./assets/images/1.tgs?v=20261202-owner-utia-1", { cache: "no-store" });
  if (!response.ok) throw new Error("Owner promo TGS unavailable (" + response.status + ")");
  if (!("DecompressionStream" in window)) throw new Error("Gzip decompression is not supported");
  const compressed = await response.arrayBuffer();
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).json();
}
function initOwnerPromoAnimation() {
  const container = byId("owner-promo-duck-lottie");
  if (!container || ownerPromoLottieInstance || ownerPromoLottieLoading) return;
  ownerPromoLottieLoading = (async () => {
    try {
      const [, animationData] = await Promise.all([
        ensureOwnerPromoLottie(),
        loadOwnerPromoTgsAnimation()
      ]);
      if (!container.isConnected) return;
      ownerPromoLottieInstance = window.lottie.loadAnimation({
        container, renderer: "svg", loop: true, autoplay: false, animationData
      });
      ownerPromoLottieInstance.addEventListener("DOMLoaded", () => {
        byId("screen-owner-promo")?.classList.add("owner-promo-art-ready");
        if (byId("screen-owner-promo")?.classList.contains("active")) ownerPromoLottieInstance?.play();
      });
    } catch (error) {
      console.error("Owner promo Utya TGS animation could not be loaded.", error);
      if (container.isConnected) container.replaceChildren();
      byId("screen-owner-promo")?.classList.add("owner-promo-art-ready");
    } finally {
      ownerPromoLottieLoading = null;
    }
  })();
}
function setOwnerPromoAnimationActive(active) {
  if (active) {
    initOwnerPromoAnimation();
    ownerPromoLottieInstance?.play();
    // Warm the benefit carousel while the partner screen is visible.
    // The selected page and every next page then use already parsed animation data.
    void preloadOwnerBenefitAnimations();
  } else {
    ownerPromoLottieInstance?.pause();
  }
}

// Preload and render Utya as soon as the app boots, not when the promo is opened.
initOwnerPromoAnimation();


// Benefit carousel: one context-matched Telegram Desktop TGS animation per page.
const OWNER_BENEFIT_ANIMATIONS = {
  catalog: "utya-links.json",
  audience: "utya-discussion.json",
  promotion: "utya-megaphone.json",
  stats: "stats-transitions.json",
  partners: "partners-program.json",
  formats: "utya-stories.json",
  search: "catalog-search.json",
};
const ownerBenefitAnimationData = new Map();
const ownerBenefitAnimationLoads = new Map();
let ownerBenefitLottieInstance = null;
let ownerBenefitActiveAnimation = null;
async function loadOwnerBenefitAnimation(key) {
  if (ownerBenefitAnimationData.has(key)) return ownerBenefitAnimationData.get(key);
  if (ownerBenefitAnimationLoads.has(key)) return ownerBenefitAnimationLoads.get(key);
  const filename = OWNER_BENEFIT_ANIMATIONS[key];
  if (!filename) throw new Error("Unknown benefit animation: " + key);
  const loading = (async () => {
    const animationVersion = key === "partners" ? "20261224-partners-program-v1" : key === "search" ? "20261225-catalog-search-v1" : key === "formats" ? "20261229-formats-uploaded-animation-v2" : "20261224-stats-transitions-v1";
    const response = await fetch("./assets/animations/benefits/" + filename + "?v=" + animationVersion, { cache: "force-cache" });
    if (!response.ok) throw new Error("Benefit animation unavailable (" + key + ", " + response.status + ")");
    if (filename.endsWith(".json")) {
      const data = await response.json();
      ownerBenefitAnimationData.set(key, data);
      return data;
    }
    const encoded = (await response.text()).replace(/\s/g, "");
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    if (!("DecompressionStream" in window)) throw new Error("Gzip decompression is not supported");
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    const data = await new Response(stream).json();
    ownerBenefitAnimationData.set(key, data);
    return data;
  })();
  ownerBenefitAnimationLoads.set(key, loading);
  try { return await loading; }
  finally { ownerBenefitAnimationLoads.delete(key); }
}
function preloadOwnerBenefitAnimations() {
  return Promise.allSettled(
    Object.keys(OWNER_BENEFIT_ANIMATIONS).map(key => loadOwnerBenefitAnimation(key))
  );
}
async function setOwnerBenefitHeroAnimation(key) {
  const container = byId("owner-benefit-hero-lottie");
  if (!container || !OWNER_BENEFIT_ANIMATIONS[key]) return;
  ownerBenefitActiveAnimation = key;
  ownerBenefitLottieInstance?.pause();
  try {
    await ensureOwnerPromoLottie();
    const animationData = await loadOwnerBenefitAnimation(key);
    if (ownerBenefitActiveAnimation !== key || !container.isConnected) return;
    ownerBenefitLottieInstance?.destroy();
    container.replaceChildren();
    const instance = window.lottie.loadAnimation({
      container, renderer: "svg", loop: true, autoplay: false, animationData
    });
    ownerBenefitLottieInstance = instance;
    instance.addEventListener("DOMLoaded", () => {
      if (ownerBenefitActiveAnimation === key && ownerBenefitLottieInstance === instance) instance.play();
    });
  } catch (error) {
    console.error("Benefit animation could not be loaded:", key, error);
    if (ownerBenefitActiveAnimation === key) container.replaceChildren();
  }
}
function pauseOwnerBenefitHeroAnimation() {
  ownerBenefitActiveAnimation = null;
  ownerBenefitLottieInstance?.pause();
}
window.setOwnerBenefitHeroAnimation = setOwnerBenefitHeroAnimation;
window.pauseOwnerBenefitHeroAnimation = pauseOwnerBenefitHeroAnimation;


let partnersModulePromise = null;
function ensurePartnersModule() {
  if (partnersModulePromise) return partnersModulePromise;
  partnersModulePromise = new Promise(resolve => {
    const script = document.createElement("script");
    script.src = "./assets/js/partners.js?v=20261228-cabinet-prefetch-v1";
    script.onload = () => resolve(true);
    script.onerror = () => {
      partnersModulePromise = null;
      console.error("[VPN Finder] Partner module could not be loaded.");
      resolve(false);
    };
    document.head.appendChild(script);
  });
  return partnersModulePromise;
}

let entityModulePromise = null;
function ensureEntityModule() {
  if (entityModulePromise) return entityModulePromise;
  entityModulePromise = new Promise(resolve => {
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = "./assets/css/finder-entity.css?v=20261227-ai-orbit-v17";
    stylesheet.onload = () => {
      const script = document.createElement("script");
      script.src = "./assets/js/finder-entity.js?v=20261227-ai-orbit-v19";
      script.onload = () => resolve(true);
      script.onerror = () => {
        entityModulePromise = null;
        console.error("[VPN Finder] Entity experiment could not be loaded.");
        resolve(false);
      };
      document.head.appendChild(script);
    };
    stylesheet.onerror = () => {
      entityModulePromise = null;
      console.error("[VPN Finder] Entity styles could not be loaded.");
      resolve(false);
    };
    document.head.appendChild(stylesheet);
  });
  return entityModulePromise;
}

function showScreen(name, backScreen = null, isHistoryBack = false) {
  if (name === "entity") {
    if (!syncFinderEntityVisibility()) return;
    ensureEntityModule();
  }
  const navigationChanged = document.querySelector(".screen.active")?.dataset.screen !== name;
  if (navigationChanged) navHaptic();
  document.body.classList.toggle("entity-screen-active", name === "entity");
  if (["profile", "owners", "partner-apply", "partner-dashboard", "partner-admin"].includes(name)) {
    ensurePartnersModule();
  }
  screens.forEach(screen => screen.classList.remove("swipe-back-no-entry"));
  const previousScreenName = document.querySelector(".screen.active")?.dataset.screen;
  // The profile uses document scrolling in its final CSS rules; .profile-view itself is not the scroller.
  if (!profileWindowScrollTracking) {
    profileWindowScrollTracking = true;
    window.addEventListener("scroll", () => {
      if (isRestoringProfileMenuScroll || !byId("screen-profile")?.classList.contains("active")) return;
      savedProfileMenuScrollTop = window.scrollY || document.scrollingElement?.scrollTop || 0;
    }, { passive: true });
  }
  if (name === "owner-promo" && previousScreenName && previousScreenName !== "owner-promo" && previousScreenName !== "partner-apply") {
    ownerPromoBackScreen = backScreen || previousScreenName;
  }
  if (previousScreenName && ((previousScreenName === "profile") !== (name === "profile"))) {
    triggerProfileJelly(name === "profile" ? 1 : -1);
  }
  if (name === "service-detail" && previousScreenName !== "service-detail") {
    serviceDetailReturnScrollTop = window.scrollY;
    scrollWindowInstantly(0);
  }
  if (previousScreenName === "profile" && name !== "profile") {
    savedProfileMenuScrollTop = window.scrollY || document.scrollingElement?.scrollTop || savedProfileMenuScrollTop || 0;
  }
  const isPartnerApplicationReturn = previousScreenName === "partner-apply" && name === "owner-promo";
  if (isPartnerApplicationReturn && screenNavigationHistory[screenNavigationHistory.length - 1] === "owner-promo") {
    screenNavigationHistory.pop();
  }
  if (!isHistoryBack && !isPartnerApplicationReturn && previousScreenName && previousScreenName !== name) {
    if (BACK_SCREENS.has(name)) {
      const historyDestination = name === "owners" ? (backScreen || previousScreenName) : previousScreenName;
      if (screenNavigationHistory[screenNavigationHistory.length - 1] !== historyDestination) {
        screenNavigationHistory.push(historyDestination);
      }
    } else {
      screenNavigationHistory = [];
    }
  }
  if (tg?.initData && name !== "analytics") trackEvent("screen_view", { screen: name });
  if (name === "profile") loadContactUnreadBadge();
  if (name === "news") markNewsAsRead();
  document.documentElement.classList.toggle("profile-screen-active", name === "profile");
  document.body.classList.toggle("profile-screen-active", name === "profile");
  document.documentElement.classList.toggle("compare-screen-active", name === "compare");
  document.body.classList.toggle("compare-screen-active", name === "compare");
  document.documentElement.classList.toggle("language-screen-active", name === "language");
  document.body.classList.toggle("language-screen-active", name === "language");
  document.documentElement.classList.toggle("contact-screen-active", name === "contact");
  document.body.classList.toggle("contact-screen-active", name === "contact");
  document.body.classList.toggle("contact-no-bottom-navigation", name === "contact");
  document.documentElement.classList.toggle("support-inbox-screen-active", name === "support-inbox");
  document.body.classList.toggle("support-inbox-screen-active", name === "support-inbox");
  document.body.classList.toggle("owner-promo-screen-active", name === "owner-promo");
  document.documentElement.classList.toggle("support-inbox-list-mode", name === "support-inbox");
  document.documentElement.classList.remove("support-inbox-chat-mode");
  document.documentElement.classList.toggle("support-screen-active", name === "support");
  document.body.classList.toggle("support-screen-active", name === "support");
  setSupportStarAnimationActive(name === "support");
  setOwnerPromoAnimationActive(name === "owner-promo");
  const supportMethod = document.querySelector("[data-support-tab].is-active")?.dataset.supportTab || "stars";
  const useNativeOwnerPromoButton = false;
  const useNativeProviderSubmitButton = false;
  const useNativeSupportButton = name === "support" && !!ownerPromoNativeButton;
  document.body.classList.toggle("owner-promo-native-cta", useNativeOwnerPromoButton);
  document.body.classList.toggle("owners-native-cta", useNativeProviderSubmitButton);
  document.body.classList.toggle("owners-no-bottom-navigation", ["owners", "partner-apply", "partner-dashboard", "partner-admin"].includes(name));
  document.body.classList.toggle("support-native-cta", useNativeSupportButton);
  if (useNativeOwnerPromoButton) setNativeButton("owner-promo");
  else if (useNativeProviderSubmitButton) setNativeButton("provider-submit");
  else if (useNativeSupportButton) setNativeButton(supportMethod === "crypto" ? "support-crypto" : supportMethod === "payhot" ? "support-payhot" : "support-stars");
  else setNativeButton("hidden");
  if (name === "owners") {
    const currentScreen = document.querySelector(".screen.active")?.dataset.screen;
    const isPartnerFlowScreen = ["partner-apply", "partner-dashboard", "partner-admin"].includes(currentScreen);
    // Preserve the original entry point when returning from a partner sub-screen.
    // Otherwise Back can toggle endlessly between the application and Owners.
    if (backScreen) ownersBackScreen = backScreen;
    else if (currentScreen && currentScreen !== "owners" && !isPartnerFlowScreen) {
      ownersBackScreen = currentScreen;
    }
    ownersBackScreen = ownersBackScreen || "catalog";
  }
  const promoScreen = byId("catalog-promo-screen");
  if (promoScreen && !promoScreen.hidden) {
    promoScreen.hidden = true;
    document.body.classList.remove("catalog-promo-open");
  }
  if ((name === "analytics" || name === "support-inbox" || name === "monitoring" || name === "review-moderation") && Number(tg?.initDataUnsafe?.user?.id || 0) !== ANALYTICS_OWNER_TELEGRAM_ID) return;
  const animateFromProfileMenu = previousScreenName === "profile" && BACK_SCREENS.has(name) && previousScreenName !== name;
  const animateServiceDetail = name === "service-detail" && previousScreenName !== "service-detail";
  const alreadyActive = screens.some(screen => screen.dataset.screen === name && screen.classList.contains("active"));
  const updateActiveScreen = () => {
    screens.forEach(screen => {
      screen.classList.remove("profile-menu-slide-in", "service-detail-slide-in");
      screen.classList.toggle("active", screen.dataset.screen === name);
    });
  };
  updateActiveScreen();
  applyTelegramColors();
  if (animateFromProfileMenu || animateServiceDetail) {
    const destinationScreen = screens.find(screen => screen.dataset.screen === name);
    if (destinationScreen) {
      destinationScreen.classList.add(animateServiceDetail ? "service-detail-slide-in" : "profile-menu-slide-in");
      // Keep the completed animation class until the next screen change to avoid replaying screen-in.
    }
  }
  if (name === "support") {
    requestAnimationFrame(() => {
      const activeSupportTab = document.querySelector("#screen-support [data-support-tab].is-active");
      if (activeSupportTab) moveSupportTabBlob(activeSupportTab);
    });
  }
  nav.forEach(button => {
    const active = button.dataset.go === name || (name === "service-detail" && button.dataset.go === "catalog");
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  // Keep the detached profile ring blue only while the Profile tab is selected.
  byId("profile-nav-button")?.classList.toggle("is-current", name === "profile");
  navBar?.classList.toggle("profile-active", name === "profile");
  moveIndicator();
  if (name === "analytics") loadStatisticsDashboard();
  if (name === "monitoring") loadMonitoringDashboard();
  if (name === "review-moderation") loadReviewModeration();
  if (name === "contact") loadContactConversation();
  if (name === "support-inbox") loadSupportInbox();
  if (animateFromProfileMenu) {
    // Reset document scroll before the right-to-left page entrance; smooth scrolling
    // at the same time makes the new screen appear to drop diagonally from the corner.
    scrollWindowInstantly(0);
  } else if (name !== "profile" && name !== "service-detail" && previousScreenName !== "service-detail") {
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (name === "profile") {
    const restoreProfileMenuScroll = () => {
      isRestoringProfileMenuScroll = true;
      const restore = () => {
        if (!byId("screen-profile")?.classList.contains("active")) return;
        const root = document.scrollingElement || document.documentElement;
        const previousRootBehavior = root.style.scrollBehavior;
        const previousBodyBehavior = document.body.style.scrollBehavior;
        root.style.scrollBehavior = "auto";
        document.body.style.scrollBehavior = "auto";
        root.scrollTop = savedProfileMenuScrollTop;
        window.scrollTo(0, savedProfileMenuScrollTop);
        root.style.scrollBehavior = previousRootBehavior;
        document.body.style.scrollBehavior = previousBodyBehavior;
      };
      requestAnimationFrame(() => {
        restore();
        requestAnimationFrame(() => {
          restore();
          window.setTimeout(() => {
            restore();
            isRestoringProfileMenuScroll = false;
          }, 160);
        });
      });
    };
    restoreProfileMenuScroll();
  }
  if (name === "favorites") renderFavorites();
  if (name === "compare") renderCompare();
  if (name === "profile") { syncTelegramProfile(); if (!analyticsAccessChecked) loadStatisticsDashboard(); loadSupportUnreadBadge(); }
  const isProfileSubscreen = BACK_SCREENS.has(name);
  try {
    if (isProfileSubscreen) tg?.BackButton?.show();
    else tg?.BackButton?.hide();
  } catch (_) {}
}
window.showFinderScreen = showScreen;
if (window.finderTonWalletPendingOpen) {
  window.finderTonWalletPendingOpen = false;
  showScreen("wallet");
  window.dispatchEvent(new Event("finder:wallet-screen-open"));
}
const navBar = document.querySelector(".bottom-nav");
if (navBar) {
  const blob = document.createElement("span");
  blob.className = "tab-blob";
  blob.setAttribute("aria-hidden", "true");
  navBar.prepend(blob);

  let draggingNav = false;
  let dragMoved = false;
  let startX = 0;
  let startBlobX = 0;
  let currentX = 0;
  let targetX = 0;
  let velocity = 0;
  let panelSpringX = 1;
  let panelSpringY = 1;
  let panelSpringVelocityX = 0;
  let panelSpringVelocityY = 0;
  let profileSpringX = 1;
  let profileSpringY = 1;
  let profileSpringVelocityX = 0;
  let profileSpringVelocityY = 0;
  const profileRingButton = byId("profile-nav-button");
  let lastPointerX = 0;
  let lastPointerTime = performance.now();
  let suppressNavClickUntil = 0;
  const navPadding = 4;
  const stiffness = 0.15;
  const damping = 0.75;

  const getBounds = item => ({
    left: item.offsetLeft - navPadding,
    width: item.offsetWidth,
    center: item.offsetLeft - navPadding + item.offsetWidth / 2
  });

  const closestItemAt = x => {
    const center = x + blob.offsetWidth / 2;
    return nav.reduce((best, item) => {
      const distance = Math.abs(getBounds(item).center - center);
      return !best || distance < best.distance ? { item, distance } : best;
    }, null)?.item || null;
  };

  const paintNearestItem = () => {
    // Icon emphasis follows the committed screen, never the moving glass lens.
    // This keeps icons perfectly still while the user drags between tabs.
    nav.forEach(item => {
      const selected = item.classList.contains("active") && !navBar.classList.contains("profile-active");
      item.style.color = selected ? "var(--nav-glass-accent)" : "var(--nav-glass-muted)";
    });
  };

  let lensHiddenForProfile = false;
  moveIndicator = (snap = false) => {
    const active = nav.find(item => item.classList.contains("active"));
    if (!active) {
      // The detached Profile control is active: hide the lens and clear tab emphasis.
      blob.style.opacity = "0";
      lensHiddenForProfile = true;
      paintNearestItem();
      return;
    }
    const bounds = getBounds(active);
    const navRect = navBar.getBoundingClientRect();
    if (!bounds.width || !navRect.width) return;
    blob.style.width = bounds.width + "px";
    targetX = bounds.left;

    // On every return from Profile, launch the lens from the detached avatar.
    // The panel clips the starting position until the spring carries it inside.
    if (lensHiddenForProfile) {
      const profileRect = byId("profile-nav-button")?.getBoundingClientRect();
      if (profileRect) {
        currentX = profileRect.left + profileRect.width / 2 - navRect.left - bounds.width / 2;
        velocity = 0;
        blob.style.transform = `translateX(${currentX}px)`;
      }
      lensHiddenForProfile = false;
    } else if (snap) {
      currentX = targetX;
      velocity = 0;
      blob.style.transform = `translateX(${currentX}px)`;
    }
    blob.style.opacity = "1";
    paintNearestItem();
  };

  const animateBlob = () => {
    if (!draggingNav) {
      const force = (targetX - currentX) * stiffness;
      velocity = (velocity + force) * damping;
      currentX += velocity;
      if (Math.abs(velocity) < 0.1 && Math.abs(targetX - currentX) < 0.1) {
        currentX = targetX;
        velocity = 0;
      }
    }
    const stretchX = 1 + Math.min(Math.abs(velocity) * 0.03, 0.3);
    const stretchY = 1 - Math.min(Math.abs(velocity) * 0.01, 0.1);
    blob.style.transform = `translateX(${currentX}px) scale(${stretchX}, ${stretchY})`;

    // The detached profile ring uses the same damped spring constants as the moving glass lens.
    profileSpringVelocityX = (profileSpringVelocityX + (1 - profileSpringX) * stiffness) * damping;
    profileSpringVelocityY = (profileSpringVelocityY + (1 - profileSpringY) * stiffness) * damping;
    profileSpringX += profileSpringVelocityX;
    profileSpringY += profileSpringVelocityY;
    if (Math.abs(profileSpringVelocityX) < 0.00008 && Math.abs(profileSpringVelocityY) < 0.00008 &&
        Math.abs(profileSpringX - 1) < 0.0003 && Math.abs(profileSpringY - 1) < 0.0003) {
      profileSpringX = 1;
      profileSpringY = 1;
      profileSpringVelocityX = 0;
      profileSpringVelocityY = 0;
    }
    profileRingButton?.style.setProperty("--profile-ring-scale-x", profileSpringX.toFixed(4));
    profileRingButton?.style.setProperty("--profile-ring-scale-y", profileSpringY.toFixed(4));

    // The dock has its own damped spring, separate from the moving tab lens.
    // Motion energy only sets a gentle target; the panel eases toward it and settles independently.
    const movementEnergy = Math.min(Math.abs(velocity) / 14, 1);
    const panelTargetX = 1 + movementEnergy * 0.024;
    const panelTargetY = 1 - movementEnergy * 0.014;
    panelSpringVelocityX = (panelSpringVelocityX + (panelTargetX - panelSpringX) * 0.14) * 0.72;
    panelSpringVelocityY = (panelSpringVelocityY + (panelTargetY - panelSpringY) * 0.14) * 0.72;
    panelSpringX += panelSpringVelocityX;
    panelSpringY += panelSpringVelocityY;
    if (!draggingNav && movementEnergy < 0.002 &&
        Math.abs(panelSpringVelocityX) < 0.00008 &&
        Math.abs(panelSpringVelocityY) < 0.00008 &&
        Math.abs(panelSpringX - 1) < 0.0003 &&
        Math.abs(panelSpringY - 1) < 0.0003) {
      panelSpringX = 1;
      panelSpringY = 1;
      panelSpringVelocityX = 0;
      panelSpringVelocityY = 0;
    }
    navBar.style.setProperty("--panel-spring-x", panelSpringX.toFixed(4));
    navBar.style.setProperty("--panel-spring-y", panelSpringY.toFixed(4));
    const panelMoving = draggingNav || movementEnergy >= 0.002 ||
      Math.abs(panelSpringVelocityX) >= 0.00008 ||
      Math.abs(panelSpringVelocityY) >= 0.00008 ||
      Math.abs(panelSpringX - 1) >= 0.0003 ||
      Math.abs(panelSpringY - 1) >= 0.0003;
    navBar.classList.toggle("is-liquid-moving", panelMoving);
    requestAnimationFrame(animateBlob);
  };

  triggerProfileJelly = direction => {
    // A small impulse starts the ring's elastic overshoot; the shared spring loop settles it.
    profileSpringVelocityX += direction * 0.12;
    profileSpringVelocityY -= direction * 0.045;
  };

  const nearestItem = () => closestItemAt(currentX);
  const clearPressState = () => {
    navBar.classList.remove("is-pressed");
    navBar.querySelectorAll(".nav-item.is-pressed").forEach(item => item.classList.remove("is-pressed"));
    byId("profile-nav-button")?.classList.remove("is-pressed");
  };

  // Snap only for the first layout pass. Later viewport/profile transitions must
  // preserve the spring's current position so the glass lens travels naturally.
  let navLayoutInitialized = false;
  const scheduleNavLayout = () => requestAnimationFrame(() => requestAnimationFrame(() => {
    moveIndicator(!navLayoutInitialized);
    navLayoutInitialized = true;
  }));
  scheduleNavLayout();
  window.addEventListener("resize", scheduleNavLayout);
  window.addEventListener("orientationchange", scheduleNavLayout);
  tg?.onEvent?.("viewportChanged", scheduleNavLayout);
  if (typeof ResizeObserver !== "undefined") {
    const navResizeObserver = new ResizeObserver(scheduleNavLayout);
    navResizeObserver.observe(navBar);
    nav.forEach(item => navResizeObserver.observe(item));
  }

  navBar.addEventListener("pointerdown", event => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    navBar.classList.add("is-pressed");
    const pressedItem = event.target.closest(".nav-item");
    if (pressedItem) pressedItem.classList.add("is-pressed");
    draggingNav = false;
    dragMoved = false;
    startX = event.clientX;
    startBlobX = currentX;
    lastPointerX = event.clientX;
    lastPointerTime = performance.now();
    velocity = 0;
  });

  navBar.addEventListener("pointermove", event => {
    const deltaX = event.clientX - startX;
    if (!draggingNav && Math.abs(deltaX) > 5) {
      draggingNav = true;
      dragMoved = true;
      navBar.classList.add("is-dragging");
      try { navBar.setPointerCapture(event.pointerId); } catch (_) {}
    }
    if (!draggingNav) return;
    event.preventDefault();
    const maxX = Math.max(0, navBar.clientWidth - blob.offsetWidth - navPadding * 2);
    currentX = Math.max(0, Math.min(startBlobX + deltaX, maxX));
    const now = performance.now();
    const dt = now - lastPointerTime;
    if (dt > 0) velocity = (event.clientX - lastPointerX) / dt * 16;
    lastPointerX = event.clientX;
    lastPointerTime = now;
  });

  const stopDragging = event => {
    clearPressState();
    if (!draggingNav) return;
    draggingNav = false;
    navBar.classList.remove("is-dragging");
    try {
      if (navBar.hasPointerCapture(event.pointerId)) navBar.releasePointerCapture(event.pointerId);
    } catch (_) {}
    if (event.type === "pointercancel") {
      moveIndicator();
      return;
    }
    const target = nearestItem();
    if (target) {
      suppressNavClickUntil = Date.now() + 450;
      showScreen(target.dataset.go);
    } else {
      moveIndicator();
    }
  };

  navBar.addEventListener("pointerup", stopDragging);
  navBar.addEventListener("pointercancel", stopDragging);
  navBar.addEventListener("lostpointercapture", () => {
    if (!draggingNav) return;
    draggingNav = false;
    navBar.classList.remove("is-dragging");
    clearPressState();
    moveIndicator();
  });
  window.addEventListener("pointerup", clearPressState);
  window.addEventListener("pointercancel", clearPressState);

  const profileButton = byId("profile-nav-button");
  if (profileButton) {
    profileButton.addEventListener("pointerdown", () => profileButton.classList.add("is-pressed"));
    ["pointerup", "pointercancel", "pointerleave", "blur"].forEach(type => {
      profileButton.addEventListener(type, () => profileButton.classList.remove("is-pressed"));
    });
  }

  navBar.addEventListener("click", event => {
    if (Date.now() < suppressNavClickUntil) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  requestAnimationFrame(animateBlob);
}
if (tg?.BackButton) {
  tg.BackButton.onClick(() => {
    const benefitSheet = byId("owner-benefit-sheet");
    if (benefitSheet?.classList.contains("is-open")) {
      benefitSheet.dispatchEvent(new CustomEvent("finder-benefit-back"));
      return;
    }
    const promo = byId("catalog-promo-screen");
    if (promo && !promo.hidden) {
      promo.hidden = true;
      document.body.classList.remove("catalog-promo-open");
      try { tg.BackButton.hide(); } catch (_) {}
      return;
    }
    const activeScreen = document.querySelector(".screen.active");
    if (activeScreen?.dataset.screen === "wallet" && window.finderWalletExplorerOpen) { window.finderWalletExplorerBack?.(); return; }
    if (activeScreen?.dataset.screen === "support-inbox" && activeSupportThreadId !== null) {
      loadSupportInbox();
      return;
    }
    const currentName = activeScreen?.dataset.screen;
    if (currentName === "service-detail") { goBackFromServiceDetail(); return; }
    const partnerBack = { "partner-apply": "owner-promo", "partner-dashboard": "profile", "partner-admin": "profile" };
    const destination = currentName === "owners" ? ownersBackScreen : partnerBack[currentName] || (currentName === "owner-promo" ? (ownerPromoBackScreen || "catalog") : "profile");
    showScreen(destination, null, currentName === "partner-apply");
  });
  try { tg.BackButton.hide(); } catch (_) {}
}

// iOS-style edge swipe: start at the left edge and move right to go back.
let backSwipeStart = null;
document.addEventListener("touchstart", event => {
  if (document.body.classList.contains("finder-music-panel-open") || document.body.classList.contains("owner-benefit-sheet-open")) { backSwipeStart = null; return; }
  if (event.touches.length !== 1 || !document.querySelector(".screen.active")) {
    backSwipeStart = null;
    return;
  }
  const activeScreen = document.querySelector(".screen.active");
  if (activeScreen?.dataset.screen === "entity") { backSwipeStart = null; return; }
  const walletExplorerBack = activeScreen?.dataset.screen === "wallet" && window.finderWalletExplorerOpen;
  if (!BACK_SCREENS.has(activeScreen?.dataset.screen) && !walletExplorerBack) {
    backSwipeStart = null;
    return;
  }
  const touch = event.touches[0];
  if (event.target.closest("input, textarea, select, [data-no-back-swipe]")) {
    backSwipeStart = null;
    return;
  }
  backSwipeStart = { x: touch.clientX, y: touch.clientY };
}, { passive: true });
document.addEventListener("touchend", event => {
  if (document.body.classList.contains("finder-music-panel-open") || document.body.classList.contains("owner-benefit-sheet-open")) { backSwipeStart = null; return; }
  if (!backSwipeStart || event.changedTouches.length !== 1) {
    backSwipeStart = null;
    return;
  }
  const touch = event.changedTouches[0];
  const deltaX = touch.clientX - backSwipeStart.x;
  const deltaY = Math.abs(touch.clientY - backSwipeStart.y);
  backSwipeStart = null;
  if (deltaX >= 90 && deltaY <= 70 && deltaX > deltaY * 1.25) {
    const activeScreen = document.querySelector(".screen.active");
    if (activeScreen?.dataset.screen === "wallet" && window.finderWalletExplorerOpen) window.finderWalletExplorerBack?.();
    else if (activeScreen?.dataset.screen === "service-detail") goBackFromServiceDetail();
    else if (activeScreen?.dataset.screen === "owner-promo") showScreen(ownerPromoBackScreen || "catalog");
    else if (activeScreen?.dataset.screen === "support-inbox" && activeSupportThreadId !== null) loadSupportInbox();
    else if (BACK_SCREENS.has(activeScreen?.dataset.screen)) { const currentName = activeScreen?.dataset.screen; const partnerBack = { "partner-apply": "owner-promo", "partner-dashboard": "profile", "partner-admin": "profile" }; showScreen(currentName === "owners" ? ownersBackScreen : partnerBack[currentName] || "profile", null, currentName === "partner-apply"); }
  }
}, { passive: true });
document.addEventListener("touchcancel", () => { backSwipeStart = null; }, { passive: true });

// Horizontal navigation between the four primary tabs.
// Gestures start only on free page space; content and controls keep their native behavior.
const primarySwipeScreens = ["catalog", "compare", "favorites", "profile"];
const tabSwipeExcluded = [
  "button", "a", "input", "textarea", "select", "label",
  ".vpn-card", ".service-list-card", ".popular-card", ".search-box",
  ".filter-strip", ".compare-table-wrap", ".profile-menu", ".home-screen-prompt",
  ".profile-photo-wrap", ".support-tabs", ".support-panel", ".profile-form",
  ".news-post", ".analytics-dashboard", ".catalog-promo-wrap",
  ".owner-promo-content", ".owner-promo-footer", ".page-heading",
  ".catalog-topline", ".catalog-section-heading", "[data-no-tab-swipe]",
  "[contenteditable='true']",
  '[data-tc-wallets-modal-container="true"]', '[data-tc-modal="true"]',
  '[data-tc-root="true"]'
].join(",");
let tabSwipeStart = null;
document.addEventListener("touchstart", event => {
  if (document.body.classList.contains("finder-music-panel-open")) {
    tabSwipeStart = null;
    return;
  }
  if (event.touches.length !== 1) {
    tabSwipeStart = null;
    return;
  }
  const active = document.querySelector(".screen.active")?.dataset.screen;
  if (active === "entity") { tabSwipeStart = null; return; }
  const touch = event.touches[0];
  if (!primarySwipeScreens.includes(active) || event.target.closest(tabSwipeExcluded)) {
    tabSwipeStart = null;
    return;
  }
  tabSwipeStart = { x: touch.clientX, y: touch.clientY, screen: active };
}, { passive: true });
document.addEventListener("touchend", event => {
  if (document.body.classList.contains("finder-music-panel-open")) {
    tabSwipeStart = null;
    return;
  }
  if (!tabSwipeStart || event.changedTouches.length !== 1) {
    tabSwipeStart = null;
    return;
  }
  const touch = event.changedTouches[0];
  const dx = touch.clientX - tabSwipeStart.x;
  const dy = Math.abs(touch.clientY - tabSwipeStart.y);
  const startScreen = tabSwipeStart.screen;
  tabSwipeStart = null;
  if (Math.abs(dx) < 72 || dy > 65 || Math.abs(dx) < dy * 1.35) return;
  const currentIndex = primarySwipeScreens.indexOf(startScreen);
  const nextIndex = currentIndex + (dx < 0 ? 1 : -1);
  if (nextIndex < 0 || nextIndex >= primarySwipeScreens.length) return;
  showScreen(primarySwipeScreens[nextIndex]);
}, { passive: true });
document.addEventListener("touchcancel", () => { tabSwipeStart = null; }, { passive: true });

// Navigation is handled once by the delegated document click listener below.

byId("profile-shortcut")?.addEventListener("click", () => showScreen("profile"));

let profileReady = false;
let profileSyncPromise = null;

function renderTelegramProfile(profile) {
  const name = byId("profile-name");
  const username = byId("profile-username");
  const photo = byId("profile-photo");
  const fallback = byId("profile-avatar-fallback");
  const navPhoto = byId("profile-nav-photo");
  const navFallback = byId("profile-nav-fallback");
  name.textContent = profile.display_name || t("Пользователь");
  const telegramUsername = String(profile.username || "").replace(/^@/, "");
  if (username) {
    username.textContent = telegramUsername ? "@" + telegramUsername : "";
    const telegramProfileUrl = telegramUsername ? "https://t.me/" + encodeURIComponent(telegramUsername) : "#";
    username.href = telegramProfileUrl;
    username.target = "_blank";
    username.rel = "noopener noreferrer";
    username.onclick = event => {
      if (!telegramUsername) return;
      if (typeof tg?.openTelegramLink === "function") {
        event.preventDefault();
        tg.openTelegramLink(telegramProfileUrl);
      }
    };
    username.hidden = !telegramUsername;
  }
  const initial = (profile.first_name || "V").slice(0, 1).toLocaleUpperCase("ru-RU");
  fallback.textContent = initial;
  if (navFallback) navFallback.textContent = initial;

  if (profile.photo_url) {
    if (navPhoto) {
      navPhoto.onerror = () => { navPhoto.hidden = true; if (navFallback) navFallback.hidden = false; };
      navPhoto.onload = () => { navPhoto.hidden = false; if (navFallback) navFallback.hidden = true; };
      navPhoto.src = profile.photo_url;
    }
    photo.onerror = () => {
      photo.hidden = true;
      fallback.hidden = false;
    };
    photo.onload = () => {
      photo.hidden = false;
      fallback.hidden = true;
    };
    photo.src = profile.photo_url;
  } else {
    photo.removeAttribute("src");
    photo.hidden = true;
    fallback.hidden = false;
    if (navPhoto) { navPhoto.removeAttribute("src"); navPhoto.hidden = true; }
    if (navFallback) navFallback.hidden = false;
  }

}

async function syncTelegramProfile(force = false) {
  if (force) profileReady = false;
  if (profileReady) return;
  if (profileSyncPromise) return profileSyncPromise;
  if (!tg?.initData) {
    byId("profile-name").textContent = t("Откройте приложение через Telegram");
    return;
  }

  profileSyncPromise = (async () => {
    const response = await fetch(SUPABASE_URL + "/functions/v1/telegram-profile", {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ initData: tg.initData })
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok || !result.profile) {
      throw new Error("Profile registration failed");
    }
    renderTelegramProfile(result.profile);
    window.dispatchEvent(new CustomEvent("finder:telegram-profile-updated", { detail: result.profile }));
    profileReady = true;
  })();

  try {
    await profileSyncPromise;
  } catch (_) {
    byId("profile-name").textContent = t("Не удалось загрузить профиль");
  } finally {
    profileSyncPromise = null;
  }
}

// PayHot hosted checkout for a supporter-selected amount.
const PAYHOT_SUPPORT_URL = "https://go.pay.hot/payment-links/kGnd-C-XoRBL4Zrddex6HKScnaBiavWu2ym8B522QWI";
function openPayHotSupport() {
  try {
    if (tg?.openLink) tg.openLink(PAYHOT_SUPPORT_URL);
    else window.open(PAYHOT_SUPPORT_URL, "_blank", "noopener,noreferrer");
  } catch (error) {
    console.error("[VPN Finder] PayHot checkout open error:", error);
    window.open(PAYHOT_SUPPORT_URL, "_blank", "noopener,noreferrer");
  }
}

// Switch support methods without blurring the amount field on touch devices.
let supportTabPointerHandled = false;
const supportTabs = document.querySelector("#screen-support .support-tabs");
const supportTabItems = [...(supportTabs?.querySelectorAll("[data-support-tab]") || [])];
let supportTabBlob = null;
if (supportTabs && supportTabItems.length) {
  supportTabBlob = document.createElement("span");
  supportTabBlob.className = "support-tab-blob";
  supportTabBlob.setAttribute("aria-hidden", "true");
  supportTabs.prepend(supportTabBlob);
}
let supportTabCurrentX = 0;
let supportTabTargetX = 0;
let supportTabVelocity = 0;
let supportTabSpringX = 1;
let supportTabSpringY = 1;
let supportTabSpringVelocityX = 0;
let supportTabSpringVelocityY = 0;
const supportTabStiffness = 0.15;
const supportTabDamping = 0.75;
function moveSupportTabBlob(tab, snap = false) {
  if (!supportTabs || !supportTabBlob || !tab) return;
  const tabsRect = supportTabs.getBoundingClientRect();
  const tabRect = tab.getBoundingClientRect();
  if (!tabsRect.width || !tabRect.width) return;
  supportTabBlob.style.width = tabRect.width + "px";
  supportTabTargetX = tabRect.left - tabsRect.left - 4;
  if (snap) {
    supportTabCurrentX = supportTabTargetX;
    supportTabVelocity = 0;
    supportTabBlob.style.transform = `translate3d(${supportTabCurrentX}px,0,0)`;
  }
}
function animateSupportTabBlob() {
  if (supportTabs && supportTabBlob) {
    const force = (supportTabTargetX - supportTabCurrentX) * supportTabStiffness;
    supportTabVelocity = (supportTabVelocity + force) * supportTabDamping;
    supportTabCurrentX += supportTabVelocity;
    if (Math.abs(supportTabVelocity) < 0.1 && Math.abs(supportTabTargetX - supportTabCurrentX) < 0.1) {
      supportTabCurrentX = supportTabTargetX;
      supportTabVelocity = 0;
    }
    const stretchX = 1 + Math.min(Math.abs(supportTabVelocity) * 0.03, 0.3);
    const stretchY = 1 - Math.min(Math.abs(supportTabVelocity) * 0.01, 0.1);
    supportTabBlob.style.transform = `translate3d(${supportTabCurrentX}px,0,0) scale(${stretchX},${stretchY})`;

    const movementEnergy = Math.min(Math.abs(supportTabVelocity) / 14, 1);
    const panelTargetX = 1 + movementEnergy * 0.024;
    const panelTargetY = 1 - movementEnergy * 0.014;
    supportTabSpringVelocityX = (supportTabSpringVelocityX + (panelTargetX - supportTabSpringX) * 0.14) * 0.72;
    supportTabSpringVelocityY = (supportTabSpringVelocityY + (panelTargetY - supportTabSpringY) * 0.14) * 0.72;
    supportTabSpringX += supportTabSpringVelocityX;
    supportTabSpringY += supportTabSpringVelocityY;
    if (movementEnergy < 0.002 &&
        Math.abs(supportTabSpringVelocityX) < 0.00008 &&
        Math.abs(supportTabSpringVelocityY) < 0.00008 &&
        Math.abs(supportTabSpringX - 1) < 0.0003 &&
        Math.abs(supportTabSpringY - 1) < 0.0003) {
      supportTabSpringX = 1;
      supportTabSpringY = 1;
      supportTabSpringVelocityX = 0;
      supportTabSpringVelocityY = 0;
    }
    supportTabs.style.setProperty("--support-tabs-spring-x", supportTabSpringX.toFixed(4));
    supportTabs.style.setProperty("--support-tabs-spring-y", supportTabSpringY.toFixed(4));
    const panelMoving = movementEnergy >= 0.002 ||
      Math.abs(supportTabSpringVelocityX) >= 0.00008 ||
      Math.abs(supportTabSpringVelocityY) >= 0.00008 ||
      Math.abs(supportTabSpringX - 1) >= 0.0003 ||
      Math.abs(supportTabSpringY - 1) >= 0.0003;
    supportTabs.classList.toggle("is-liquid-moving", panelMoving);
  }
  requestAnimationFrame(animateSupportTabBlob);
}
function activateSupportTab(tab) {
  const selected = tab.dataset.supportTab;
  moveSupportTabBlob(tab);
  document.querySelectorAll("[data-support-tab]").forEach(item => {
    const active = item === tab;
    item.classList.toggle("is-active", active);
    item.setAttribute("aria-selected", String(active));
  });
  const panelId = selected === "crypto" ? "support-panel-crypto" : selected === "payhot" ? "support-panel-payhot" : "support-panel-stars";
  document.querySelectorAll("#screen-support .support-panel").forEach(panel => {
    panel.hidden = panel.id !== panelId;
  });
  if (document.querySelector("#screen-support.active")) {
    setNativeButton(selected === "crypto" ? "support-crypto" : selected === "payhot" ? "support-payhot" : "support-stars");
  }
}
const initialSupportTab = supportTabItems.find(item => item.classList.contains("is-active")) || supportTabItems[0];
if (initialSupportTab) moveSupportTabBlob(initialSupportTab, true);
requestAnimationFrame(animateSupportTabBlob);
window.addEventListener("resize", () => {
  const activeTab = supportTabItems.find(item => item.classList.contains("is-active")) || supportTabItems[0];
  if (activeTab) moveSupportTabBlob(activeTab, true);
});
document.querySelectorAll("[data-support-tab]").forEach(tab => {
  tab.addEventListener("pointerdown", event => {
    const supportScreen = byId("screen-support");
    if (!supportScreen?.classList.contains("support-amount-editing")) return;
    event.preventDefault();
    supportTabPointerHandled = true;
    activateSupportTab(tab);
    window.setTimeout(() => { supportTabPointerHandled = false; }, 500);
  });
  tab.addEventListener("click", () => {
    if (supportTabPointerHandled) return;
    activateSupportTab(tab);
  });
});

// Stars support screen. Invoice creation and payment verification stay server-side.
const supportAmount = byId("support-amount");
const supportStatus = byId("support-dialog-status");
document.querySelectorAll("[data-support-amount]").forEach(option => {
  option.addEventListener("click", () => {
    if (supportAmount) supportAmount.value = option.dataset.supportAmount;
    document.querySelectorAll("[data-support-amount]").forEach(item => item.classList.toggle("is-selected", item === option));
  });
});
supportAmount?.addEventListener("input", () => {
  document.querySelectorAll("[data-support-amount]").forEach(item => item.classList.toggle("is-selected", Number(item.dataset.supportAmount) === Number(supportAmount.value)));
});
let supportAmountFocusScrollY = null;
function keepSupportAmountPosition() {
  if (!byId("screen-support")?.classList.contains("support-amount-editing") || supportAmountFocusScrollY === null) return;
  if (Math.abs(window.scrollY - supportAmountFocusScrollY) > 1) window.scrollTo(0, supportAmountFocusScrollY);
}
// Switch to compact layout in the native focus event itself. This runs as soon
// as iOS accepts the tap, before the keyboard's viewport animation completes.
supportAmount?.addEventListener("focus", () => {
  if (supportAmountFocusScrollY === null) supportAmountFocusScrollY = window.scrollY;
  byId("screen-support")?.classList.add("support-amount-editing");
  keepSupportAmountPosition();
});
window.visualViewport?.addEventListener("resize", keepSupportAmountPosition);
window.visualViewport?.addEventListener("scroll", keepSupportAmountPosition);
window.addEventListener("resize", keepSupportAmountPosition);
function restoreSupportAmountEditing() {
  const supportScreen = byId("screen-support");
  if (!supportScreen?.classList.contains("active") || document.activeElement !== supportAmount) return;
  if (supportAmountFocusScrollY === null) supportAmountFocusScrollY = window.scrollY;
  supportScreen.classList.add("support-amount-editing");
  window.requestAnimationFrame(keepSupportAmountPosition);
}
supportAmount?.addEventListener("blur", () => {
  window.setTimeout(() => {
    if (document.visibilityState === "hidden" || document.activeElement === supportAmount) return;
    const activeElement = document.activeElement;
    if (activeElement?.closest?.("#screen-support .support-tabs")) return;
    byId("screen-support")?.classList.remove("support-amount-editing");
    supportAmountFocusScrollY = null;
  }, 120);
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  restoreSupportAmountEditing();
  window.requestAnimationFrame(() => window.requestAnimationFrame(restoreSupportAmountEditing));
});
window.addEventListener("pageshow", restoreSupportAmountEditing);
window.addEventListener("focus", restoreSupportAmountEditing);
async function startStarsPayment() {
  const amount = Number(supportAmount?.value);
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000) {
    if (supportStatus) supportStatus.textContent = t("Введите целое число от 1 до 100 000 Stars");
    return;
  }
  if (!tg?.initData || typeof tg.openInvoice !== "function") {
    if (supportStatus) supportStatus.textContent = t("Откройте VPN Finder через Telegram, чтобы оплатить Stars");
    return;
  }
  if (supportStatus) supportStatus.textContent = t("Создаём счёт…");
  try {
    await syncTelegramProfile();
    if (!profileReady) throw new Error("Telegram profile is not ready");
    const response = await fetch(SUPABASE_URL + "/functions/v1/telegram-bot", {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "createSupportInvoice", initData: tg.initData, amount })
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok || !result.invoice_url) throw new Error("Invoice creation failed");
    tg.openInvoice(result.invoice_url, status => {
      if (status === "paid") {
        if (supportStatus) supportStatus.textContent = t("Оплата прошла! Значок появится в профиле");
        window.setTimeout(() => syncTelegramProfile(true), 1500);
      } else if (status === "cancelled") {
        if (supportStatus) supportStatus.textContent = t("Оплата отменена");
      } else if (status === "failed") {
        if (supportStatus) supportStatus.textContent = t("Не удалось открыть оплату Попробуйте ещё раз");
      } else if (status === "pending") {
        if (supportStatus) supportStatus.textContent = t("Ожидаем подтверждение оплаты…");
      }
    });
  } catch (error) {
    console.error("[VPN Finder] Stars payment error:", error);
    if (supportStatus) supportStatus.textContent = t("Не удалось создать счёт Stars Проверьте соединение и попробуйте ещё раз");
  } finally {
  }
}


// TON donation through the existing TON Connect session.
// The wallet signs the transfer; Finder never receives or stores private keys.
const cryptoStatus = byId("crypto-support-status");
const cryptoAmount = byId("crypto-support-amount");
const cryptoSendButton = byId("crypto-support-send");
let cryptoDonationBusy = false;
document.querySelectorAll("[data-crypto-amount]").forEach(option => {
  option.addEventListener("click", () => {
    if (cryptoAmount) cryptoAmount.value = option.dataset.cryptoAmount;
    document.querySelectorAll("[data-crypto-amount]").forEach(item => item.classList.toggle("is-selected", item === option));
  });
});
cryptoAmount?.addEventListener("input", () => {
  document.querySelectorAll("[data-crypto-amount]").forEach(item => {
    item.classList.toggle("is-selected", Number(item.dataset.cryptoAmount) === Number(cryptoAmount.value));
  });
});
async function startTonSupportPayment() {
  const rawAmount = String(cryptoAmount?.value || "").trim().replace(",", ".");
  const amount = Number(rawAmount);
  if (!/^(?:\d+)(?:\.\d{1,9})?$/.test(rawAmount) || !Number.isFinite(amount) || amount < 0.01 || amount > 1000) {
    if (cryptoStatus) cryptoStatus.textContent = t("Укажи сумму от 0.01 до 1000 TON");
    return;
  }
  if (cryptoDonationBusy) return;
  if (cryptoStatus) cryptoStatus.textContent = t("Открываем кошелёк…");
  if (cryptoSendButton) cryptoSendButton.disabled = true;
  cryptoDonationBusy = true;
  try {
    const result = await window.finderSendTonDonation?.(rawAmount);
    if (!result) throw new Error("TON Connect unavailable");
    if (result.status === "connected") {
      if (cryptoStatus) cryptoStatus.textContent = t("Кошелёк подключён. Нажми ещё раз, чтобы отправить донат.");
      return;
    }
    if (cryptoStatus) cryptoStatus.textContent = t("Запрос отправлен в кошелёк. Дождись подтверждения транзакции в сети.");
    tg?.HapticFeedback?.notificationOccurred?.("success");
  } catch (error) {
    console.error("[VPN Finder] TON donation failed:", error);
    const message = String(error?.message || "");
    const cancelled = error?.code === 300 || /reject|declin|cancel|user denied/i.test(message);
    if (cryptoStatus) cryptoStatus.textContent = cancelled
      ? t("Перевод отменён")
      : t("Не удалось отправить донат. Проверь кошелёк и попробуй ещё раз.");
    if (!cancelled) tg?.HapticFeedback?.notificationOccurred?.("error");
  } finally {
    cryptoDonationBusy = false;
    if (cryptoSendButton) cryptoSendButton.disabled = false;
  }
}
cryptoSendButton?.addEventListener("click", startTonSupportPayment);

// First launch creates or updates the user's account automatically.
syncTelegramProfile();
trackEvent("app_open", { language: appLanguage });

const search = byId("search");
const clearSearch = byId("clear-search");
clearSearch?.classList.toggle("is-visible", Boolean(search?.value));
const toggleCatalog = byId("toggle-catalog");
function animateCatalogTransition(list) {
  if (!list) return;

  // Animate only the new content. Animating the container height makes iOS
  // WebKit recalculate the document scroll position while the list expands.
  [...list.querySelectorAll(".popular-grid, .service-list-card")].forEach((item, index) => {
    item.animate(
      [
        { opacity: 0, transform: "translateY(9px) scale(.992)" },
        { opacity: 1, transform: "translateY(0) scale(1)" }
      ],
      {
        duration: 330,
        delay: Math.min(index * 12, 150),
        easing: "cubic-bezier(.22, 1, .36, 1)",
        fill: "both"
      }
    );
  });
}

// Category rail uses the same spring indicator mechanics as Support tabs.
const categoryRail = byId("catalog-category-rail");
const categoryTabs = [...(categoryRail?.querySelectorAll("[data-catalog-category]") || [])];
let categoryBlob = null;
if (categoryRail && categoryTabs.length) {
  categoryBlob = document.createElement("span");
  categoryBlob.className = "catalog-category-blob";
  categoryBlob.setAttribute("aria-hidden", "true");
  categoryRail.prepend(categoryBlob);
}
let categoryCurrentX = 0;
let categoryTargetX = 0;
let categoryVelocity = 0;
let categorySpringX = 1;
let categorySpringY = 1;
let categorySpringVelocityX = 0;
let categorySpringVelocityY = 0;
function moveCategoryBlob(tab, snap = false) {
  if (!categoryRail || !categoryBlob || !tab) return;
  const railRect = categoryRail.getBoundingClientRect();
  const tabRect = tab.getBoundingClientRect();
  if (!railRect.width || !tabRect.width) return;
  categoryBlob.style.width = tabRect.width + "px";
  categoryTargetX = tabRect.left - railRect.left + categoryRail.scrollLeft;
  if (snap) {
    categoryCurrentX = categoryTargetX;
    categoryVelocity = 0;
    categoryBlob.style.transform = `translate3d(${categoryCurrentX}px,0,0)`;
  }
}
function animateCategoryBlob() {
  if (categoryRail && categoryBlob) {
    const force = (categoryTargetX - categoryCurrentX) * 0.15;
    categoryVelocity = (categoryVelocity + force) * 0.75;
    categoryCurrentX += categoryVelocity;
    if (Math.abs(categoryVelocity) < 0.1 && Math.abs(categoryTargetX - categoryCurrentX) < 0.1) {
      categoryCurrentX = categoryTargetX;
      categoryVelocity = 0;
    }
    const stretchX = 1 + Math.min(Math.abs(categoryVelocity) * 0.03, 0.3);
    const stretchY = 1 - Math.min(Math.abs(categoryVelocity) * 0.01, 0.1);
    categoryBlob.style.transform = `translate3d(${categoryCurrentX}px,0,0) scale(${stretchX},${stretchY})`;
    const energy = Math.min(Math.abs(categoryVelocity) / 14, 1);
    const targetX = 1 + energy * 0.024;
    const targetY = 1 - energy * 0.014;
    categorySpringVelocityX = (categorySpringVelocityX + (targetX - categorySpringX) * 0.14) * 0.72;
    categorySpringVelocityY = (categorySpringVelocityY + (targetY - categorySpringY) * 0.14) * 0.72;
    categorySpringX += categorySpringVelocityX;
    categorySpringY += categorySpringVelocityY;
    if (energy < 0.002 && Math.abs(categorySpringVelocityX) < 0.00008 &&
        Math.abs(categorySpringVelocityY) < 0.00008 &&
        Math.abs(categorySpringX - 1) < 0.0003 && Math.abs(categorySpringY - 1) < 0.0003) {
      categorySpringX = 1; categorySpringY = 1;
      categorySpringVelocityX = 0; categorySpringVelocityY = 0;
    }
    categoryRail.style.setProperty("--category-spring-x", categorySpringX.toFixed(4));
    categoryRail.style.setProperty("--category-spring-y", categorySpringY.toFixed(4));
    categoryRail.classList.toggle("is-liquid-moving", energy >= 0.002 ||
      Math.abs(categorySpringVelocityX) >= 0.00008 ||
      Math.abs(categorySpringVelocityY) >= 0.00008);
  }
  requestAnimationFrame(animateCategoryBlob);
}
function activateCategoryTab(tab) {
  const next = tab?.dataset.catalogCategory;
  if (!next || next === state.catalogCategory) return;
  moveCategoryBlob(tab);
  state.catalogCategory = next;
  state.catalogExpanded = false;
  haptic();
  trackEvent("filter_change", { filter: "category", category: next });
  renderCatalog();
}
if (categoryRail) {
  categoryRail.addEventListener("click", event => {
    const tab = event.target.closest("[data-catalog-category]");
    if (tab) activateCategoryTab(tab);
  });
  categoryRail.addEventListener("scroll", () => {
    const active = categoryTabs.find(tab => tab.dataset.catalogCategory === state.catalogCategory);
    if (active && categoryBlob) moveCategoryBlob(active, true);
  }, { passive: true });
}
const initialCategoryTab = categoryTabs.find(tab => tab.classList.contains("is-active")) || categoryTabs[0];
if (initialCategoryTab) moveCategoryBlob(initialCategoryTab, true);
requestAnimationFrame(animateCategoryBlob);
window.addEventListener("resize", () => {
  const active = categoryTabs.find(tab => tab.dataset.catalogCategory === state.catalogCategory) || categoryTabs[0];
  if (active) moveCategoryBlob(active, true);
});
toggleCatalog?.addEventListener("click", () => {
  const list = byId("provider-list");
  // Keep the clicked control at exactly the same viewport position.
  const anchorTop = toggleCatalog.getBoundingClientRect().top;
  const shouldExpand = !state.catalogExpanded;
  state.catalogExpanded = shouldExpand;
  haptic();
  renderCatalog();
  animateCatalogTransition(list);

  const restoreTogglePosition = () => {
    if (!toggleCatalog.isConnected) return;
    const delta = toggleCatalog.getBoundingClientRect().top - anchorTop;
    if (Math.abs(delta) < 1) return;
    const root = document.documentElement;
    const body = document.body;
    const previousRootBehavior = root.style.scrollBehavior;
    const previousBodyBehavior = body.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    body.style.scrollBehavior = "auto";
    window.scrollTo({ left: 0, top: window.scrollY + delta, behavior: "instant" });
    requestAnimationFrame(() => {
      root.style.scrollBehavior = previousRootBehavior;
      body.style.scrollBehavior = previousBodyBehavior;
    });
  };
  requestAnimationFrame(() => {
    restoreTogglePosition();
    requestAnimationFrame(restoreTogglePosition);
  });
});
["channels", "bots", "apps", "websites"].forEach(type => {
  const toggle = byId(`toggle-catalog-${type}`);
  const content = byId(`catalog-${type}-content`);
  const select = byId(`catalog-${type}-sort`);
  const storageKey = `vpn-finder-${type}-sort`;
  try {
    const saved = localStorage.getItem(storageKey);
    if (CATALOG_SORT_OPTIONS.has(saved) && select) select.value = saved;
  } catch (_) {}
  toggle?.addEventListener("click", () => {
    if (!content) return;
    // Keep the pressed control in the same viewport position when a long
    // bot list is expanded or collapsed (especially important on iOS).
    const anchorTop = toggle.getBoundingClientRect().top;
    const expanded = content.dataset.expanded !== "true";
    content.dataset.expanded = String(expanded);
    haptic();
    renderSecondaryCatalogBlocks(true, type);
    animateCatalogTransition(byId(`catalog-${type}-results`));

    const restoreTogglePosition = () => {
      if (!toggle.isConnected) return;
      const delta = toggle.getBoundingClientRect().top - anchorTop;
      if (Math.abs(delta) < 1) return;
      const root = document.documentElement;
      const body = document.body;
      const previousRootBehavior = root.style.scrollBehavior;
      const previousBodyBehavior = body.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      body.style.scrollBehavior = "auto";
      window.scrollTo({ left: 0, top: window.scrollY + delta, behavior: "instant" });
      requestAnimationFrame(() => {
        root.style.scrollBehavior = previousRootBehavior;
        body.style.scrollBehavior = previousBodyBehavior;
      });
    };
    requestAnimationFrame(() => {
      restoreTogglePosition();
      requestAnimationFrame(restoreTogglePosition);
    });
  });
  select?.addEventListener("change", () => {
    if (!CATALOG_SORT_OPTIONS.has(select.value)) return;
    try { localStorage.setItem(storageKey, select.value); } catch (_) {}
    renderSecondaryCatalogBlocks(true, type);
    haptic();
  });
});
const discoverySort = byId("catalog-discovery-sort");
const discoveryCost = byId("catalog-cost-filter");
try {
  const savedCostFilter = localStorage.getItem("vpn-finder-catalog-cost");
  if (["all", "free", "paid"].includes(savedCostFilter)) state.catalogCostFilter = savedCostFilter;
  if (discoveryCost) discoveryCost.value = state.catalogCostFilter;
  if (discoverySort) discoverySort.value = state.catalogSort;
} catch (_) {}
discoverySort?.addEventListener("change", event => {
  const nextSort = event.currentTarget.value;
  if (!["recommended", "rating", "newest", "name"].includes(nextSort)) return;
  state.catalogSort = nextSort;
  try { localStorage.setItem(CATALOG_SORT_KEY, nextSort); } catch (_) {}
  haptic();
  renderCatalog();
});
discoveryCost?.addEventListener("change", event => {
  const nextFilter = event.currentTarget.value;
  if (!["all", "free", "paid"].includes(nextFilter)) return;
  state.catalogCostFilter = nextFilter;
  try { localStorage.setItem("vpn-finder-catalog-cost", nextFilter); } catch (_) {}
  trackEvent("filter_change", { filter: "cost", value: nextFilter });
  haptic();
  renderCatalog();
});
byId("catalog-sort-select")?.addEventListener("change", event => {
  const nextSort = event.currentTarget.value;
  if (!CATALOG_SORT_OPTIONS.has(nextSort)) return;
  state.catalogSort = nextSort;
  try { localStorage.setItem(CATALOG_SORT_KEY, nextSort); } catch (_) {}
  const list = byId("provider-list");
  const previousHeight = list?.getBoundingClientRect().height || 0;
  haptic();
  renderCatalog();
  animateCatalogTransition(list, previousHeight);
});
const searchSuggestions = byId("search-suggestions");
const SEARCH_SUGGESTION_WORDS = [
  "iPhone", "iOS", "Android", "Windows", "macOS", "MacBook",
  "до 100 рублей", "до 200 рублей", "до 300 рублей",
  "безлимит", "пробный период", "белые списки",
  "несколько устройств", "для семьи", "США", "Германия", "Турция"
];
function getSearchSuggestions(value) {
  const query = normalizeSearchText(value);
  if (!query) return [];
  const lastWord = query.split(" ").pop();
  const words = [...SEARCH_SUGGESTION_WORDS];
  state.services.forEach(service => {
    words.push(service.name);
    (service.platforms || []).forEach(item => words.push(item));
    (service.features || []).forEach(item => words.push(String(item)));
  });
  const unique = [...new Set(words.map(item => String(item).trim()).filter(Boolean))];
  return unique
    .filter(item => {
      const normalized = normalizeSearchText(item);
      return normalized.startsWith(lastWord) && normalized !== query;
    })
    .sort((a, b) => a.length - b.length)
    .slice(0, 6);
}
function renderSearchSuggestions() {
  if (!searchSuggestions || !search) return;
  if (document.activeElement !== search) {
    searchSuggestions.hidden = true;
    searchSuggestions.innerHTML = "";
    return;
  }
  const query = search.value.trim();
  if (!query) {
    searchSuggestions.hidden = true;
    searchSuggestions.innerHTML = "";
    searchSuggestions.classList.remove("is-quick-search");
    return;
  }
  searchSuggestions.classList.remove("is-quick-search");
  const suggestions = getSearchSuggestions(query);
  if (!suggestions.length) {
    searchSuggestions.hidden = true;
    searchSuggestions.innerHTML = "";
    return;
  }
  searchSuggestions.innerHTML = suggestions.map(item =>
    `<button class="search-suggestion" type="button" data-suggestion="${esc(item)}">${esc(item)}</button>`
  ).join("");
  searchSuggestions.hidden = false;
}
let analyticsSearchTimer = null;
let lastTrackedSearch = "";
search?.addEventListener("input", () => {
  state.query = search.value.trim().toLowerCase();
  clearSearch?.classList.toggle("is-visible", search.value.length > 0);
  renderCatalog();
  renderSearchSuggestions();
  if (analyticsSearchTimer) window.clearTimeout(analyticsSearchTimer);
  if (state.query.length >= 2 && state.query !== lastTrackedSearch) {
    const queryLength = state.query.length;
    analyticsSearchTimer = window.setTimeout(() => {
      lastTrackedSearch = state.query;
      trackEvent("search", { query_length: queryLength });
    }, 650);
  }
});
const searchBox = search?.closest(".search-box");
// Keep the catalogue fixed while the search keyboard is active; never fight iOS scroll with scrollTo.
document.addEventListener("touchmove", event => {
  if (document.activeElement !== search) return;
  if (event.target instanceof Element && event.target.closest("#search, #clear-search, .search-suggestions")) return;
  event.preventDefault();
}, { passive: false, capture: true });
let searchFocusScrollY = null;
let searchFocusUnlockTimer = null;
let searchViewportCorrectionFrame = null;
let searchViewportCorrectionReady = false;
let searchFocusRestoreFrame = null;
function keepCatalogSearchPosition() {
  if (document.activeElement !== search || searchFocusScrollY === null ||
      Math.abs(window.scrollY - searchFocusScrollY) < 1 || searchFocusRestoreFrame !== null) return;
  searchFocusRestoreFrame = window.requestAnimationFrame(() => {
    searchFocusRestoreFrame = null;
    if (document.activeElement === search && searchFocusScrollY !== null &&
        Math.abs(window.scrollY - searchFocusScrollY) >= 1) {
      window.scrollTo({ top: searchFocusScrollY, left: 0, behavior: "instant" });
    }
  });
}
function cancelCatalogSearchCorrection() {
  if (searchViewportCorrectionFrame !== null) {
    window.cancelAnimationFrame(searchViewportCorrectionFrame);
    searchViewportCorrectionFrame = null;
  }
}
function finishCatalogSearchCorrection() {
  cancelCatalogSearchCorrection();
  searchViewportCorrectionReady = false;
  document.documentElement.classList.remove("catalog-search-focus-lock");
  searchFocusScrollY = null;
  searchFocusUnlockTimer = null;
}
function stabilizeCatalogSearchViewport() {
  // Do not correct while the keyboard is opening or while the input is focused.
  // Wait until iOS has completed its native keyboard-dismiss animation.
  if (!searchViewportCorrectionReady || searchFocusScrollY === null ||
      searchViewportCorrectionFrame !== null || document.activeElement === search) return;
  let previousFrameTime = 0;
  const correctScroll = timestamp => {
    const difference = searchFocusScrollY - window.scrollY;
    if (Math.abs(difference) <= 0.7) {
      finishCatalogSearchCorrection();
      return;
    }
    // Time-based easing keeps the return equally soft on 60 Hz and 120 Hz screens.
    const elapsed = previousFrameTime ? Math.min(timestamp - previousFrameTime, 32) : 16;
    previousFrameTime = timestamp;
    const progress = 1 - Math.exp(-elapsed / 150);
    window.scrollTo(0, window.scrollY + difference * progress);
    searchViewportCorrectionFrame = window.requestAnimationFrame(correctScroll);
  };
  searchViewportCorrectionFrame = window.requestAnimationFrame(correctScroll);
}
searchBox?.addEventListener("pointerdown", event => {
  if (event.pointerType !== "touch" || !search || document.activeElement === search) return;
  // Let a direct tap on the input use iOS's native focus/caret/keyboard handling.
  if (event.target === search) return;
  if (event.target instanceof Element && event.target.closest("#clear-search")) return;
  // Prevent iOS from auto-scrolling the document to reveal the focused input.
  // Focus explicitly with preventScroll so the banner and catalogue stay in place.
  if (searchFocusScrollY === null) searchFocusScrollY = window.scrollY;
  event.preventDefault();
  search.focus({ preventScroll: true });
}, { capture: true });
search?.addEventListener("focus", () => {
  // Restore the complete search capsule before the native keyboard opens.
  // The surrounding catalogue keeps its original layout position.
  searchBox?.style.setProperty("--search-capsule-scale", "1");
  searchBox?.style.setProperty("--search-capsule-opacity", "1");
  searchBox?.style.setProperty("--search-content-offset", "0px");
  if (searchBox) {
    searchBox.style.opacity = "1";
    searchBox.style.visibility = "visible";
    searchBox.style.pointerEvents = "auto";
  }
  for (const element of searchBoxContents) {
    element.style.removeProperty("opacity");
  }
  if (searchFocusScrollY === null) searchFocusScrollY = window.scrollY;
  if (searchFocusUnlockTimer) window.clearTimeout(searchFocusUnlockTimer);
  searchFocusUnlockTimer = null;
  // A new keyboard cycle takes ownership of the existing saved position.
  searchViewportCorrectionReady = false;
  cancelCatalogSearchCorrection();
  document.documentElement.classList.add("catalog-search-focus-lock");
  // Keep the catalogue at exactly the same document position while iOS
  // resizes its visual viewport to present the native keyboard.
  keepCatalogSearchPosition();
  window.requestAnimationFrame(keepCatalogSearchPosition);
  renderSearchSuggestions();
});
search?.addEventListener("blur", () => {
  setTimeout(() => {
    if (searchSuggestions) searchSuggestions.hidden = true;
  }, 120);
  if (searchFocusUnlockTimer) window.clearTimeout(searchFocusUnlockTimer);
  // Let iOS finish its native keyboard-dismiss animation. Avoid a competing JS scroll animation.
  searchViewportCorrectionReady = false;
  cancelCatalogSearchCorrection();
  searchFocusUnlockTimer = window.setTimeout(() => {
    searchFocusUnlockTimer = null;
    if (document.activeElement === search) return;
    document.documentElement.classList.remove("catalog-search-focus-lock");
    searchFocusScrollY = null;
    // Reapply the scroll-linked compact state after the keyboard has closed.
    updateCatalogSearchOnScroll();
  }, 360);
});
window.visualViewport?.addEventListener("resize", () => {
  keepCatalogSearchPosition();
  stabilizeCatalogSearchViewport();
});
window.visualViewport?.addEventListener("scroll", () => {
  stabilizeCatalogSearchViewport();
});
window.addEventListener("resize", () => {
  keepCatalogSearchPosition();
  stabilizeCatalogSearchViewport();
});
const catalogSearchCollapseDistance = 176;
const catalogSearchCollapseStart = window.scrollY;
const searchBoxContents = searchBox ? Array.from(searchBox.children) : [];
let catalogSearchScrollFrame = null;
function updateCatalogSearchOnScroll() {
  if (!searchBox || document.activeElement === search) return;
  const rawProgress = Math.max(0, Math.min(1,
    (window.scrollY - catalogSearchCollapseStart) / catalogSearchCollapseDistance
  ));
  // Keep the search slot's layout dimensions untouched. Only its decorative
  // capsule is transformed; the following catalogue content never reflows.
  const remaining = 1 - rawProgress;
  searchBox.style.setProperty("--search-capsule-scale", remaining.toFixed(4));
  // Keep the contents vertically centered inside the top-anchored shrinking capsule.
  searchBox.style.setProperty("--search-content-offset", `${(-29 * rawProgress).toFixed(2)}px`);
  // Search contents fade out ahead of the capsule so icons and text never
  // protrude beyond its shrinking bounds. The capsule dissolves only at the end.
  const contentOpacity = Math.max(0, 1 - rawProgress / 0.62).toFixed(4);
  for (const element of searchBoxContents) {
    element.style.setProperty("opacity", contentOpacity, "important");
  }
  const capsuleOpacity = rawProgress <= 0.78
    ? 1
    : Math.max(0, 1 - (rawProgress - 0.78) / 0.22);
  searchBox.style.setProperty("--search-capsule-opacity", capsuleOpacity.toFixed(4));
  searchBox.style.opacity = remaining < 0.005 ? "0" : "1";
  searchBox.style.visibility = remaining < 0.005 ? "hidden" : "visible";
  searchBox.style.pointerEvents = remaining < 0.005 ? "none" : "auto";
}
function scheduleCatalogSearchUpdate() {
  if (catalogSearchScrollFrame !== null) return;
  catalogSearchScrollFrame = window.requestAnimationFrame(() => {
    catalogSearchScrollFrame = null;
    updateCatalogSearchOnScroll();
  });
}
let finderAdFramesFailed = false;
function keepFinderAdVideoPlaying() {
  document.querySelectorAll(".finder-ad-eyes-video").forEach(video => {
    const banner = video.closest(".finder-ad-banner");
    const isExpanded = banner?.classList.contains("is-expanded");
    if (!isExpanded) return;
    if (video.paused) {
      const playback = video.play();
      if (playback && typeof playback.catch === "function") playback.catch(() => {});
    }
  });
}
let finderAdFrameImages = null;
let finderAdFrameBanner = null;
let finderAdFrameCanvas = null;
let finderAdFrameContext = null;
let finderAdFrameLastIndex = -1;
let finderAdScrollFrameRequest = null;
let finderAdScrollStartTop = 0;
let finderAdScrollTravel = 1;
function renderFinderAdScrollFrame() {
  if (!finderAdFrameImages?.length || !finderAdFrameContext || !finderAdFrameBanner) return;
  if (finderAdFrameBanner.classList.contains("is-expanded")) return;
  const rect = finderAdFrameBanner.getBoundingClientRect();
  const progress = Math.max(0, Math.min(1, (finderAdScrollStartTop - rect.top) / finderAdScrollTravel));
  const targetIndex = Math.round(progress * (finderAdFrameImages.length - 1));
  let index = targetIndex;
  if (!finderAdFrameImages[index]) {
    let distance = 1;
    while (distance < finderAdFrameImages.length) {
      const before = targetIndex - distance;
      const after = targetIndex + distance;
      if (before >= 0 && finderAdFrameImages[before]) { index = before; break; }
      if (after < finderAdFrameImages.length && finderAdFrameImages[after]) { index = after; break; }
      distance += 1;
    }
  }
  const frame = finderAdFrameImages[index];
 async function initFinderAdScrollFrames() {
  const banner = document.querySelector("#screen-catalog .finder-ad-banner");
  const canvas = banner?.querySelector(".finder-ad-eyes-canvas");
  if (!banner || !canvas) return;
  finderAdFrameBanner = banner;
  finderAdFrameCanvas = canvas;
  const setScrollBaseline = () => {
    const rect = banner.getBoundingClientRect();
    finderAdScrollStartTop = rect.top;
    finderAdScrollTravel = Math.max(1, rect.bottom);
  };
  try {
    const response = await fetch("./assets/video/finder-ad-frames/manifest.json?v=20261230-banner-scroll-frames-v4", { cache: "no-cache" });
    if (!response.ok) throw new Error("Banner frame manifest unavailable");
    const manifest = await response.json();
    const count = Math.min(72, Number(manifest.count) || 0);
    if (count < 2) throw new Error("Banner frame sequence is empty");
    const frames = new Array(count);
    const loadFrame = index => new Promise(resolve => {
      const image = new Image();
      image.decoding = "async";
      image.onload = async () => {
        try { if (typeof image.decode === "function") await image.decode(); } catch (_) {}
        frames[index] = image;
        resolve(image);
      };
      image.onerror = () => resolve(null);
      image.src = `./assets/video/finder-ad-frames/frame-${String(index + 1).padStart(3, "0")}.webp?v=20261230-banner-scroll-frames-v4`;
    });

    // Activate the canvas as soon as the first frame is ready. A single missing
    // later frame must never leave the collapsed banner stuck on its poster.
    const first = await loadFrame(0);
    if (!first) throw new Error("The first banner frame failed to load");
    canvas.width = first.naturalWidth || 360;
    canvas.height = first.naturalHeight || 202;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Banner frame canvas is unavailable");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    finderAdFrameImages = frames;
    finderAdFrameContext = context;
    finderAdFrameLastIndex = -1;
    setScrollBaseline();
    banner.classList.add("is-scroll-frames-ready");
    if (banner.classList.contains("is-expanded")) keepFinderAdVideoPlaying();
    else banner.querySelector(".finder-ad-eyes-video")?.pause();
    renderFinderAdScrollFrame();

    // Load the remaining frames progressively; each successful frame becomes
    // available to the scrubber immediately. Individual failures are isolated.
    let nextIndex = 1;
    const loadWorker = async () => {
      while (nextIndex < count) {
        const index = nextIndex++;
        await loadFrame(index);
        scheduleFinderAdScrollFrame();
      }
    };
    void Promise.all(Array.from({ length: Math.min(4, count - 1) }, loadWorker))
      .then(() => scheduleFinderAdScrollFrame())
      .catch(error => console.warn("[VPN Finder] Some banner frames could not be loaded.", error));
  } catch (error) {
    finderAdFrameImages = null;
    finderAdFrameContext = null;
    finderAdFramesFailed = true;
    const video = banner.querySelector(".finder-ad-eyes-video");
    if (banner.classList.contains("is-expanded")) keepFinderAdVideoPlaying();
    else video?.pause();
    console.warn("[VPN Finder] Scroll-driven banner frames unavailable.", error);
  }
}let a collapsed banner silently fall back to autoplay: that looks like
    // scroll binding is working when it is not. Keep video playback for expanded mode only.
    const fallbackVideo = banner.querySelector(".finder-ad-eyes-video");
    if (banner.classList.contains("is-expanded")) keepFinderAdVideoPlaying();
    else fallbackVideo?.pause();
    console.warn("[VPN Finder] Scroll-driven banner frames unavailable.", error);
  }
}
updateCatalogSearchOnScroll();
initFinderAdScrollFrames();
window.addEventListener("scroll", () => {
  stabilizeCatalogSearchViewport();
  scheduleCatalogSearchUpdate();
  scheduleFinderAdScrollFrame();
}, { passive: true });
tg?.onEvent?.("viewportChanged", () => {
  stabilizeCatalogSearchViewport();
  scheduleFinderAdScrollFrame();
});
window.addEventListener("resize", scheduleFinderAdScrollFrame, { passive: true });
function submitCatalogSearch(value = search?.value || "") {
  if (!search) return;
  search.value = String(value).trim();
  state.query = search.value.toLowerCase();
  clearSearch?.classList.toggle("is-visible", search.value.length > 0);
  if (searchSuggestions) {
    searchSuggestions.hidden = true;
    searchSuggestions.innerHTML = "";
  }
  renderCatalog();
  // Submitting is an intentional navigation to results, not a keyboard
  // dismissal that should restore the pre-focus scroll position.
  if (searchFocusUnlockTimer) window.clearTimeout(searchFocusUnlockTimer);
  searchFocusUnlockTimer = null;
  searchViewportCorrectionReady = false;
  cancelCatalogSearchCorrection();
  searchFocusScrollY = null;
  document.documentElement.classList.remove("catalog-search-focus-lock");
  search.blur();
  haptic();
  // Wait for iOS/Telegram to finish closing the keyboard before measuring
  // the results position. This avoids a second, competing scroll correction.
  window.setTimeout(() => {
    const results = byId("provider-list");
    if (!results) return;
    const top = results.getBoundingClientRect().top + window.scrollY - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, 560);
}
search?.addEventListener("keydown", event => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  submitCatalogSearch();
});

// A downward swipe anywhere in the app dismisses the search keyboard.
// Listen on document (capture phase), not only on the input: iOS may retarget
// touch events while the native keyboard is open. Keep the query untouched.
let catalogSearchTouchStart = null;
document.addEventListener("touchstart", event => {
  if (document.activeElement !== search) {
    catalogSearchTouchStart = null;
    return;
  }
  const touch = event.touches?.[0];
  catalogSearchTouchStart = touch
    ? { x: touch.clientX, y: touch.clientY, time: performance.now() }
    : null;
}, { passive: true, capture: true });
document.addEventListener("touchend", event => {
  const start = catalogSearchTouchStart;
  catalogSearchTouchStart = null;
  const touch = event.changedTouches?.[0];
  if (!start || !touch || document.activeElement !== search) return;
  const deltaY = touch.clientY - start.y;
  const deltaX = Math.abs(touch.clientX - start.x);
  const duration = performance.now() - start.time;
  if (deltaY >= 45 && deltaY > deltaX * 1.15 && duration < 900) {
    search.blur();
  }
}, { passive: true, capture: true });
document.addEventListener("touchcancel", () => {
  catalogSearchTouchStart = null;
}, { passive: true, capture: true });
searchSuggestions?.addEventListener("click", event => {
  const button = event.target.closest("[data-suggestion]");
  if (!button || !search) return;
  submitCatalogSearch(button.dataset.suggestion);
});
clearSearch?.addEventListener("click", () => {
  search.value = "";
  state.query = "";
  clearSearch?.classList.remove("is-visible");
  if (searchSuggestions) searchSuggestions.hidden = true;
  renderCatalog();
  search.focus();
});

document.querySelectorAll(".filter-chip").forEach(chip => {
  chip.addEventListener("click", () => {
    state.filter = chip.dataset.filter;
    trackEvent("filter_change", { filter: state.filter });
    document.querySelectorAll(".filter-chip").forEach(item => item.classList.toggle("active", item === chip));
    haptic();
    renderCatalog();
  });
});

function normalizeSearchText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
const SEARCH_SYNONYMS = {
  "айфон": ["iphone", "ios"], "айфона": ["iphone", "ios"], "айфоне": ["iphone", "ios"],
  "iphone": ["ios"], "ios": ["iphone"],
  "айпад": ["ipad", "ios"], "ipad": ["ios"],
  "макбук": ["macbook", "macos", "mac"], "мак": ["mac", "macos"], "macbook": ["mac", "macos"],
  "андроид": ["android"], "виндовс": ["windows"], "винда": ["windows"],
  "безлимит": ["безлимитный", "unlimited"], "безлимитный": ["безлимит", "unlimited"],
  "пробник": ["пробный", "тест", "trial"], "триал": ["пробный", "тест", "trial"],
  "семья": ["семейный", "несколько", "устройств"], "семейный": ["семья", "несколько", "устройств"],
};
function searchServiceText(service) {
  const platforms = Array.isArray(service.platforms) ? service.platforms : [];
  const features = Array.isArray(service.features) ? service.features : [];
  const plans = service.plans == null ? "" : JSON.stringify(service.plans);
  const devices = Number(service.devices_limit || 0);
  const extra = [];
  if (devices >= 3) extra.push("семья семейный несколько устройств");
  if (Number(service.trial_days || 0) > 0) extra.push("бесплатный пробный период тест trial");
  if (/безлимит|unlimited/i.test(String(service.traffic_limit || ""))) extra.push("безлимит безлимитный");
  if (service.whitelist_support === true) extra.push("белые списки whitelist");
  return normalizeSearchText([
    service.name, service.description, ...features, ...platforms,
    service.traffic_limit, service.devices_limit, service.countries_count,
    service.min_price, service.min_price_rub, service.trial_days, plans, ...extra
  ].join(" "));
}
function queryMatchesService(query, service) {
  if (!query) return true;
  let remaining = query;
  const priceLimitMatch = remaining.match(/(?:до|не\s+дороже|максимум|меньше)\s*(\d{1,7})\s*(?:₽|руб(?:лей|ля|ль)?|р)?/i);
  if (priceLimitMatch) {
    const price = Number(service.min_price ?? service.min_price_rub);
    if (!Number.isFinite(price) || price > Number(priceLimitMatch[1])) return false;
    remaining = remaining.replace(priceLimitMatch[0], " ");
  }
  const terms = normalizeSearchText(remaining)
    .split(/\s+/)
    .filter(term => !["руб", "рубль", "рубля", "рублей", "р", "цена", "vpn", "для", "на", "и", "с", "по", "мне", "нужен", "нужна"].includes(term));
  if (!terms.length) return true;
  const haystack = searchServiceText(service);
  return terms.every(term => {
    const alternatives = [term, ...(SEARCH_SYNONYMS[term] || [])];
    return alternatives.some(value => haystack.includes(normalizeSearchText(value)));
  });
}
function serviceCatalogCategory(service) {
  const explicit = normalizeSearchText(service.category_slug || service.category || service.catalog_category || "");
  if (explicit) {
    if (/vpn|безопасност|приватност/.test(explicit)) return "vpn";
    if (/ai|ии|нейросет/.test(explicit)) return "ai";
    if (/tool|инструмент|автоматизац/.test(explicit)) return "tools";
    if (/media|медиа|видео|фото|контент/.test(explicit)) return "media";
    if (/finance|финанс|крипто/.test(explicit)) return "finance";
    if (/education|обуч|образован/.test(explicit)) return "learning";
    if (/shop|покуп|скидк/.test(explicit)) return "shopping";
    if (/game|игр|развлеч/.test(explicit)) return "games";
  }
  // Existing published records in vpn_services are VPN products.
  return "vpn";
}
function catalogKnownPrice(service) {
  const rubles = Number(service.min_price_rub);
  if (service.min_price_rub != null && Number.isFinite(rubles)) return rubles;
  const currency = String(service.price_currency || "RUB").toUpperCase();
  const amount = Number(service.min_price);
  return currency === "RUB" && service.min_price != null && Number.isFinite(amount) ? amount : null;
}
function visibleServices() {
  return state.services.filter(service => {
    if (!queryMatchesService(state.query, service)) return false;
    if (state.filter === "free") return false;
    if (state.catalogCategory !== "all" && serviceCatalogCategory(service) !== state.catalogCategory) return false;
    const knownPrice = catalogKnownPrice(service);
    if (state.catalogCostFilter === "free" && knownPrice !== 0) return false;
    if (state.catalogCostFilter === "paid" && (knownPrice == null || knownPrice <= 0)) return false;
    return true;
  });
}
function sortCatalogServices(services, sortKey = state.catalogSort) {
  if (sortKey === "recommended") return services;
  const indexed = services.map((service, index) => ({ service, index }));
  if (sortKey === "price-asc" || sortKey === "price-desc") {
    const direction = sortKey === "price-asc" ? 1 : -1;
    const priceOf = service => {
      const rubles = Number(service.min_price_rub);
      if (service.min_price_rub != null && Number.isFinite(rubles)) return rubles;
      const currency = String(service.price_currency || "RUB").toUpperCase();
      const amount = Number(service.min_price);
      return currency === "RUB" && service.min_price != null && Number.isFinite(amount) ? amount : null;
    };
    indexed.sort((a, b) => {
      const left = priceOf(a.service);
      const right = priceOf(b.service);
      if (left == null && right == null) return a.index - b.index;
      if (left == null) return 1;
      if (right == null) return -1;
      return (left - right) * direction || a.index - b.index;
    });
  } else if (sortKey === "newest") {
    const timestampOf = service => {
      const value = Date.parse(service.created_at || service.updated_at || service.data_checked_at || "");
      return Number.isFinite(value) ? value : 0;
    };
    indexed.sort((a, b) => timestampOf(b.service) - timestampOf(a.service) || a.index - b.index);
  } else if (sortKey === "name") {
    indexed.sort((a, b) => String(a.service.name || "").localeCompare(String(b.service.name || ""), appLocale()) || a.index - b.index);
  } else if (sortKey === "rating") {
    const rated = indexed.map(item => {
      const rating = state.ratings.get(item.service.id) || {};
      return { ...item, count: Math.max(0, Number(rating.count) || 0), average: Math.max(0, Number(rating.average) || 0) };
    });
    const ratedItems = rated.filter(item => item.count > 0);
    const globalAverage = ratedItems.length
      ? ratedItems.reduce((sum, item) => sum + item.average * item.count, 0) /
        ratedItems.reduce((sum, item) => sum + item.count, 0)
      : 0;
    const priorCount = 3;
    rated.sort((a, b) => {
      if (Boolean(a.count) !== Boolean(b.count)) return a.count ? -1 : 1;
      const scoreA = a.count ? (a.average * a.count + globalAverage * priorCount) / (a.count + priorCount) : 0;
      const scoreB = b.count ? (b.average * b.count + globalAverage * priorCount) / (b.count + priorCount) : 0;
      return scoreB - scoreA || b.count - a.count || a.index - b.index;
    });
    return rated.map(item => item.service);
  }
  return indexed.map(item => item.service);
}

const serviceAvatars = {
  "VPN-001": "https://cdn4.telesco.pe/file/j46QtYOOiQPQt2e5sJdYCqT9Y5rx9nvUsxV5Co1yk_3QMoIXgsbgPnifxh6wYahHCf3a0uPnSADmYRwrILknFOmpjLwpSrpldyD6AfJwWTS9vfJ_g_q91jj-geaVjGIwo8DXwE1b3Lco9jbNOOMddhXI-bJ_7MLqc2UGRtnd9DM-X8bujPG0OCrv5C4fLs9l2aMtVzRrf8mp7DU4KcSO0yrapLvn1X58KKjAAilZOFoT0RoKmhQh8BsQj3AFdV1M_csgQ4taBli6q7y1cPnlnYtcvGMgechq4OzAIb94UbuTBVNVIVQGxv-r24IQcutSm_DYInIrdRvDSyGnoUakoQ.jpg",
  "VPN-002": "https://cdn4.telesco.pe/file/GgTLUYjThmCR1JOoFP6l19y3J6tZj7AmfMVqf4eMU_oYOvHDECwWx_PS9PzoC7kErc_dn3RNrY_1_PeXLgOn1KLOjUto7Y-eRvt6yRUr0HDFtaL7FzZ2z745U-b302_p68XRpx9H6rcp1Z6nuRhmBSb7WXu3XDCxNdMSY4oGOecwnqIfSivQl8AnmxKfcTqtcNgVQkb93uNto3STW8RiDNo-1l-A_4D-SoN9NmHqI0zfynhhR-kbjVfkIa7MFCTzfGd9MwmKcKp429BDJhxOo7-Zro0PSdtPIg9JQncIzsoDNeTolyyBOSpF7os5UO-LcpVW8HtriXUKrlo_NQ2Nhg.jpg",
  "VPN-003": "https://cdn4.telesco.pe/file/K4rdDvH4jNZqSQ2BCFAEfI9tYhm1JuKlHDJSIqX-Pug7P1pbU2-euIbmb9t8grRl0mEueCf29Azt-8kC9re2nFcvVDzK_mmlRqFER8FU8IEVHymVirHTz4VRdQR8n0qqgL4c4I-kh6AakwX-DMWu_I8s9SB8u2KTULJw9qbMtF7mnV7NY6XeGj7NlQ2BBbZ2_xoU2NtLeGmDmZZPYWDfGN-mzqvagH06AteXdSLRgSaq1okT3U0-Z-AQCNjTuvmlxmIy5BKJhFvbcRrJMmC_DGVbb7dm_geyWc04-IgfCArfSsFT5an__mtrJDRb9_favTTJov2B1RSZCRWG95R63w.jpg",
  "VPN-004": "https://cdn4.telesco.pe/file/RwycPB0WAQtCY-ED4aJXcLqeKViuo_1wJumK66F8ISOKsLfS7sZSLNpT747zdT_6S4h9nCkIxPGYZGieDqIGqwLtl14quARW63Hdsbjf3qboTz3r_O4Q-8ifXmoWFuN-38UJhjQ0YVsKgNBls23h5wSm00lVJ3xnbjr7mO0l6t2fE2IwJNMoTPqAQMoWFInpAriERJWcI6b1UvF1wQCc7FgmJF3Z54Y3YWd_OhNZUU_PuvlcJhOGV9dOtuIZtK13KIZBeInXAEJ810LX1xpUNW1Ok04sCYVxt4rNJG8jMIBqjRxwDAYyUs04stjNnwJuQCKmdFHMzLuMIQvXNSc-Ag.jpg",
  "VPN-005": "https://play-lh.googleusercontent.com/RB7gAkVOOPNKZvn9erHnHpwcNNSEobIb3zPWUsok5giq3uD8_x0V5dhbfIjWNB2_7VW9nldW00v5bbgN0kRR2A",
  "VPN-006": "https://cdn4.telesco.pe/file/Yz5DqYRwYq1cSIEIv4ESx58v9jzTOVjRVH7rprSinl_gujJ9rJ-ojlII7fDezqMhq9TO5_ZtBHjGe0l0qZazFGBMw4nZOEC22BEGU9EtrUKfkKAJDL_VnSng4fg4VfBnO2F108ykGJOAbyPmhZiSaxd67hAYT9VdZU8a1sDKC9XmgIYWi5kM2Vb29NXDwJFAJz20i3ITySmBAV9FdfvdDjsKJojxrvNn7-IZgNcBW5WCQlda18PTelWCfDdTKHf28JqWhKfQsmGH59cacEhJaXXySZ9uHoMBNFimSYjHa_DOA9YumS11WYDUsnxxJ4fthmwoV1UNlApkG5Kg2deUHg.jpg",
  "VPN-007": "https://cdn4.telesco.pe/file/T5-2LHFeRt3_K1MGe8oNjzHp_F-1qNF5DjoF4zFXsPWdbfRuGTGXYpKXmCynAmAZGSYLwSloeoy8BiAeMw2ham5VLFNP8GI-C-e3nYXwono3Px1g79rPZybdzYg8JXH5dcJLtumheG1TTrT70srKMihcC8g7IcdYv7Kxk4GURXJavK2SWSv75vAuIQqg9Qs-qaX7wMkSUD_FhYaGmybREDtzCLF4k8klFnr0LcioRnceMKpm1Ij9PmFQSgw2GFwx6uaYYOV2a6-_lvG7p2srBUVaYYC5qL3PH54VRctBKFtlQ2eAj8I8y7mr_NYbYvF8lWyeNRgM7bSyjRkoIDJRDw.jpg",
  "VPN-008": "https://cdn4.telesco.pe/file/G8AyrXHSsWQ-KLq7L4B7HnffPHRAgbepl2AzgRPXkoKuyCzMjQ0GAVP2NfCoHuVTvHS0koqqcgvI4IBY2-mcde-Rj6EEOzjbyqDE9qD1dLX4DuEW1672zySb5wpanOS1mXYcnRjXkmVZy9SonuatMxdAzqzjKg5nkfPkwQjNJHGU31VnWHnxqyA-WKs-4U5EJzjev0tD4xWfluQbX3bhrKfX222dEwv75E5FxWdTBX0R6yKOJUk_gDey4qwcZaGwtKYfOkInkXtolmD2TM_soGbGMIFDY7CkmOZ-a125VEOgW7xWjGmvXNoO0XOcTYrH6KCLmaibvntMHUfRREwZBA.jpg",
  "VPN-009": "https://gotbot.cc/branding/apple-touch-icon.png?v=1",
  "VPN-010": "https://cdn1.telesco.pe/file/an8T7RztDFxWIPC1bUqihI9w0cR56kzCl0M3ei5nhWLqvY6jVzmf81ZXxYesBVfe-LBtNYYoo8QJv6MxkelFUoRucqRPtFdPuB_ER7t4AnWFuG_YyyOc1le6ewnT2A-tF-9FJ0Nvo1DT1oPxLzBvUN0Q2_j9Au6HDU4pII1_drJ4WaYh7YMQ5VkRrqMlKDRUMx4U2ZMBElx9dlMLIlyocYATg-BPJWJEzpoperOk_C9abbWKaj_MUUA0zFWhWidrXTgKzzdDSQmTxl_lG9JYcb3HfmDHIER1NjDgb0yd7LEE90viqtmsHKhegT6rWpyS62l-KtHXbjcKd4DuuQLIiA.jpg",
  "VPN-017": "https://cdn4.telesco.pe/file/S6lvx5Gr0od3nYlA8iBDOEOPWdUtSpnAgc775agY1EKqcGlVKH5v2rRKqwKH3Y0vwHpRHe8ZeiRWeOB5puVDNWR60JdTEWS9T3K_m4dRxjCzYPRoiiUlOO8-Rn_ELjzJ4Wo6bkrgnhqioJ2xOSc7y1adoamDJXqXQjkmSJI16_PwFotXgkEu2dSh8pJRx48iPE5phvfHsnGCFeuowcVxLRQJVQgjAmmK7ObmsfwL4z8Vy0glq9wSYqoE8jod7Ghtce71EPy__gF-3lADlDyQLJ-k3BDfyIYzpGtMcgyUODKu0m1RpJGun6fPHst4d1YXBdwOk8mMIEgOvtTlCmk2MA.jpg",
  "VPN-018": "https://cdn4.telesco.pe/file/RFwbkKLrTAMAQVZyU8HUOtZiK40QTr1nGq-wIIkc8ztbQ0YpowmR_BjeC-EzDXWg7K8oIhPRR5WNR9w39-QGBWf0VARj64hR93kslSjFaHaZOORcyeVqlzW2RdumULLfsZZYUSITrCJaP0Gj3UhC6Z9svRezEO4fzn63jJE8J9PXBoj44ChnS-re0DMfBLfv5_V2Qsz6lzCxL6aoEReMBn5fIV0id_c5Pc666FE2xUqD_0Mn6oak17RndvE3NFHCW2xL8ANIeQt7B5irWFzkwzOXj_cbHoEghBGiclcqqgxdxEI5fG9XonioSBBq0FHyq1R-JYJGY8nEMuA-LwBZtg.jpg",
  "VPN-019": "https://cdn4.telesco.pe/file/sFEHtiU25X6Grn__JJRDNLv6Ge0CMtddLC3621-OxjaF3hlcV29SOw-HkVxNZGje6F6NfQNc88PfRxE7TRoiU3M1BXA2l7h-hDJq2_uokEod-yDZs1jUU85uFMOqg8w03ikVTH4mo8nxXL1PXh4BwKjHrK7qf1Ci6LyMYc8f4Ser4U7DVbnPacHcmlByaWMy7dRv8_mfKx_B6A9CMAAKlk68c6c4_Ttg9RBdXmKFAB2z3nc_vqgb0BcOifwk8sMJ83YN8X6_qYeEuZ8an6URAswKkFfE0ZoPGUu8DmRFiV2mWR6DSJxS8824m3rLCa3rkQu5svv5zbIVv8KKvHeV7Q.jpg",
  "VPN-020": "https://cdn4.telesco.pe/file/JxblHdDBlS-Dv21ulf55VuATw7aenF7MiZM1_ZHZhWCw7isj_NHd-TGoMvMZAAj5kCnExFbc6EzhAfmAKH5QAdPePAVsyTYq0plt72tLtkDCQMA9Y737MzE9nUIRBeIdTSmIa8x6URtc1u7FPqfD4wB95uZLUpmrPoeN_JjrbZpYZ88lyAUzEnQkLKyVKlQcdJkB4zKaFEsTl-kb_io9q3niSpqolcvEeuqD3AgXdQxb2sOXbioSQN7VHnxAQPC4pY09lddMtM4SPdCCRui0jW8hmxGUEgXa2Xk6KtQAH1hy-8-Vlyj8A0LwrUtv9d3Z-YYeoD33kYpJiIG92ldNYw.jpg",
  "VPN-014": "https://cdn4.telesco.pe/file/Mq3__E3IpYaBtp30auVdicluM52X1iGGkwaK5KVQL2xS-UWAr1sSZTtfHz9WgF9qNRtCuv9NTQLmQHyk4RhpAzZ8LuYOmiU6hmBganVkH1ey4pwG0YALk6CaS5J5XeJ--yPgvVXDaPkzhKfiJgvA-XTHdsZ5MVelzHdJzJwoOkoInVmk5YPZqfOcnr7E1Np06zE25tXok3_6zxrfD2Bkj-sFStCJ_FNKqUt488ONL7mynTTHQrcvKPrncp6PwvR5x5oL8GUjV-o4D7zVubnh1TWZnaft25E-y0i3CBL3WfghpLML8HUT5ogGN2U1oON_51HlE_-1_LtfToEcdKNkug.jpg",
};
let avatarPreloadPromise = null;
const avatarPreloadedIds = new Set();
function preloadAvatarAssets() {
  if (avatarPreloadPromise) return avatarPreloadPromise;
  const assets = window.VPN_AVATAR_ASSETS && typeof window.VPN_AVATAR_ASSETS === "object"
    ? Object.entries(window.VPN_AVATAR_ASSETS)
    : [];
  const sources = [...assets, ["__default__", "./assets/avatars/default.svg"]];
  avatarPreloadPromise = Promise.all(sources.map(([id, url]) => new Promise(resolve => {
    const image = new Image();
    image.decoding = "async";
    image.fetchPriority = "low";
    image.onload = () => {
      const decoded = typeof image.decode === "function" ? image.decode().catch(() => {}) : Promise.resolve();
      decoded.then(() => {
        avatarPreloadedIds.add(id);
        resolve({ id, ok: true });
      });
    };
    image.onerror = () => resolve({ id, ok: false });
    image.src = url;
  }))).then(results => {
    window.VPN_AVATAR_FAILED = new Set(results.filter(result => !result.ok).map(result => result.id));
    return results.filter(result => result.ok).length;
  }).catch(() => {
    window.VPN_AVATAR_FAILED = new Set(["__default__"]);
    return 0;
  });
  return avatarPreloadPromise;
}

function serviceAvatar(service, className = "service-avatar", prioritize = false) {
  const localUrl = window.VPN_AVATAR_ASSETS?.[service.id] || "";
  const remoteUrl = /^https:\/\//i.test(String(service?.logo_url || "")) ? String(service.logo_url) : "";
  const defaultUrl = "./assets/avatars/default.svg";
  const url = localUrl && !window.VPN_AVATAR_FAILED?.has(service.id) ? localUrl : remoteUrl || defaultUrl;
  const isPreloaded = avatarPreloadedIds.has(service.id) || (!localUrl && !remoteUrl && avatarPreloadedIds.has("__default__"));
  const logoClass = service?.id === "gb-store" ? " website-logo-avatar" : "";
  return `<span class="${className}${logoClass} avatar-frame" aria-hidden="true">
    <img class="avatar-image${isPreloaded ? " is-loaded" : ""}" src="${esc(url)}" alt="" width="64" height="64"
      loading="eager" fetchpriority="${prioritize ? "high" : "low"}" decoding="async"
      onload="this.classList.add('is-loaded')"
      onerror="this.onerror=null;this.src='./assets/avatars/default.svg';this.classList.add('is-loaded')">
  </span>`;
}


function cleanCardText(value) {
  return String(value ?? "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/@[A-Za-z0-9_]{3,}/g, "")
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}
function serviceCardModel(service) {
  const isWebsite = service?.type_slug === "website";
  const price = servicePriceText(service);
  const devices = Number(service.devices_limit) || 0;
  const countries = Number(service.countries_count) || 0;
  const trialDays = service.trial_days == null ? null : Number(service.trial_days);
  const traffic = cleanCardText(service.traffic_limit || "");
  const description = cleanCardText(service.description || "");
  const plans = Array.isArray(service.plans) ? service.plans.map(plan => {
    if (typeof plan === "string") return cleanCardText(plan);
    if (!plan || typeof plan !== "object") return "";
    const amount = plan.price_rub ?? plan.price;
    const numericAmount = amount == null ? NaN : Number(amount);
    const currency = plan.price_rub !== undefined ? "₽" : cleanCardText(plan.currency || service.price_currency || "");
    const priceText = Number.isFinite(numericAmount) ? new Intl.NumberFormat(appLocale()).format(numericAmount) + (currency ? " " + currency : "") : "";
    const period = plan.duration_days ? plan.duration_days + (appLanguage === "zh" ? " 天" : appLanguage === "hi" ? " दिन" : appLanguage === "id" ? " hari" : appLanguage === "pt" ? " dias" : appLanguage === "vi" ? " ngày" : appLanguage === "uk" ? " дн." : appLanguage === "ar" ? " يوم" : appLanguage === "fa" ? " روز" : appLanguage === "es" ? " días" : appLanguage === "de" ? " Tage" : appLanguage === "ja" ? "日" : appLanguage === "en" ? " days" : " дн.") : plan.duration_months ? plan.duration_months + (appLanguage === "zh" ? " 个月" : appLanguage === "hi" ? " महीने" : appLanguage === "id" ? " bulan" : appLanguage === "pt" ? " meses" : appLanguage === "vi" ? " tháng" : appLanguage === "uk" ? " міс." : appLanguage === "ar" ? " شهر" : appLanguage === "fa" ? " ماه" : appLanguage === "es" ? " meses" : appLanguage === "de" ? " Monate" : appLanguage === "ja" ? "か月" : appLanguage === "en" ? " months" : " мес.") : cleanCardText(plan.period || "");
    return [cleanCardText(plan.name || ""), priceText, period].filter(Boolean).join(" · ");
  }).filter(Boolean).slice(0, 12) : [];
  const platforms = Array.isArray(service.platforms) ? service.platforms.map(cleanCardText).filter(Boolean) : [];
  const allFeatures = Array.isArray(service.features) ? service.features : [];
  const paymentPattern = /сбп|оплат|карт|visa|mastercard|мир|юmoney|юмани|крипт|usdt|ton|telegram stars|звезд|apple pay|google pay|paypal|перевод/i;
  const payments = allFeatures.filter(item => paymentPattern.test(String(item))).map(cleanCardText).filter(Boolean);
  const features = allFeatures.filter(item => !paymentPattern.test(String(item))).map(cleanCardText).filter(Boolean);
  const isGbStore = isWebsite && service?.id === "gb-store";
  if (isGbStore) {
    if (!features.includes("Выкуп лотов")) features.push("Выкуп лотов");
    payments.push("Баллами сервиса можно оплатить до 100% стоимости заказа. 1 балл = 1 ₽");
  }
  const websitePlans = isGbStore && !plans.length
    ? ["Стоимость зависит от выбранного лота. Цену устанавливает продавец."]
    : plans;
  const refundPolicy = isWebsite ? cleanCardText(service.refund_policy || "") : "";
  const whitelistSupport = typeof service.whitelist_support === "boolean" ? service.whitelist_support : null;
  const compactFacts = isWebsite
    ? [price == null ? "" : t("от ") + price, ...platforms.slice(0, 2)].filter(Boolean)
    : [
        price == null ? t("Тарифы в боте") : t("от ") + price,
        ...(devices ? [devices + t(" устр.")] : []),
        ...(countries ? [countries + t(" стран")] : [])
      ];
  const priceLabel = isWebsite
    ? (price == null ? "" : t("от ") + price)
    : (price == null ? t("Тарифы в боте") : t("от ") + price);
  return {
    id: String(service.id),
    name: displayServiceName(service),
    description,
    isWebsite,
    typeLabel: isWebsite ? t("Сайт") : t("VPN-сервис"),
    actionLabel: isWebsite ? t("Открыть") : t("Подключить"),
    price,
    priceLabel,
    devices,
    countries,
    trialDays,
    traffic,
    whitelistSupport,
    plans,
    platforms,
    payments,
    features,
    plans: websitePlans,
    refundPolicy,
    compactFacts,
    detailFacts: isWebsite ? [] : [
      ...(price ? [[t("Стоимость"), "от " + price]] : []),
      ...(devices ? [[t("Устройства"), devices]] : []),
      ...(countries ? [[t("Страны"), countries + "+"]] : []),
      ...(trialDays !== null ? [[t("Пробный период"), trialDays > 0 ? trialDays + " дн." : t("Нет")]] : []),
      ...(traffic ? [[t("Трафик"), traffic]] : []),
      ...(whitelistSupport !== null ? [[t("Обход белых списков"), whitelistSupport ? t("Поддерживается") : t("Не поддерживается")]] : [])
    ]
  };
}
function serviceWebsiteCharacteristicsMarkup(model, page = false) {
  const groups = [
    { label: t("Возможности"), items: model.features },
    { label: t("Способы оплаты"), items: model.payments },
    { label: t("Тарифы и цены"), items: model.plans },
    { label: t("Условия возврата"), items: model.refundPolicy ? [model.refundPolicy] : [], text: true }
  ].filter(group => group.items.length);
  if (!groups.length) return "";
  if (page) {
    return `<section class="service-page-section service-page-characteristics">
      <h2>${t("Характеристики")}</h2>
      <div class="service-page-characteristic-groups">${groups.map(group => `<div class="service-page-characteristic-group">
        <h3>${esc(group.label)}</h3>
        ${group.text
          ? `<p class="service-page-characteristic-policy">${esc(group.items.join(" "))}</p>`
          : `<div class="service-page-chips">${group.items.map(item => `<span>${esc(item)}</span>`).join("")}</div>`}
      </div>`).join("")}</div>
    </section>`;
  }
  return `<div class="service-detail-website-characteristics">
    <span class="service-detail-label">${t("Характеристики")}</span>
    ${groups.map(group => `<div class="service-detail-group">
      <span class="service-detail-label">${esc(group.label)}</span>
      ${group.text
        ? `<p class="service-detail-policy">${esc(group.items.join(" "))}</p>`
        : `<div class="service-detail-chips">${group.items.map(item => `<span>${esc(item)}</span>`).join("")}</div>`}
    </div>`).join("")}
  </div>`;
}
function serviceDetails(service, hideFavoriteAction = false) {
  const model = serviceCardModel(service);
  const favorite = state.favorites.has(model.id);
  const detailGroups = model.isWebsite ? [] : [
    [t("Тарифы"), model.plans],
    [t("Платформы"), model.platforms],
    [t("Оплата"), model.payments],
    [t("Возможности"), model.features]
  ].filter(([,items]) => items.length);
  const characteristicsMarkup = model.isWebsite
    ? serviceWebsiteCharacteristicsMarkup(model)
    : (model.detailFacts.length ? `<div class="service-detail-facts">${model.detailFacts.map(([label,value]) => `<div class="service-detail-fact"><span>${esc(cleanCardText(label))}</span><strong>${esc(cleanCardText(value))}</strong></div>`).join("")}</div>` : "");
  return `<div class="service-detail-panel">
    <div class="service-detail-rating">${ratingMarkup(model.id)}</div>
    ${hideFavoriteAction ? "" : `<div class="service-detail-actions"><button class="service-detail-favorite ${favorite ? "is-favorite" : ""}" type="button" data-action="favorite-detail" data-id="${esc(model.id)}" aria-label="${favorite ? t("Убрать") : t("Избранное")}" aria-pressed="${favorite}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 5.1-8.8 11-8.8 11s-8.8-5.9-8.8-11A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z"></path></svg></button></div>`}
    ${model.description ? `<p class="service-detail-description">${esc(model.description)}</p>` : ""}
    ${characteristicsMarkup}
    ${detailGroups.map(([label,items]) => `<div class="service-detail-group"><span class="service-detail-label">${label}</span><div class="service-detail-chips">${items.map(item => `<span>${esc(item)}</span>`).join("")}</div></div>`).join("")}
    <button class="connect-button service-detail-connect" type="button" data-action="connect" data-id="${esc(model.id)}">${model.actionLabel}</button>
    ${serviceReviewsMarkup(model.id)}
  </div>`;
}

let reviewModerationLoading = false;
function renderReviewModeration(reviews) {
  const root=byId("review-moderation-dashboard");
  if(!root)return;
  const items=Array.isArray(reviews)?reviews:[];
  const pending=items.filter(x=>x.pending_review_status==="pending"&&x.pending_review_text);
  const published=items.filter(x=>x.review_text);
  const card=item=>{
    const textValue=item.pending_review_text||item.review_text||"";
    const rating=Number(item.pending_review_rating||item.rating||0);
    const date=item.pending_review_created_at||item.review_created_at||item.review_updated_at;
    const dateLabel=date?new Intl.DateTimeFormat(appDateLocale(),{dateStyle:"medium",timeStyle:"short"}).format(new Date(date)):"";
    return `<article class="review-moderation-card" data-moderation-review="${Number(item.id)}">
      <div class="review-moderation-meta"><strong>${esc(item.service_name||item.service_id)}</strong><span>${esc(item.author_name||"Пользователь")}${item.username?" · @"+esc(item.username):""}</span><time>${esc(dateLabel)}</time></div>
      <div class="review-moderation-rating">${ratingStarsMarkup(rating)}<span>${rating}/5</span></div>
      ${item.pending_review_text?'<span class="review-moderation-status is-pending">На проверке</span>':'<span class="review-moderation-status">Опубликован</span>'}
      ${item.pending_review_text&&item.review_text?'<p class="review-moderation-previous">Текущая публикация: '+esc(item.review_text)+'</p>':""}
      <p class="review-moderation-text">${esc(textValue)}</p>
      <div class="review-moderation-editor" hidden>
        <textarea data-moderation-edit-text maxlength="1000" rows="4">${esc(textValue)}</textarea>
        <select data-moderation-edit-rating aria-label="Оценка">${[1,2,3,4,5].map(n=>'<option value="'+n+'" '+(n===rating?'selected':'')+'>'+n+' / 5</option>').join("")}</select>
        <button type="button" data-action="moderation-edit-save" data-id="${esc(item.service_id)}">Сохранить правки</button>
      </div>
      <div class="review-moderation-actions">
        ${item.pending_review_text?'<button type="button" data-action="moderation-approve" data-id="'+esc(item.service_id)+'">Одобрить</button><button type="button" data-action="moderation-reject" data-id="'+esc(item.service_id)+'">Отклонить</button>':""}
        <button type="button" data-action="moderation-edit-open" data-id="${esc(item.service_id)}">Исправить</button>
        <button type="button" data-action="moderation-delete" data-id="${esc(item.service_id)}">Удалить</button>
      </div>
    </article>`;
  };
  root.innerHTML=`<div class="review-moderation-tabs"><button type="button" data-moderation-tab="pending" class="is-active">На проверке · ${pending.length}</button><button type="button" data-moderation-tab="published">Опубликованные · ${published.length}</button></div>
    <div class="review-moderation-list" data-moderation-panel="pending">${pending.length?pending.map(card).join(""):'<p class="review-moderation-empty">Нет отзывов на проверке</p>'}</div>
    <div class="review-moderation-list" data-moderation-panel="published" hidden>${published.length?published.map(card).join(""):'<p class="review-moderation-empty">Пока нет опубликованных отзывов</p>'}</div>`;
  const badge=document.querySelector(".review-pending-badge");
  if(badge){badge.textContent=String(pending.length);badge.hidden=!pending.length;}
  if(!root.dataset.bound){
    root.dataset.bound="true";
    root.addEventListener("click",event=>{
      const tab=event.target.closest("[data-moderation-tab]");
      if(!tab)return;
      root.querySelectorAll("[data-moderation-tab]").forEach(b=>b.classList.toggle("is-active",b===tab));
      root.querySelectorAll("[data-moderation-panel]").forEach(panel=>panel.hidden=panel.dataset.moderationPanel!==tab.dataset.moderationTab);
    });
  }
}
async function loadReviewModeration() {
  const root=byId("review-moderation-dashboard");
  if(!root||reviewModerationLoading)return;
  if(Number(tg?.initDataUnsafe?.user?.id||0)!==ANALYTICS_OWNER_TELEGRAM_ID){root.textContent=t("Нет доступа.");return;}
  if(!tg?.initData){root.textContent=t("Откройте приложение в Telegram.");return;}
  reviewModerationLoading=true;root.classList.add("is-loading");
  try{
    const response=await fetch(SERVICE_RATINGS_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"admin_list",initData:tg.initData})});
    const result=await response.json().catch(()=>null);
    if(!response.ok||!result?.ok)throw new Error(result?.error||"Moderation load failed");
    renderReviewModeration(result.reviews||[]);
  }catch(_){root.textContent=t("Не удалось загрузить отзывы.");}
  finally{root.classList.remove("is-loading");reviewModerationLoading=false;}
}

function ratingStarSvg(extraClass = "") {
  return `<svg class="rating-star-svg ${extraClass}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8c.42 0 .8.25.98.63l2.27 4.6 5.08.74c.42.06.77.35.91.75.13.4.02.84-.28 1.14l-3.68 3.59.87 5.07c.07.42-.1.83-.45 1.08-.35.25-.8.28-1.18.08L12 18.08l-4.54 2.39c-.38.2-.83.17-1.18-.08-.35-.25-.52-.66-.45-1.08l.87-5.07-3.68-3.59c-.3-.3-.41-.74-.28-1.14.14-.4.49-.69.91-.75l5.08-.74 2.27-4.6c.18-.38.56-.63.98-.63Z"/></svg>`;
}
function ratingStarsMarkup(value, interactive = false) {
  return [1,2,3,4,5].map(n => interactive
    ? `<button class="review-star-choice ${value >= n ? "is-selected" : ""}" type="button" data-action="review-rating-choice" data-rating="${n}" aria-label="${t("Поставить оценку")} ${n}">${ratingStarSvg()}</button>`
    : `<span class="service-rating-static-star ${value >= n - 0.35 ? "is-filled" : ""}">${ratingStarSvg()}</span>`
  ).join("");
}
function ratingMarkup(serviceId) {
  const rating = state.ratings.get(serviceId) || {};
  const average = Number(rating.average) || 0;
  const count = Math.max(0, Number(rating.count) || 0);
  const countLabel = appLanguage === "zh" ? count + " 条评分" : appLanguage === "hi" ? count + " रेटिंग" : appLanguage === "id" ? count + " penilaian" : appLanguage === "pt" ? count + " avaliações" : appLanguage === "vi" ? count + " đánh giá" : appLanguage === "uk" ? count + " оцінок" : appLanguage === "ar" ? count + " تقييم" : appLanguage === "fa" ? count + " امتیاز" : appLanguage === "es" ? count + " valoraciones" : appLanguage === "de" ? count + " Bewertungen" : appLanguage === "ja" ? count + " 件の評価" : appLanguage === "en"
    ? (count === 1 ? "1 rating" : count + " ratings")
    : count + " " + (count % 10 === 1 && count % 100 !== 11 ? "оценка" : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? "оценки" : "оценок");
  const shown = count ? (Math.round(average * 10) / 10).toLocaleString(appLocale()) : "—";
  return `<div class="service-rating-inline" data-rating-service="${esc(serviceId)}" aria-label="${t("Рейтинг")} ${shown}">
    <span class="service-rating-count">${count ? countLabel : t("Пока нет оценок")}</span>
    <strong class="service-rating-average">${shown}</strong>
    <div class="service-rating-stars" aria-hidden="true">${ratingStarsMarkup(average)}</div>
  </div>`;
}
function reviewsContentMarkup(serviceId) {
  const reviews = state.reviews.get(serviceId) || [];
  if (!reviews.length) return `<p class="service-reviews-empty">${t("Пока нет отзывов. Будьте первым.")}</p>`;
  return reviews.slice(0,20).map(review => {
    const date = review.created_at ? new Date(review.created_at) : null;
    const dateLabel = date && Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat(appDateLocale(), {day:"numeric",month:"short",year:"numeric"}).format(date)
      : "";
    return `<article class="service-review-item">
      <div class="service-review-top">
        <strong class="service-review-author">${esc(review.name || t("Пользователь"))}</strong>
        <time class="service-review-date">${esc(dateLabel)}</time>
      </div>
      <div class="service-review-stars" aria-label="${esc(review.rating)} ${t("из 5")}">${ratingStarsMarkup(Number(review.rating) || 0)}</div>
      <p>${esc(review.text || "")}</p>
      ${review.is_mine ? `<div class="service-review-owner-actions"><button class="service-review-edit" type="button" data-action="open-review-composer" data-id="${esc(serviceId)}">${t("Изменить отзыв")}</button><button class="service-review-delete" type="button" data-action="delete-own-review" data-id="${esc(serviceId)}">${t("Удалить")}</button></div>` : ""}
    </article>`;
  }).join("");
}
function serviceReviewsMarkup(serviceId, page = false) {
  const reviews = state.reviews.get(serviceId) || [];
  const existing = state.myReviews.get(serviceId) || null;
  const currentRating = Number(existing?.rating || state.ratings.get(serviceId)?.my_rating || 0);
  return `<section class="service-reviews-section ${page ? "service-page-section" : ""}" data-reviews-service="${esc(serviceId)}">
    <div class="service-reviews-heading"><h3>${t("Отзывы")}</h3><span>${reviews.length}</span></div>
    <div class="service-review-own-status" data-review-own-status></div>
    <button class="service-reviews-write" type="button" data-action="open-review-composer" data-id="${esc(serviceId)}">${existing ? t("Изменить отзыв") : t("Написать отзыв")}</button>
    <div class="service-review-composer" data-review-composer data-service-id="${esc(serviceId)}" data-selected-rating="${currentRating}" hidden>
      <h4>${existing ? t("Редактировать отзыв") : t("Оцените сервис")}</h4>
      <div class="service-review-rating-choices">${ratingStarsMarkup(currentRating,true)}</div>
      <label class="service-review-text-label" for="service-review-text-${esc(serviceId)}">${t("Ваш отзыв")}</label>
      <textarea id="service-review-text-${esc(serviceId)}" class="service-review-textarea" maxlength="1000" placeholder="${t("Расскажите о скорости, стабильности и удобстве сервиса")}" rows="5">${esc(existing?.text || "")}</textarea>
      <div class="service-review-footer">
        <button type="button" class="service-review-submit" data-action="submit-review" data-id="${esc(serviceId)}" ${state.ratingPending.has(serviceId) ? "disabled" : ""}>${t("Опубликовать")}</button>
      </div>
    </div>
    <div class="service-reviews-list">${reviewsContentMarkup(serviceId)}</div>
  </section>`;
}
function refreshReviewsInPlace() {
  document.querySelectorAll("[data-reviews-service]").forEach(section => {
    const id = section.dataset.reviewsService;
    if (!id) return;
    const headingCount = section.querySelector(".service-reviews-heading span");
    if (headingCount) headingCount.textContent = String((state.reviews.get(id) || []).length);
    const list = section.querySelector(".service-reviews-list");
    if (list) list.innerHTML = reviewsContentMarkup(id);
    const myReview = state.myReviews.get(id) || null;
    const write = section.querySelector(".service-reviews-write");
    if (write) write.textContent = myReview ? t("Изменить отзыв") : t("Написать отзыв");
    const ownStatus = section.querySelector("[data-review-own-status]");
    if (ownStatus) ownStatus.innerHTML = myReview?.moderation_status === "pending"
      ? `<span>${t("Отзыв ожидает проверки")}</span><button class="service-review-delete" type="button" data-action="delete-own-review" data-id="${esc(id)}">${t("Удалить отзыв")}</button>`
      : myReview?.moderation_status === "rejected"
        ? `<span>${t(myReview.has_published_review ? "Новая версия отзыва не прошла проверку. Опубликованная версия сохранена." : "Отзыв не прошёл модерацию. Вы можете отправить новую версию.")}</span>`
        : "";
    const composer = section.querySelector("[data-review-composer]");
    if (composer) {
      const rating = Number(myReview?.rating || state.ratings.get(id)?.my_rating || 0);
      composer.dataset.selectedRating = String(rating);
      composer.querySelectorAll(".review-star-choice").forEach(star => {
        star.classList.toggle("is-selected", Number(star.dataset.rating) <= rating);
      });
      const textarea = composer.querySelector(".service-review-textarea");
      if (textarea) textarea.value = myReview?.text || "";
      const heading = composer.querySelector("h4");
      if (heading) heading.textContent = myReview ? t("Редактировать отзыв") : t("Оцените сервис");
    }
  });
}

function refreshRatingBadgesInPlace() {
  document.querySelectorAll(".service-rating-inline").forEach(current => {
    const serviceId = current.dataset.ratingService;
    if (!serviceId) return;
    const rating = state.ratings.get(serviceId) || {};
    const average = Number(rating.average) || 0;
    const count = Math.max(0, Number(rating.count) || 0);
    const shown = count ? (Math.round(average * 10) / 10).toLocaleString(appLocale()) : "—";
    const countLabel = appLanguage === "zh" ? count + " 条评分" : appLanguage === "hi" ? count + " रेटिंग" : appLanguage === "id" ? count + " penilaian" : appLanguage === "pt" ? count + " avaliações" : appLanguage === "vi" ? count + " đánh giá" : appLanguage === "uk" ? count + " оцінок" : appLanguage === "ar" ? count + " تقييم" : appLanguage === "fa" ? count + " امتیاز" : appLanguage === "es" ? count + " valoraciones" : appLanguage === "de" ? count + " Bewertungen" : appLanguage === "ja" ? count + " 件の評価" : appLanguage === "en"
      ? (count === 1 ? "1 rating" : count + " ratings")
      : count + " " + (count % 10 === 1 && count % 100 !== 11 ? "оценка" : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? "оценки" : "оценок");
    const averageNode = current.querySelector(".service-rating-average");
    const countNode = current.querySelector(".service-rating-count");
    if (averageNode) averageNode.textContent = shown;
    if (countNode) countNode.textContent = count ? countLabel : t("Пока нет оценок");
    const starsNode = current.querySelector(".service-rating-stars");
    if (starsNode) starsNode.innerHTML = ratingStarsMarkup(average);
    const button = current.querySelector(".service-rating-open");
    if (button) button.disabled = state.ratingPending.has(serviceId);
  });
}
async function loadServiceRatings() {
  if (!tg?.initData || !state.services.length) return;
  try {
    await syncTelegramProfile();
    if (!profileReady) return;
    const response = await fetch(SERVICE_RATINGS_URL, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "list", initData: tg.initData, service_ids: state.services.map(service => service.id) })
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) return;
    state.ratings = new Map((result.ratings || []).map(item => [item.service_id, item]));
    const grouped = new Map();
    (result.reviews || []).forEach(review => {
      if (!grouped.has(review.service_id)) grouped.set(review.service_id, []);
      grouped.get(review.service_id).push(review);
    });
    state.reviews = grouped;
    state.myReviews = new Map((result.my_reviews || []).map(item => [item.service_id, item]));
    refreshRatingBadgesInPlace();
    refreshReviewsInPlace();
    if (state.catalogExpanded && state.catalogSort === "rating" && !state.query) renderCatalog();
  } catch (_) { /* Ratings and reviews must never interrupt catalog loading. */ }
}
async function saveServiceRating(serviceId, value) {
  return saveServiceReview(serviceId, value, "");
}
async function saveServiceReview(serviceId, value, reviewText) {
  if (!tg?.initData || state.ratingPending.has(serviceId)) return;
  state.ratingPending.add(serviceId);
  refreshRatingBadgesInPlace();
  try {
    await syncTelegramProfile();
    if (!profileReady) throw new Error("Profile unavailable");
    const text = String(reviewText || "").trim();
    const action = text ? "review" : "vote";
    const response = await fetch(SERVICE_RATINGS_URL, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action, initData: tg.initData, service_id: serviceId, rating: value,
        ...(text ? {review_text:text} : {})
      })
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok || !result.rating) throw new Error(result?.error || "Review save failed");
    state.ratings.set(serviceId, result.rating);
    document.querySelectorAll(`[data-review-composer][data-service-id="${CSS.escape(serviceId)}"]`).forEach(composer => {
      composer.querySelector(".service-review-textarea")?.blur();
      composer.hidden = true;
    });
    document.body.classList.remove("review-keyboard-open");
    await loadServiceRatings();
    if (action === "review") { try { tg?.showAlert?.(t("Отзыв отправлен на модерацию. Он появится после проверки.")); } catch (_) {} }
    haptic();
  } catch (error) {
    const message = error?.message?.includes("3 to 1000")
      ? t("Отзыв должен содержать от 3 до 1000 символов.")
      : t("Не удалось сохранить отзыв. Попробуйте ещё раз.");
    try { tg?.showAlert?.(message); } catch (_) {}
  } finally {
    state.ratingPending.delete(serviceId);
    refreshRatingBadgesInPlace();
    refreshReviewsInPlace();
  }
}
function serviceAvatarWithRating(service, index = 0, interactive = true) {
  return `<span class="service-avatar-rating-stack favorites-rating-stack">${serviceAvatar(service, "service-avatar", index < 4)}${ratingMarkup(service.id, interactive)}</span>`;
}
function serviceMetaMarkup(service, className) {
  const updatedAt = service?.updated_at ? new Date(service.updated_at) : null;
  const updatedLabel = updatedAt && Number.isFinite(updatedAt.getTime())
    ? new Intl.DateTimeFormat(appDateLocale(), {
        timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric"
      }).format(updatedAt)
    : "—";
  let checkStatus = "Не проверено";
  if (service?.data_checked_at) {
    const checkedDay = String(service.data_checked_at).slice(0, 10);
    const checkedAt = new Date(checkedDay + "T12:00:00Z");
    const updatedDay = updatedAt && Number.isFinite(updatedAt.getTime())
      ? new Intl.DateTimeFormat("en-CA", {
          timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit"
        }).format(updatedAt)
      : "";
    if (Number.isFinite(checkedAt.getTime())) {
      const ageDays = Math.floor((Date.now() - checkedAt.getTime()) / 86400000);
      checkStatus = ageDays <= 30 && (!updatedDay || updatedDay <= checkedDay)
        ? "Проверено"
        : "Нужна проверка";
    }
  }
  return `<span class="${className}"><span>${t("Обновлено")} ${esc(updatedLabel)}</span><span class="${className}-status">${t(checkStatus)}</span></span>`;
}
function serviceMiniCard(service, index = 0) {
  const model = serviceCardModel(service);
  const id = esc(model.id);
  const expanded = state.expandedServiceId === model.id;
  const favorite = state.favorites.has(model.id);
  const updatedAt = service?.updated_at ? new Date(service.updated_at) : null;
  const updatedLabel = updatedAt && Number.isFinite(updatedAt.getTime())
    ? new Intl.DateTimeFormat(appDateLocale(), {
        timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric"
      }).format(updatedAt)
    : "";
  const priceMarkup = model.isWebsite
    ? (model.priceLabel ? `<span class="service-mini-price">${esc(model.priceLabel)}</span>` : "")
    : (model.price == null
        ? `<span class="service-mini-price">${t("Тарифы в боте")}</span>`
        : `<span class="service-mini-price">${t("От ")}${esc(model.price)}</span>`);
  return `<article class="service-list-card ${expanded ? "expanded" : ""}" data-service-id="${id}">
    <div class="service-mini-card" role="button" tabindex="0" data-action="open-service" data-id="${id}">
      ${serviceAvatar(service, "service-avatar", index < 4)}
      <span class="service-mini-copy">
        <span class="service-mini-title-row"><span class="service-mini-name">${esc(model.name)}</span></span>
        ${model.description ? `<span class="service-mini-subtitle">${esc(model.description)}</span>` : ""}
        ${priceMarkup ? `<span class="service-mini-meta">${priceMarkup}</span>` : ""}
      </span>
    </div>
    <div class="service-mini-actions">
      <button class="service-mini-open-pill" type="button" data-action="open-service" data-id="${id}" aria-label="${t("Открыть")} ${esc(model.name)}">${t("Открыть")}</button>
      
    </div>
    ${expanded ? serviceDetails(service, true) : ""}
  </article>`;
}
function serviceFeaturedItem(service) {
  const model = serviceCardModel(service);
  return `<div class="popular-service" data-featured-service="${esc(model.id)}">
    <button class="popular-service-open" type="button" data-action="open-service" data-id="${esc(model.id)}" aria-label="${esc(model.name)}">
      ${serviceAvatar(service, "popular-avatar", true)}<span>${esc(model.name)}</span>
    </button>
  </div>`;
}
function serviceCard(service, context = "catalog") {
  const model = serviceCardModel(service);
  const id = esc(model.id);
  const favorite = state.favorites.has(model.id);
  const compared = state.compare.has(model.id);
  const price = model.priceLabel || model.typeLabel;
  const details = model.compactFacts.slice(1);
  const expanded = false;
  return `<article class="vpn-card ${expanded ? "expanded" : ""}" data-service="${id}" ${context === "favorites" ? `data-action="open-service" data-id="${id}"` : ""}>
    <div class="vpn-card-top">
      ${context === "favorites" ? serviceAvatarWithRating(service, state.services.indexOf(service)) : serviceAvatar(service, "service-avatar", state.services.indexOf(service) < 4)}
      <div class="service-title"><h3>${esc(model.name)}</h3><div class="service-price">${price}</div></div>
      ${context === "catalog" ? `<div class="card-tools">
        <button class="round-action ${favorite ? "selected" : ""}" type="button" data-action="favorite" data-id="${id}" aria-label="${t("Избранное")}" aria-pressed="${favorite}">
          <svg viewBox="0 0 24 24"><path d="M20.8 8.8c0 5.1-8.8 10.2-8.8 10.2S3.2 13.9 3.2 8.8A4.5 4.5 0 0 1 12 6.5a4.5 4.5 0 0 1 8.8 2.3Z"></path></svg>
        </button>
        <button class="round-action ${compared ? "selected" : ""}" type="button" data-action="compare" data-id="${id}" aria-label="${t("Сравнить")}" aria-pressed="${compared}">
          <svg viewBox="0 0 24 24"><path d="M5 7h14M5 17h14M9 3 5 7l4 4M15 13l4 4-4 4"></path></svg>
        </button>
      </div>` : context === "favorites" ? `<button class="round-action favorites-favorite-action selected" type="button" data-action="favorite" data-id="${id}" aria-label="${t("Избранное")}" aria-pressed="true">
        <svg viewBox="0 0 24 24"><path d="M20.8 8.8c0 5.1-8.8 10.2-8.8 10.2S3.2 13.9 3.2 8.8A4.5 4.5 0 0 1 12 6.5a4.5 4.5 0 0 1 8.8 2.3Z"></path></svg>
      </button>` : ""}
    </div>
    ${details.length ? `<div class="vpn-tags">${details.map(item => `<span class="vpn-tag">${esc(item)}</span>`).join("")}</div>` : ""}
    ${context === "favorites" ? (!expanded ? `<div class="vpn-card-bottom favorites-card-actions">
      <button class="connect-button" type="button" data-action="connect" data-id="${id}">${model.actionLabel}</button>
    </div>` : "") : `<div class="vpn-card-bottom">
      <button class="connect-button" type="button" data-action="connect" data-id="${id}">${model.actionLabel}</button>
      ${context === "compare" ? `<button class="remove-button" type="button" data-action="remove-${context}" data-id="${id}">${t("Убрать")}</button>` : ""}
    </div>`}
    ${expanded ? serviceDetails(service, true) + `` : ""}
  </article>`;
}
function renderServiceDetail(service) {
  if (!service) return;
  activeServiceDetailId = String(service.id);
  const model = serviceCardModel(service);
  const root = byId("service-detail-content");
  if (!root) return;
  const favorite = state.favorites.has(model.id);
  const index = state.services.indexOf(service);
  const favoriteIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 5.1-8.8 11-8.8 11s-8.8-5.9-8.8-11A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z"></path></svg>';
  const detailGroups = model.isWebsite ? [] : [
    [t("Тарифы"), model.plans],
    [t("Платформы"), model.platforms],
    [t("Оплата"), model.payments],
    [t("Возможности"), model.features]
  ].filter(([,items]) => items.length);
  const websiteCharacteristics = model.isWebsite
    ? serviceWebsiteCharacteristicsMarkup(model, true)
    : "";

  root.innerHTML = `
    <header class="service-page-hero">
      <div class="service-page-avatar">${serviceAvatar(service, "service-avatar", index < 4)}${ratingMarkup(model.id)}</div>
      <div class="service-page-heading">
        <div class="service-page-title-row">
          <h1>${esc(model.name)}</h1>
          <button class="service-page-favorite ${favorite ? "is-favorite" : ""}" type="button" data-action="favorite-detail" data-id="${esc(model.id)}" aria-label="${favorite ? t("Убрать") : t("Избранное")}" aria-pressed="${favorite}">${favoriteIcon}</button>
        </div>
        <p>${model.typeLabel}${model.priceLabel ? " · " + esc(model.priceLabel) : ""}</p>${serviceMetaMarkup(service, "service-page-meta")}
              <button class="connect-button service-page-connect service-page-connect-top" type="button" data-action="connect" data-id="${esc(model.id)}">${model.actionLabel}</button>
      </div>
    </header>
    ${model.description ? `<section class="service-page-section service-page-about"><h2>${t("О сервисе")}</h2><p>${esc(model.description)}</p></section>` : ""}
    ${model.isWebsite ? websiteCharacteristics : (model.detailFacts.length ? `<section class="service-page-section"><h2>${t("Характеристики")}</h2><div class="service-page-facts">${model.detailFacts.map(([label,value]) => `<div class="service-page-fact"><span>${esc(cleanCardText(label))}</span><strong>${esc(cleanCardText(value))}</strong></div>`).join("")}</div></section>` : "")}
    ${detailGroups.map(([label,items]) => `<section class="service-page-section"><h2>${label}</h2><div class="service-page-chips">${items.map(item => `<span>${esc(item)}</span>`).join("")}</div></section>`).join("")}
    ${serviceReviewsMarkup(model.id, true)}
  `;
  trackEvent("service_view", { source: "service_detail" }, service.id);
}
function scrollWindowInstantly(top) {
  const root = document.documentElement;
  const body = document.body;
  const previousRootBehavior = root.style.scrollBehavior;
  const previousBodyBehavior = body.style.scrollBehavior;
  const target = Math.max(0, Number(top) || 0);
  root.style.scrollBehavior = "auto";
  body.style.scrollBehavior = "auto";
  window.scrollTo({ left: 0, top: target, behavior: "instant" });
  requestAnimationFrame(() => {
    window.scrollTo({ left: 0, top: target, behavior: "instant" });
    requestAnimationFrame(() => {
      root.style.scrollBehavior = previousRootBehavior;
      body.style.scrollBehavior = previousBodyBehavior;
    });
  });
}
function goBackFromServiceDetail() {
  const target = screenNavigationHistory.pop() || "catalog";
  // Restore before revealing the destination so it never appears at the top first.
  scrollWindowInstantly(serviceDetailReturnScrollTop);
  showScreen(target, null, true);
}
function renderSecondaryCatalogBlocks(visible = true, onlyType = null) {
  const category = state.catalogCategory;
  [
    { type: "channel", section: "catalog-channels", content: "catalog-channels-content", results: "catalog-channels-results", toggle: "toggle-catalog-channels", sort: "catalog-channels-sort" },
    { type: "bot", section: "catalog-bots", content: "catalog-bots-content", results: "catalog-bots-results", toggle: "toggle-catalog-bots", sort: "catalog-bots-sort" },
    { type: "app", section: "catalog-apps", content: "catalog-apps-content", results: "catalog-apps-results", toggle: "toggle-catalog-apps", sort: "catalog-apps-sort" },
    { type: "website", section: "catalog-websites", content: "catalog-websites-content", results: "catalog-websites-results", toggle: "toggle-catalog-websites", sort: "catalog-websites-sort" }
  ].forEach(config => {
    const requestedType = ({ channels: "channel", bots: "bot", apps: "app", websites: "website" })[onlyType] || onlyType;
    if (onlyType && config.type !== requestedType) return;
    const section = byId(config.section);
    const content = byId(config.content);
    const results = byId(config.results);
    const toggle = byId(config.toggle);
    const select = byId(config.sort);
    if (!section || !content || !results) return;
    section.hidden = !visible;
    if (!visible) return;

    const allOfType = state.services.filter(service =>
      service.type_slug === config.type &&
      (category === "all" || serviceCatalogCategory(service) === category)
    );
    if (!allOfType.length) {
      // Keep empty catalogue sections available without inventing directory entries.
      const hasPlaceholderBlock = ["channel", "app", "website"].includes(config.type);
      section.hidden = !hasPlaceholderBlock;
      if (hasPlaceholderBlock) {
        const expanded = content.dataset.expanded === "true";
        results.innerHTML = '<div class="popular-card catalog-secondary-card"><div class="popular-grid">' +
          '<span class="catalog-empty-avatar"></span>'.repeat(4) +
          '</div></div>';
        if (toggle) {
          toggle.hidden = false;
          toggle.textContent = t(expanded ? "Свернуть" : "Раскрыть");
          toggle.setAttribute("aria-expanded", String(expanded));
        }
        const sortRow = content.querySelector(".catalog-secondary-sort");
        if (sortRow) sortRow.hidden = !expanded;
      } else {
        if (toggle) toggle.hidden = true;
        const sortRow = content.querySelector(".catalog-secondary-sort");
        if (sortRow) sortRow.hidden = true;
      }
      return;
    }
    const categoryKey = category === "all" ? null : category;
    const ids = categoryKey
      ? (state.catalogPopularity.featured_by_category_type?.[`${categoryKey}:${config.type}`] || [])
      : (state.catalogPopularity.featured_by_type?.[config.type] || []);
    const ranked = ids.map(id => allOfType.find(service => service.id === id)).filter(Boolean);
    const popular = ranked.length ? ranked : allOfType.slice(0, 4);
    const expanded = content.dataset.expanded === "true";
    const sortKey = select && CATALOG_SORT_OPTIONS.has(select.value) ? select.value : "recommended";
    const recommended = [...popular, ...allOfType.filter(service => !popular.some(item => item.id === service.id))];
    const displayed = expanded
      ? (sortKey === "recommended" ? recommended : sortCatalogServices(allOfType, sortKey))
      : popular;
    const featuredMarkup = displayed.map(serviceFeaturedItem).join("");
    const websitePlaceholderCount = config.type === "website" ? Math.max(0, 4 - Math.min(displayed.length, 4)) : 0;
    results.innerHTML = expanded
      ? `<div class="catalog-compact-list catalog-secondary-list">${displayed.map((service, index) => serviceMiniCard(service, index)).join("")}</div>`
      : `<div class="popular-card catalog-secondary-card"><div class="popular-grid">${featuredMarkup}${'<span class="catalog-empty-avatar" aria-hidden="true"></span>'.repeat(websitePlaceholderCount)}</div></div>`;
    if (toggle) {
      toggle.hidden = false;
      toggle.textContent = t(expanded ? "Свернуть" : "Раскрыть");
      toggle.setAttribute("aria-expanded", String(expanded));
    }
    const sortRow = content.querySelector(".catalog-secondary-sort");
    if (sortRow) sortRow.hidden = !expanded;
  });
}
function renderCatalog() {
  const items = visibleServices();
  const hasQuery = Boolean(state.query);
  const isFiltered = state.filter !== "all" || state.catalogCategory !== "all";
  const categoryRail = byId("catalog-category-rail");
  if (categoryRail) categoryRail.querySelectorAll("[data-catalog-category]").forEach(button => {
    const active = button.dataset.catalogCategory === state.catalogCategory;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const showCompactResults = hasQuery || isFiltered || state.catalogCostFilter !== "all";
  const showSecondaryBlocks = !hasQuery && state.filter === "all" && state.catalogCostFilter === "all" && !state.catalogExpanded;
  renderSecondaryCatalogBlocks(showSecondaryBlocks);
  const filterStrip = document.querySelector("#screen-catalog .filter-strip");
  if (filterStrip) filterStrip.hidden = !state.catalogExpanded || hasQuery;
  if (toggleCatalog) {
    toggleCatalog.hidden = hasQuery;
    toggleCatalog.textContent = state.catalogExpanded ? t("Свернуть") : t("Раскрыть");
    toggleCatalog.setAttribute("aria-expanded", String(state.catalogExpanded));
  }
  const sortRow = byId("catalog-sort-row");
  const sortSelect = byId("catalog-sort-select");
  if (discoverySort && discoverySort.value !== state.catalogSort) discoverySort.value = state.catalogSort;
  if (discoveryCost && discoveryCost.value !== state.catalogCostFilter) discoveryCost.value = state.catalogCostFilter;
  if (sortRow) sortRow.hidden = !state.catalogExpanded || hasQuery;
  if (sortSelect && sortSelect.value !== state.catalogSort) sortSelect.value = state.catalogSort;
  const mainTitle = byId("catalog-main-title");
  if (mainTitle) mainTitle.textContent = t("Популярное");
  const list = byId("provider-list");
  if (!items.length) {
    const emptyTitle = state.catalogCategory !== "all" && !hasQuery
      ? t("В этой категории пока нет сервисов")
      : t("Ничего не найдено");
    list.innerHTML = `<div class="empty-state"><h3>${emptyTitle}</h3></div>`;
    return;
  }
  if (showCompactResults) {
    list.innerHTML = `<div class="catalog-compact-list">${items.map((service, index) => serviceMiniCard(service, index)).join("")}</div>`;
    return;
  }
  const popularity = state.catalogPopularity || {};
  const ids = state.catalogCategory === "all"
    ? (popularity.featured_ids || [])
    : (popularity.featured_by_category?.[state.catalogCategory] || []);
  const ranked = ids.map(id => items.find(service => service.id === id)).filter(Boolean);
  const featured = state.catalogSort === "recommended"
    ? (ranked.length ? ranked : items.slice(0, 4))
    : sortCatalogServices(items).slice(0, 4);
  if (state.catalogExpanded) {
    const orderedItems = state.catalogSort === "recommended"
      ? [...featured, ...items.filter(item => !featured.some(service => service.id === item.id))]
      : sortCatalogServices(items);
    list.innerHTML = `<div class="catalog-compact-list catalog-rest-list">${orderedItems.map((service, index) => serviceMiniCard(service, index)).join("")}</div>`;
    return;
  }
  list.innerHTML = `<section class="popular-card"><div class="popular-grid">${featured.map(serviceFeaturedItem).join("")}</div></section>`;
}
function renderFavorites() {
  const items = state.services.filter(service => state.favorites.has(service.id));
  byId("favorites-list").innerHTML = items.length
    ? '<div class="provider-list">' + items.map(service => serviceCard(service, "favorites")).join("") + "</div>"
    : `<div class="empty-state"><h3>${t("Пусто")}</h3><button class="primary-button" type="button" data-go="catalog">${t("Каталог")}</button></div>`;
  updateCounts();
}
function renderCompare() {
  const root = byId("compare-list");
  if (root) {
    window.parkFinderTonDiamond?.();
    root.innerHTML = '<div class="rating-diamond-stage" data-no-tab-swipe aria-label="Анимированный алмаз TON Connect">' +
        '<img class="rating-diamond" src="./assets/models/ton-diamond/diamond.webp" alt="" draggable="false" fetchpriority="high">' +
      '</div>';
  }
  updateCounts();
  if (root?.closest(".screen.active")) window.mountFinderTonDiamond?.();
}

function updateCounts() {
  const favoritesCount = byId("favorites-count");
  const compareCount = byId("compare-count");
  if (favoritesCount) favoritesCount.textContent = state.favorites.size;
  if (compareCount) compareCount.textContent = state.compare.size;
}
function toggleSet(set, key, id) {
  if (set.has(id)) set.delete(id); else set.add(id);
  saveSet(key, set);
  updateCounts();
}
async function openReferral(service) {
  if (!service?.id || !tg?.initData) return;
  try {
    await syncTelegramProfile();
    if (!profileReady) throw new Error("Telegram profile is not ready");
    analyticsToken = analyticsSessionToken();
    const response = await fetch(SUPABASE_URL + "/functions/v1/affiliate-redirect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        initData: tg.initData, session_token: analyticsToken, service_id: service.id,
        source: new URLSearchParams(window.location.search).get("utm_source") || "telegram",
        medium: new URLSearchParams(window.location.search).get("utm_medium") || "miniapp",
        campaign: new URLSearchParams(window.location.search).get("utm_campaign") || "",
        referrer_host: (() => { try { return document.referrer ? new URL(document.referrer).hostname : ""; } catch (_) { return ""; } })()
      })
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok || !result.url) throw new Error("Referral redirect failed");
    if (typeof result.url !== "string" || !result.url.startsWith("https://")) throw new Error("Unsafe referral destination");
    trackEvent("connect_click", { click_id: result.click_id }, service.id);
    if (/^https:\/\/(?:www\.)?(?:t\.me|telegram\.me)(\/|\?|#|$)/i.test(result.url)) {
      if (typeof tg.openTelegramLink !== "function") throw new Error("Telegram link handler unavailable");
      tg.openTelegramLink(result.url);
    } else {
      tg.openLink(result.url);
    }
  } catch (_) {
    try { tg?.showAlert?.(t("Не удалось открыть партнёрскую ссылку. Попробуйте ещё раз.")); } catch (_) {}
  }
}

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    const promo = byId("catalog-promo-screen");
    if (promo && !promo.hidden) {
      promo.hidden = true;
      document.body.classList.remove("catalog-promo-open");
      try { tg?.BackButton?.hide(); } catch (_) {}
      return;
    }
  }
  const row = event.target.closest(".service-mini-card[role='button']");
  if (!row || event.target.closest("button") || (event.key !== "Enter" && event.key !== " ")) return;
  event.preventDefault();
  row.click();
});

document.addEventListener("focusin", event => {
  if (event.target?.matches?.(".service-review-textarea")) {
    document.body.classList.add("review-keyboard-open");
  }
}, true);
document.addEventListener("focusout", event => {
  if (event.target?.matches?.(".service-review-textarea")) {
    requestAnimationFrame(() => {
      if (!document.activeElement?.matches?.(".service-review-textarea")) {
        document.body.classList.remove("review-keyboard-open");
      }
    });
  }
}, true);


const catalogPromoTimers = new WeakMap();
const catalogPromoProgressFrames = new WeakMap();
function refreshCatalogPromoCarousel(carousel, activeIndex = 0) {
  if (!carousel) return;
  const track=carousel.querySelector(".catalog-promo-track");
  const slides=[...carousel.querySelectorAll(".catalog-promo-slide")];
  const pagination=carousel.querySelector(".catalog-promo-pagination");
  const dots=[...(pagination?.querySelectorAll("[data-promo-slide]")||[])];
  if(!slides.length){carousel.remove();return;}
  const active=Math.max(0,Math.min(activeIndex,slides.length-1));
  const slideCount=slides.length;
  if(track){track.style.width=`${slideCount*100}%`;track.style.transform=`translate3d(-${active*(100/slideCount)}%,0,0)`;}
  slides.forEach(slide=>{slide.style.flex=`0 0 ${100/slideCount}%`;});
  dots.forEach((dot,index)=>{
    const visible=index<slides.length;dot.hidden=!visible;
    dot.classList.toggle("is-active",visible&&index===active);
    dot.setAttribute("aria-current",visible&&index===active?"true":"false");
    dot.dataset.promoSlide=String(index);dot.style.setProperty("--promo-progress","0");
  });
  if(pagination)pagination.hidden=slides.length<2;
  carousel.dataset.activeSlide=String(active);
  if(active!==0){
    const banner=carousel.querySelector(".finder-ad-banner");
    if(banner?.classList.contains("is-expanded")){
      banner.classList.remove("is-expanded");
      banner.setAttribute("aria-expanded","false");
      const video=banner.querySelector(".finder-ad-eyes-video");
      keepFinderAdVideoPlaying();
    }
  }
}
function stopCatalogPromoProgress(carousel){
  const frame=catalogPromoProgressFrames.get(carousel);
  if(frame)cancelAnimationFrame(frame);
  catalogPromoProgressFrames.delete(carousel);
}
function updateCatalogPromoAutoplayButton(carousel){
  const button=carousel?.querySelector("[data-promo-autoplay-toggle]");
  if(!button)return;
  const playing=carousel.dataset.autoplay==="true";
  button.setAttribute("aria-pressed",playing?"true":"false");
  button.setAttribute("aria-label",playing?"Остановить автопрокрутку":"Включить автопрокрутку");
  button.innerHTML=playing
    ? '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7.4 6.8Q7.4 5.8 8.4 5.8h1.1q1 0 1 1v10.4q0 1-1 1H8.4q-1 0-1-1zM13.5 6.8q0-1 1-1h1.1q1 0 1 1v10.4q0 1-1 1h-1.1q-1 0-1-1z"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8.2 5.8Q7.2 5.2 7.2 6.4v11.2q0 1.2 1 0.6l9.1-5.6q1-.6 0-1.2z"/></svg>';
}
function resetCatalogPromoAutoplay(carousel){
  if(!carousel)return;
  const old=catalogPromoTimers.get(carousel);if(old)clearTimeout(old);
  catalogPromoTimers.delete(carousel);
  stopCatalogPromoProgress(carousel);
  const dots=[...carousel.querySelectorAll("[data-promo-slide]")];
  dots.forEach(dot=>dot.style.setProperty("--promo-progress","0"));
  if(carousel.dataset.autoplay!=="true")return;
  const count=carousel.querySelectorAll(".catalog-promo-slide").length;if(count<2)return;
  const started=performance.now(),active=Number(carousel.dataset.activeSlide||0),activeDot=dots[active];
  const progress=now=>{
    if(!carousel.isConnected)return;
    if(!document.hidden&&document.querySelector("#screen-catalog.active")&&activeDot?.isConnected)
      activeDot.style.setProperty("--promo-progress",String(Math.min(1,(now-started)/7000)));
    catalogPromoProgressFrames.set(carousel,requestAnimationFrame(progress));
  };
  catalogPromoProgressFrames.set(carousel,requestAnimationFrame(progress));
  catalogPromoTimers.set(carousel,setTimeout(()=>{
    if(!carousel.isConnected)return;
    if(document.hidden||!document.querySelector("#screen-catalog.active")){resetCatalogPromoAutoplay(carousel);return;}
    const n=carousel.querySelectorAll(".catalog-promo-slide").length;if(n<2)return;
    const current=Number(carousel.dataset.activeSlide||0);
    refreshCatalogPromoCarousel(carousel,(current+1)%n);resetCatalogPromoAutoplay(carousel);
  },7000));
}
document.querySelectorAll(".catalog-promo-carousel").forEach(carousel=>{
  carousel.dataset.autoplay="false";
  refreshCatalogPromoCarousel(carousel,0);
  updateCatalogPromoAutoplayButton(carousel);
  resetCatalogPromoAutoplay(carousel);
});
document.addEventListener("click",event=>{
  const button=event.target.closest("[data-promo-autoplay-toggle]");
  if(!button)return;
  const carousel=button.closest(".catalog-promo-carousel");
  if(!carousel)return;
  carousel.dataset.autoplay=carousel.dataset.autoplay==="true"?"false":"true";
  updateCatalogPromoAutoplayButton(carousel);
  resetCatalogPromoAutoplay(carousel);
  haptic();
});
document.addEventListener("click",event=>{
  if(Date.now()<(window.finderPromoSuppressClickUntil||0)&&event.target.closest(".catalog-promo-carousel")){
    event.preventDefault();event.stopPropagation();return;
  }
  const dot=event.target.closest("[data-promo-slide]");if(!dot)return;
  const carousel=dot.closest(".catalog-promo-carousel");
  if(carousel){refreshCatalogPromoCarousel(carousel,Number(dot.dataset.promoSlide||0));resetCatalogPromoAutoplay(carousel);}
});
document.querySelectorAll(".catalog-promo-carousel").forEach(carousel=>{
  const track=carousel.querySelector(".catalog-promo-track");
  let pointerId=null,startX=0,startY=0,dragX=0,locked=false;
  const render=offset=>{
    const n=carousel.querySelectorAll(".catalog-promo-slide").length||1;
    const active=Number(carousel.dataset.activeSlide||0);
    track.style.transform=`translate3d(calc(-${active*(100/n)}% + ${offset}px),0,0)`;
  };
  carousel.addEventListener("pointerdown",event=>{
    if(!event.isPrimary||(event.pointerType==="mouse"&&event.button!==0)||event.target.closest("button,a,input,select,textarea"))return;
    pointerId=event.pointerId;startX=event.clientX;startY=event.clientY;dragX=0;locked=false;
    const timer=catalogPromoTimers.get(carousel);if(timer)clearTimeout(timer);
    catalogPromoTimers.delete(carousel);stopCatalogPromoProgress(carousel);
    try{carousel.setPointerCapture(pointerId);}catch(_){}
  });
  carousel.addEventListener("pointermove",event=>{
    if(pointerId===null||event.pointerId!==pointerId)return;
    const dx=event.clientX-startX,dy=event.clientY-startY;
    if(!locked){
      if(Math.abs(dy)>Math.abs(dx)*1.12&&Math.abs(dy)>8){pointerId=null;return;}
      if(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)*1.12){
        locked=true;
        carousel.classList.add("is-dragging");
        track.style.transition="none";
      }
    }
    if(!locked)return;
    event.preventDefault();dragX=dx;render(dragX);
  });
  const finish=event=>{
    if(pointerId===null||(event&&event.pointerId!==pointerId))return;
    const dragged=locked,delta=dragX;
    pointerId=null;locked=false;
    carousel.classList.remove("is-dragging");
    track.style.transition="";
    if(dragged){
      window.finderPromoSuppressClickUntil=Date.now()+350;
      const threshold=Math.max(36,carousel.clientWidth*.16),current=Number(carousel.dataset.activeSlide||0);
      const n=carousel.querySelectorAll(".catalog-promo-slide").length||1;
      const next=Math.abs(delta)>=threshold?current+(delta<0?1:-1):current;
      refreshCatalogPromoCarousel(carousel,(next+n)%n);resetCatalogPromoAutoplay(carousel);
    }else{
      render(0);resetCatalogPromoAutoplay(carousel);
    }
    dragX=0;
  };
  carousel.addEventListener("pointerup",finish);
  carousel.addEventListener("pointercancel",finish);
  carousel.addEventListener("lostpointercapture",finish);
});
function setFinderAdExpanded(banner, expanded) {
  if (!banner) return;
  const carousel = banner.closest(".catalog-promo-carousel");
  const video = banner.querySelector(".finder-ad-eyes-video");
  banner.classList.toggle("is-expanded", expanded);
  banner.setAttribute("aria-expanded", expanded ? "true" : "false");
  const dismiss = banner.querySelector(".finder-ad-dismiss");
  if (dismiss) dismiss.setAttribute("aria-label", expanded ? "Свернуть карточку" : "Закрыть баннер");
  if (expanded) {
    keepFinderAdVideoPlaying();
  } else {
    video?.pause();
    scheduleFinderAdScrollFrame();
  }
  if (carousel) resetCatalogPromoAutoplay(carousel);
}
document.addEventListener("keydown", event => {
  if (event.key !== "Enter" && event.key !== " ") return;
  if (!(event.target instanceof Element)) return;
  const banner = event.target.closest(".finder-ad-banner");
  if (!banner || event.target.closest(".finder-ad-link, .finder-ad-dismiss")) return;
  event.preventDefault();
  setFinderAdExpanded(banner, !banner.classList.contains("is-expanded"));
  haptic();
});
document.addEventListener("click", event => {
  if (event.target instanceof Element) {
    const adBanner = event.target.closest(".finder-ad-banner");
    if (adBanner && !event.target.closest(".finder-ad-link, .finder-ad-dismiss")) {
      event.preventDefault();
      setFinderAdExpanded(adBanner, !adBanner.classList.contains("is-expanded"));
      haptic();
      return;
    }
  }
  const button = event.target.closest("[data-action], [data-go]");
  if (!button) return;
  if (button.dataset.action === "dismiss-catalog-promo") {
    const expandedBanner = button.closest(".finder-ad-banner");
    if (expandedBanner?.classList.contains("is-expanded")) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      setFinderAdExpanded(expandedBanner, false);
      haptic();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    const slide = button.closest(".catalog-promo-slide");
    const carousel = button.closest(".catalog-promo-carousel");
    const activeIndex = Number(carousel?.dataset.activeSlide || 0);
    if (slide) {
      slide.remove();
      refreshCatalogPromoCarousel(carousel, Math.min(activeIndex, (carousel?.querySelectorAll(".catalog-promo-slide").length || 1) - 1));
    } else {
      const banner = button.closest(".catalog-promo-wrap");
      if (banner) banner.remove();
    }
    haptic();
    return;
  }
  if (button.dataset.action === "open-ton-wallet") {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    window.showFinderScreen = showScreen;
    showScreen("partner-dashboard");
    window.dispatchEvent(new Event("finder:cabinet-open"));
    return;
  }
  if (button.dataset.go) {
    if (button.classList.contains("owner-benefit-sheet-cta")) {
      document.getElementById("owner-benefit-sheet")?.dispatchEvent(new Event("finder-benefit-back"));
    }
    showScreen(button.dataset.go, button.dataset.backScreen || null);
    return;
  }
  if (button.dataset.action === "service-back") {
    event.preventDefault();
    goBackFromServiceDetail();
    return;
  }
  if (button.dataset.action === "open-add-service") {
    const promo = byId("catalog-promo-screen");
    if (promo) {
      promo.hidden = false;
      document.body.classList.add("catalog-promo-open");
      try { tg?.BackButton?.show(); } catch (_) {}
    }
    return;
  }
  if (button.dataset.action === "close-add-service") {
    const promo = byId("catalog-promo-screen");
    if (promo) promo.hidden = true;
    document.body.classList.remove("catalog-promo-open");
    try { tg?.BackButton?.hide(); } catch (_) {}
    return;
  }
  const action = button.dataset.action;
  const serviceId = button.dataset.id || button.closest("[data-review-composer]")?.dataset.serviceId;
  const service = state.services.find(item => String(item.id) === String(serviceId));
  if (!service && !String(action || "").startsWith("moderation-")) return;
  if (action === "moderation-approve" || action === "moderation-reject" || action === "moderation-delete" || action === "moderation-edit-open" || action === "moderation-edit-save") {
    event.preventDefault(); event.stopPropagation();
    const card=button.closest("[data-moderation-review]");
    const reviewId=Number(card?.dataset.moderationReview);
    if(!reviewId)return;
    if(action==="moderation-edit-open"){const editor=card.querySelector(".review-moderation-editor");if(editor)editor.hidden=!editor.hidden;return;}
    const review_action=action==="moderation-edit-save"?"edit":action.replace("moderation-","");
    const payload={action:"admin_review_action",initData:tg?.initData,review_id:reviewId,review_action};
    if(review_action==="edit"){payload.review_text=card.querySelector("[data-moderation-edit-text]")?.value||"";payload.rating=Number(card.querySelector("[data-moderation-edit-rating]")?.value||0);}
    const run=async()=>{
      button.disabled=true;
      try{
        const response=await fetch(SERVICE_RATINGS_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
        const result=await response.json().catch(()=>null);
        if(!response.ok||!result?.ok)throw new Error(result?.error||"Moderation action failed");
        await loadReviewModeration();await loadServiceRatings();
      }catch(_){try{tg?.showAlert?.(t("Не удалось выполнить действие. Попробуйте ещё раз."));}catch(_){}}
      finally{button.disabled=false;}
    };
    if(review_action==="delete"||review_action==="reject"){
      const message=review_action==="delete"?t("Удалить этот отзыв?"):t("Отклонить этот отзыв?");
      if(typeof tg?.showConfirm==="function")tg.showConfirm(message,ok=>{if(ok)run();});
      else if(window.confirm(message))run();
    }else run();
    return;
  }
  if (action === "delete-own-review") {
    event.preventDefault();event.stopPropagation();
    const run=async()=>{
      if(state.ratingPending.has(service.id))return;
      state.ratingPending.add(service.id);
      try{
        const response=await fetch(SERVICE_RATINGS_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"delete_review",initData:tg?.initData,service_id:service.id})});
        const result=await response.json().catch(()=>null);
        if(!response.ok||!result?.ok)throw new Error(result?.error||"Delete failed");
        await loadServiceRatings();
      }catch(_){try{tg?.showAlert?.(t("Не удалось удалить отзыв. Попробуйте ещё раз."));}catch(_){}}
      finally{state.ratingPending.delete(service.id);refreshReviewsInPlace();}
    };
    const message=t("Удалить ваш отзыв?");
    if(typeof tg?.showConfirm==="function")tg.showConfirm(message,ok=>{if(ok)run();});
    else if(window.confirm(message))run();
    return;
  }
  if (action === "open-service") {
    event.preventDefault();
    renderServiceDetail(service);
    showScreen("service-detail");
    return;
  }
  if (action === "open-review-composer") {
    event.preventDefault();
    event.stopPropagation();
    let section = button.closest("[data-reviews-service]") || document.querySelector(`[data-reviews-service="${CSS.escape(service.id)}"]`);
    if (!section) {
      renderServiceDetail(service);
      showScreen("service-detail");
      section = document.querySelector(`[data-reviews-service="${CSS.escape(service.id)}"]`);
    }
    const composer = section?.querySelector("[data-review-composer]");
    if (!composer) return;
    const isOpen = !composer.hidden;
    document.querySelectorAll("[data-review-composer]").forEach(item => {
      item.querySelector(".service-review-textarea")?.blur();
      item.hidden = true;
    });
    if (isOpen) document.body.classList.remove("review-keyboard-open");
    if (!isOpen) {
      composer.hidden = false;
      composer.querySelector(".service-review-textarea")?.focus({preventScroll:true});
      composer.scrollIntoView({behavior:"smooth",block:"nearest"});
    }
    return;
  }
  if (action === "review-rating-choice") {
    event.preventDefault();
    const composer = button.closest("[data-review-composer]");
    if (!composer) return;
    const selected = Number(button.dataset.rating);
    composer.dataset.selectedRating = String(selected);
    composer.querySelectorAll(".review-star-choice").forEach(item => {
      item.classList.toggle("is-selected", Number(item.dataset.rating) <= selected);
    });
    haptic();
    return;
  }
  if (action === "submit-review") {
    event.preventDefault();
    const composer = button.closest("[data-review-composer]");
    const selected = Number(composer?.dataset.selectedRating);
    const text = composer?.querySelector(".service-review-textarea")?.value || "";
    if (!selected) {
      try { tg?.showAlert?.(t("Сначала выберите оценку от 1 до 5.")); } catch (_) {}
      return;
    }
    if (text.trim().length > 0 && text.trim().length < 3) {
      try { tg?.showAlert?.(t("Отзыв должен содержать не менее 3 символов.")); } catch (_) {}
      return;
    }
    saveServiceReview(service.id, selected, text);
    return;
  }
  if (action === "toggle-favorite-details") {
    const list = byId("favorites-list");
    const currentCard = button.closest(".vpn-card");
    const wasExpanded = state.expandedServiceId === service.id;

    // Update only the affected cards. Keeping the existing cards in the DOM
    // prevents every service avatar from restarting its image load.
    if (state.expandedServiceId) {
      const previousCard = list.querySelector(`.vpn-card[data-service="${CSS.escape(state.expandedServiceId)}"]`);
      if (previousCard && previousCard !== currentCard) {
        previousCard.classList.remove("expanded");
        previousCard.querySelector(".service-detail-panel")?.remove();
        const previousToggle = previousCard.querySelector(".favorites-card-toggle");
        previousToggle?.classList.remove("is-expanded");
        previousToggle?.setAttribute("aria-expanded", "false");
        previousToggle?.setAttribute("aria-label", t("Возможности"));
        const previousActions = previousCard.querySelector(".favorites-card-actions");
        if (previousActions) previousActions.hidden = false;
      }
    }

    const toggle = currentCard?.querySelector(".favorites-card-toggle");
    const actions = currentCard?.querySelector(".favorites-card-actions");
    if (wasExpanded) {
      currentCard?.classList.remove("expanded");
      currentCard?.querySelector(".service-detail-panel")?.remove();
      if (toggle) {
        toggle.classList.remove("is-expanded");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", t("Возможности"));
      }
      if (actions) actions.hidden = false;
      state.expandedServiceId = null;
    } else {
      if (actions) actions.hidden = true;
      currentCard?.classList.add("expanded");
      if (toggle) {
        toggle.classList.add("is-expanded");
        toggle.setAttribute("aria-expanded", "true");
        toggle.setAttribute("aria-label", t("Свернуть"));
      }
      if (currentCard && toggle) {
        toggle.insertAdjacentHTML("beforebegin", serviceDetails(service, true));
      }
      state.expandedServiceId = service.id;
      trackEvent("service_view", {}, service.id);
    }
    return;
  }
  if (action === "toggle-details") {
    const list = byId("provider-list");
    const currentCard = button.closest(".service-list-card");
    const wasExpanded = state.expandedServiceId === service.id;
    if (state.expandedServiceId) {
      const previousCard = list.querySelector('.service-list-card[data-service-id="' + CSS.escape(state.expandedServiceId) + '"]');
      if (previousCard && previousCard !== currentCard) {
        previousCard.classList.remove("expanded");
        previousCard.querySelector(".service-mini-card")?.setAttribute("aria-expanded", "false");
        previousCard.querySelector(".service-detail-panel")?.remove();
        const previousAvatarWrap = previousCard.querySelector(".service-avatar-rating");
        if (previousAvatarWrap) previousAvatarWrap.outerHTML = serviceAvatar(state.services.find(item => item.id === state.expandedServiceId), "service-avatar", false);
      }
    }
    if (wasExpanded) {
      currentCard?.classList.remove("expanded");
      currentCard?.querySelector(".service-detail-panel")?.remove();
      button.setAttribute("aria-expanded", "false");
      const avatarWrap = currentCard?.querySelector(".service-avatar-rating");
      if (avatarWrap) avatarWrap.outerHTML = serviceAvatar(service, "service-avatar", false);
      state.expandedServiceId = null;
    } else {
      currentCard?.classList.add("expanded");
      button.setAttribute("aria-expanded", "true");
      trackEvent("service_view", {}, service.id);
      const avatar = button.querySelector(".service-avatar");
      if (avatar) avatar.outerHTML = serviceAvatar(service, "service-avatar", state.services.indexOf(service) < 4);
      button.insertAdjacentHTML("afterend", serviceDetails(service, false));
      state.expandedServiceId = service.id;
    }
    return;
  }
  if (action === "connect") openReferral(service);
  if (action === "favorite-mini") {
    const removing = state.favorites.has(service.id);
    toggleSet(state.favorites, "vpn-finder-favorites", service.id);
    const favorite = state.favorites.has(service.id);
    trackEvent(removing ? "favorite_remove" : "favorite_add", {}, service.id);
    button.classList.toggle("is-favorite", favorite);
    button.setAttribute("aria-pressed", String(favorite));
    button.setAttribute("aria-label", favorite ? t("Убрать") : t("Избранное"));
    renderFavorites();
    return;
  }
  if (action === "favorite-detail") {
    const removing = state.favorites.has(service.id);
    toggleSet(state.favorites, "vpn-finder-favorites", service.id);
    trackEvent(removing ? "favorite_remove" : "favorite_add", {}, service.id);
    const favorite = state.favorites.has(service.id);
    button.classList.toggle("is-favorite", favorite);
    button.setAttribute("aria-pressed", String(favorite));
    button.setAttribute("aria-label", favorite ? t("Убрать") : t("Избранное"));
    if (byId("screen-favorites")?.classList.contains("active")) renderFavorites();
    return;
  }
  if (action === "favorite") {
    const removing = state.favorites.has(service.id);
    toggleSet(state.favorites, "vpn-finder-favorites", service.id);
    trackEvent(removing ? "favorite_remove" : "favorite_add", {}, service.id);
    renderCatalog(); renderFavorites();
  }
  if (action === "compare") {
    const removing = state.compare.has(service.id);
    toggleSet(state.compare, "vpn-finder-compare", service.id);
    trackEvent(removing ? "compare_remove" : "compare_add", {}, service.id);
    renderCatalog(); renderCompare();
  }
  if (action === "remove-favorites") {
    toggleSet(state.favorites, "vpn-finder-favorites", service.id);
    trackEvent("favorite_remove", {}, service.id);
    renderFavorites(); renderCatalog();
  }
  if (action === "remove-compare") {
    toggleSet(state.compare, "vpn-finder-compare", service.id);
    trackEvent("compare_remove", {}, service.id);
    renderCompare(); renderCatalog();
  }
});

async function loadCatalogPopularity(services) {
  try {
    const response = await fetch(SUPABASE_URL + "/functions/v1/catalog-popularity", {
      method: "GET",
      headers: { apikey: SUPABASE_KEY }
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok || !Array.isArray(result.featured_ids)) return;
    const available = new Set(services.map(service => service.id));
    const filterIds = value => Array.isArray(value) ? value.filter(id => available.has(id)) : [];
    const byCategory = {};
    const byType = {};
    const byCategoryType = {};
    Object.entries(result.featured_by_category || {}).forEach(([key, ids]) => { byCategory[key] = filterIds(ids); });
    Object.entries(result.featured_by_type || {}).forEach(([key, ids]) => { byType[key] = filterIds(ids); });
    Object.entries(result.featured_by_category_type || {}).forEach(([key, ids]) => { byCategoryType[key] = filterIds(ids); });
    state.catalogPopularity = {
      featured_ids: filterIds(result.featured_ids),
      featured_by_category: byCategory,
      featured_by_type: byType,
      featured_by_category_type: byCategoryType
    };
    state.featuredIds = state.catalogPopularity.featured_ids;
  } catch (_) {
    // Popularity is an enhancement; the catalog remains usable if statistics are unavailable.
  }
}
async function loadServices() {
  const list = byId("provider-list");
  list.innerHTML = `<div class="loading-state" aria-hidden="true"></div>`;
  const avatarAssetsReady = preloadAvatarAssets();
  try {
    const url = SUPABASE_URL + "/rest/v1/vpn_services?select=id,slug,name,referral_url,website_url,logo_url,description,min_price_rub,min_price,price_currency,devices_limit,countries_count,trial_days,traffic_limit,platforms,plans,features,whitelist_support,refund_policy,status,sort_order,data_checked_at,updated_at,created_at,category_slug,type_slug&status=eq.active&order=sort_order.asc";
    let response = await fetch(url, { headers: { apikey: SUPABASE_KEY } });
    // Some older catalog schemas may not expose created_at; retain compatibility.
    if (response.status === 400 && url.includes(",created_at")) {
      response = await fetch(url.replace(",created_at", ""), { headers: { apikey: SUPABASE_KEY } });
    }
    if (!response.ok) throw new Error("Catalog request failed");
    state.services = await response.json();
    state.featuredIds = [];
    state.catalogPopularity = { featured_ids: [], featured_by_category: {}, featured_by_type: {}, featured_by_category_type: {} };
    await Promise.all([
      avatarAssetsReady,
      loadCatalogPopularity(state.services)
    ]);
    renderCatalog();
    updateCounts();
    loadServiceRatings();
  } catch (_) {
    list.innerHTML = `<div class="empty-state"><h3>${t("Не удалось загрузить")}</h3><button class="primary-button" type="button" id="retry-load">${t("Повторить")}</button></div>`;
    byId("retry-load")?.addEventListener("click", loadServices);
  } finally {
    finishStartupSplash();
  }
}

async function sendProfileInbox(kind, form, statusId) {
  const status = byId(statusId);
  const button = form.querySelector('button[type="submit"]');
  if (!tg?.initData) {
    status.textContent = t("Откройте приложение через Telegram, чтобы отправить сообщение.");
    return;
  }
  button.disabled = true;
  status.textContent = t("Отправляем…");
  try {
    const fields = Object.fromEntries(new FormData(form).entries());
    const response = await fetch(SUPABASE_URL + "/functions/v1/miniapp-inbox", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ initData: tg.initData, kind, fields, language: appLanguage })
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) throw new Error("Delivery failed");
    status.textContent = t("Сообщение отправлено.");
    trackEvent(kind === "contact" ? "contact_submit" : "provider_submit", {});
    form.reset();
  } catch (_) {
    status.textContent = t("Не удалось отправить. Попробуйте ещё раз.");
  } finally {
    button.disabled = false;
  }
}
async function supportRequest(action, values = {}) {
  if (!tg?.initData) throw new Error("Telegram authorization required");
  const response = await fetch(SUPABASE_URL + "/functions/v1/miniapp-inbox", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ initData: tg.initData, action, ...values })
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) throw new Error(result?.error || "Inbox request failed");
  return result;
}
function formatSupportTime(value, withDate = false) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const time = date.toLocaleTimeString(appDateLocale(), { hour: "2-digit", minute: "2-digit" });
  if (!withDate) return time;
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return time;
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return t("Вчера");
  return date.toLocaleDateString(appDateLocale(), { day: "2-digit", month: "2-digit" }) + " " + time;
}
function formatSupportMessageDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const locale = appDateLocale();
  const day = date.toLocaleDateString(locale, { day: "numeric", month: "short" });
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  return day + " · " + time;
}
function renderSupportMessages(root, messages, viewerRole = "user", lastReadAt = null) {
  if (!root) return;
  const previousScrollTop = root.scrollTop;
  const items = messages || [];
  root.dataset.supportViewerRole = viewerRole;
  if (!items.length && viewerRole === "user") {
    root.innerHTML = '<div class="contact-empty-state"><strong>Чем можем помочь?</strong><span>Задайте вопрос, поделитесь идеей или расскажите о проблеме…</span></div>';
    bindSupportMessageActions(root);
    return;
  }
  const readAt = lastReadAt ? Date.parse(lastReadAt) : NaN;
  const checkIcon = read => read
    ? '<svg class="support-read-icon is-read" viewBox="0 0 32 20" aria-hidden="true"><path d="M2 9 7 14 17 3 M14 14 24 3"/></svg>'
    : '<svg class="support-read-icon" viewBox="0 0 12 12" aria-hidden="true"><path d="m1.5 6 3.2 3.2L10.5 2.5"/></svg>';
  root.innerHTML = items.map(message => {
    const time = viewerRole === "admin" ? formatSupportMessageDateTime(message.created_at) : formatSupportTime(message.created_at);
    const isOutgoing = message.sender === viewerRole;
    const isRead = isOutgoing && Number.isFinite(readAt) && Date.parse(message.created_at) <= readAt;
    const deleted = Boolean(message.deleted_at);
    const canDeleteForAll = viewerRole === "admin" || isOutgoing;
    const canEdit = isOutgoing;
    const status = isOutgoing
      ? '<span class="support-message-status" aria-label="' + (isRead ? 'Прочитано' : 'Отправлено') + '" title="' + (isRead ? 'Прочитано' : 'Отправлено') + '">' + checkIcon(isRead) + '</span>'
      : '';
    const reactions = message.reactions || {};
    const reactionChoices = ["👍", "❤️", "🔥", "😂", "😍", "😢", "👎", "🎉"];
    const mine = message.my_reaction || "";
    const hasReactions = reactionChoices.some(emoji => Number(reactions[emoji] || 0) > 0);
    const reactionSummary = !deleted && hasReactions
      ? '<span class="support-message-reaction-summary">' +
        reactionChoices.filter(emoji => Number(reactions[emoji] || 0) > 0).map(emoji =>
          '<span' + (mine === emoji ? ' class="is-mine"' : '') + '>' + emoji + ' ' + Number(reactions[emoji] || 0) + '</span>'
        ).join("") +
        '</span>'
      : '';
    const actionMenu = !deleted
      ? '<span class="support-message-actions" hidden>' +
        '<span class="support-message-reaction-picker">' +
        reactionChoices.map(emoji =>
          '<button type="button" data-support-message-action="react" data-reaction="' + emoji + '" aria-label="Реакция ' + emoji + '" aria-pressed="' + (mine === emoji ? "true" : "false") + '">' + emoji + '</button>'
        ).join("") +
        '</span>' +
        (canDeleteForAll ? '<button type="button" class="support-message-menu-item is-destructive" data-support-message-action="delete">Удалить у всех</button>' : '') +
        '<button type="button" class="support-message-menu-item" data-support-message-action="delete-me">Удалить у меня</button>' +
        (canEdit ? '<button type="button" class="support-message-menu-item" data-support-message-action="edit">Редактировать</button>' : '') +
        '</span>'
      : '';
    return '<div class="support-message-wrap">' +
      '<div class="support-message ' + (isOutgoing ? 'support-message-outgoing' : 'support-message-incoming') + (deleted ? ' is-deleted' : '') + '"' +
      ' data-support-message-id="' + esc(message.id || "") + '">' +
      '<span class="support-message-body">' + (deleted ? esc(t("Сообщение удалено")) : esc(message.body)) + '</span>' +
      (!deleted && time ? '<time class="support-message-time" datetime="' + esc(message.created_at) + '">' + esc(time) + status + '</time>' : '') +
      actionMenu +
      '</div>' + reactionSummary +
      '</div>';
  }).join("");
  bindSupportMessageActions(root);
  bindSupportLatestButton(root);
  window.requestAnimationFrame(() => {
    root.scrollTop = previousScrollTop;
    updateSupportLatestButton(root);
  });
}

function updateSupportLatestButton(root) {
  const button = root?.parentElement?.querySelector(":scope > .support-latest-button");
  if (!root || !button) return;
  const distanceToLatest = root.scrollHeight - root.clientHeight - root.scrollTop;
  const shouldShow = root.scrollHeight > root.clientHeight + 8 && distanceToLatest > 80;
  if (!shouldShow) {
    if (button._showTimer) {
      window.clearTimeout(button._showTimer);
      button._showTimer = null;
    }
    button.hidden = true;
    return;
  }
  if (!button.hidden || button._showTimer) return;
  button._showTimer = window.setTimeout(() => {
    button._showTimer = null;
    const remaining = root.scrollHeight - root.clientHeight - root.scrollTop;
    if (remaining > 80 && root.scrollHeight > root.clientHeight + 8) button.hidden = false;
  }, 320);
}
function bindSupportLatestButton(root) {
  if (!root) return;
  const parent = root.parentElement;
  if (!parent) return;
  let button = parent.querySelector(":scope > .support-latest-button");
  if (!button) {
    button = document.createElement("button");
    button.type = "button";
    button.className = "support-latest-button";
    button.setAttribute("aria-label", t("К последним сообщениям"));
    button.title = t("К последним сообщениям");
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12l7 7 7-7"/></svg>';
    parent.appendChild(button);
    button.addEventListener("click", () => {
      root.scrollTo({ top: root.scrollHeight, behavior: "smooth" });
    });
    root.addEventListener("scroll", () => updateSupportLatestButton(root), { passive: true });
  }
  updateSupportLatestButton(root);
}

let supportMessageEditContext = null;
function prepareSupportMessageEdit(messageId, body, viewerRole) {
  const formId = viewerRole === "admin" ? "support-reply-form" : "contact-form";
  const form = byId(formId);
  const field = form?.elements?.message;
  const submit = form?.querySelector('button[type="submit"]');
  if (!form || !field || !submit) return;
  let cancel = form.querySelector(".support-edit-cancel");
  if (!cancel) {
    cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "support-edit-cancel";
    cancel.textContent = t("Отмена");
    submit.parentElement?.insertBefore(cancel, submit);
    cancel.addEventListener("click", () => {
      supportMessageEditContext = null;
      delete form.dataset.editingMessageId;
      form.classList.remove("is-editing-message");
      clearSupportChatField(field);
      submit.setAttribute("aria-label", t("Отправить"));
      cancel.hidden = true;
    });
  }
  supportMessageEditContext = { messageId, viewerRole, threadId: viewerRole === "admin" ? activeSupportThreadId : null };
  form.dataset.editingMessageId = messageId;
  form.classList.add("is-editing-message");
  cancel.hidden = false;
  field.value = body;
  resizeSupportChatField(field);
  field.focus({ preventScroll: true });
  field.setSelectionRange?.(field.value.length, field.value.length);
  submit.setAttribute("aria-label", t("Сохранить изменения"));
}
function bindSupportMessageActions(root) {
  if (!root || root.dataset.supportActionsBound === "true") return;
  root.dataset.supportActionsBound = "true";
  let holdTimer = null;
  let holdTarget = null;
  let suppressClickForMessage = null;
  let startX = 0;
  let startY = 0;
  const closeMenus = () => root.querySelectorAll(".support-message.is-actions-open").forEach(node => {
    node.classList.remove("is-actions-open");
    const menu = node.querySelector(".support-message-actions");
    if (menu) menu.hidden = true;
  });
  const openMenu = message => {
    if (!message || message.classList.contains("is-deleted")) return;
    closeMenus();
    const menu = message.querySelector(".support-message-actions");
    if (!menu) return;
    message.classList.add("is-actions-open");
    menu.hidden = false;
  };
  const cancelHold = () => {
    if (holdTimer !== null) window.clearTimeout(holdTimer);
    holdTimer = null;
    holdTarget = null;
  };
  root.addEventListener("pointerdown", event => {
    if (event.target.closest(".support-message-actions")) return;
    const message = event.target.closest(".support-message[data-support-message-id]");
    if (!message || message.classList.contains("is-deleted")) return;
    cancelHold();
    holdTarget = message;
    startX = event.clientX;
    startY = event.clientY;
    holdTimer = window.setTimeout(() => {
      openMenu(holdTarget);
      suppressClickForMessage = holdTarget;
      holdTimer = null;
      if (tg?.HapticFeedback?.impactOccurred) tg.HapticFeedback.impactOccurred("light");
    }, 520);
  });
  root.addEventListener("pointermove", event => {
    if (holdTimer === null) return;
    if (Math.abs(event.clientX - startX) > 12 || Math.abs(event.clientY - startY) > 12) cancelHold();
  });
  root.addEventListener("pointerup", cancelHold);
  root.addEventListener("pointercancel", cancelHold);
  root.addEventListener("contextmenu", event => {
    const message = event.target.closest(".support-message[data-support-message-id]");
    if (!message) return;
    event.preventDefault();
    openMenu(message);
  });
  root.addEventListener("click", async event => {
    const actionButton = event.target.closest("[data-support-message-action]");
    if (!actionButton) {
      const clickedMessage = event.target.closest(".support-message[data-support-message-id]");
      if (suppressClickForMessage && clickedMessage === suppressClickForMessage) {
        suppressClickForMessage = null;
        return;
      }
      if (!event.target.closest(".support-message-actions")) closeMenus();
      return;
    }
    suppressClickForMessage = null;
    event.preventDefault();
    event.stopPropagation();
    const message = actionButton.closest(".support-message[data-support-message-id]");
    const messageId = message?.dataset.supportMessageId;
    const action = actionButton.dataset.supportMessageAction;
    if (!messageId || actionButton.disabled) return;
    const viewerRole = root.dataset.supportViewerRole || "user";
    const messageBody = message?.querySelector(".support-message-body")?.textContent || "";
    actionButton.disabled = true;
    closeMenus();
    try {
      const values = { message_id: messageId };
      if (viewerRole === "admin") values.thread_id = activeSupportThreadId;
      if (action === "react") {
        values.reaction = actionButton.dataset.reaction;
        await supportRequest("react", values);
      } else if (action === "delete") {
        await supportRequest("delete", values);
      } else if (action === "delete-me") {
        await supportRequest("delete_for_me", values);
      } else if (action === "edit") {
        prepareSupportMessageEdit(messageId, messageBody, viewerRole);
        return;
      } else return;
      if (tg?.HapticFeedback?.impactOccurred) tg.HapticFeedback.impactOccurred("light");
      const previousScrollTop = root.scrollTop;
      if (viewerRole === "admin") {
        if (!activeSupportThreadId) return;
        const result = await supportRequest("get", { thread_id: activeSupportThreadId });
        renderSupportMessages(root, result.messages || [], "admin", result.thread?.user_last_read_at);
      } else {
        await loadContactConversation(false);
      }
      root.scrollTop = previousScrollTop;
    } catch (_) {
      if (typeof tg?.showAlert === "function") tg.showAlert("Не удалось выполнить действие. Попробуйте ещё раз.");
    } finally {
      actionButton.disabled = false;
    }
  });
}
// Telegram profile links use native anchors so iOS can open them reliably.
function showInAppSupportPopup(title, message, screen) {
  if (typeof tg?.showPopup !== "function") return;
  try {
    tg.showPopup({
      title: t(title),
      message: t(message),
      buttons: [
        { id: "open", type: "default", text: t("Открыть") },
        { id: "dismiss", type: "cancel", text: t("Закрыть") }
      ]
    }, buttonId => {
      if (buttonId === "open") showScreen(screen);
    });
  } catch (_) {}
}
function renderContactUnreadBadge(count) {
  const row = byId("contact-unread-badge");
  if (!row) return;
  const value = Math.max(0, Number(count) || 0);
  row.textContent = value > 99 ? "99+" : String(value);
  row.hidden = value === 0;
  const menuRow = row.closest(".profile-menu-row");
  if (menuRow) menuRow.setAttribute("aria-label", value ? t("Связаться. Новых сообщений: ") + value : t("Связаться"));
}
let contactUnreadRequestId = 0;
let supportUnreadRequestId = 0;
let contactConversationRequestId = 0;
let contactMessageBaseline = null;
let lastContactUnreadCount = null;
let lastSupportUnreadCount = null;
let activeSupportMessageBaseline = null;
let supportInboxListRequestId = 0;
let supportThreadRequestId = 0;

async function loadContactUnreadBadge() {
  if (!tg?.initData || Number(tg?.initDataUnsafe?.user?.id || 0) === ANALYTICS_OWNER_TELEGRAM_ID) return;
  const requestId = ++contactUnreadRequestId;
  try {
    const result = await supportRequest("unread_count");
    if (requestId !== contactUnreadRequestId) return;
    const count = Math.max(0, Number(result.count) || 0);
    if (!byId("screen-contact")?.classList.contains("active") && lastContactUnreadCount !== null && count > lastContactUnreadCount) {
      playSupportNotificationSound();
      if (notificationPreferences.support_replies_enabled !== false) {
        showInAppSupportPopup("Ответ поддержки", "Новое сообщение от команды VPN Finder.", "contact");
      }
    }
    lastContactUnreadCount = count;
    renderContactUnreadBadge(count);
  } catch (_) {}
}
function syncContactKeyboardViewport(scrollToLatest = false) {
  const page = document.documentElement;
  const isContact = page.classList.contains("contact-screen-active");
  const isAdminChat = page.classList.contains("support-inbox-chat-mode");
  if (!isContact && !isAdminChat) return;
  const viewport = window.visualViewport;
  const height = Math.round(viewport?.height || window.innerHeight);
  page.style.setProperty(isContact ? "--contact-viewport-height" : "--support-inbox-viewport-height", height + "px");
  const field = byId(isContact ? "contact-form" : "support-reply-form")?.elements?.message;
  const keyboardOpen = Boolean(field && document.activeElement === field &&
    window.innerHeight - height > 80);
  if (field && !keyboardOpen) {
    window.requestAnimationFrame(() => {
      if (document.activeElement !== field || window.innerHeight - Math.round(window.visualViewport?.height || window.innerHeight) <= 80) {
        collapseSupportChatField(field);
      }
    });
  }
  page.classList.toggle("contact-keyboard-open", isContact && keyboardOpen);
  page.classList.toggle("support-inbox-keyboard-open", isAdminChat && keyboardOpen);
}
function resizeSupportChatField(field) {
  if (!field) return;
  const minHeight = 48;
  const maxHeight = 112;
  // Measure the wrapped text at the collapsed height. A non-empty one-line
  // draft stays pill-shaped; the composer expands only when text needs a
  // second visual line (including a line created by natural word wrapping).
  field.style.setProperty("--composer-input-height", minHeight + "px");
  field.style.overflowY = "hidden";
  const measuredHeight = field.scrollHeight;
  const nextHeight = Math.min(maxHeight, Math.max(minHeight, measuredHeight));
  const isExpanded = measuredHeight > minHeight + 6;
  field.form?.classList.toggle("is-expanded", isExpanded);
  field.form?.classList.toggle("is-collapsed", !isExpanded);
  field.style.setProperty("--composer-input-height", nextHeight + "px");
  field.style.overflowY = measuredHeight > maxHeight ? "auto" : "hidden";
}
function collapseSupportChatField(field) {
  if (!field) return;
  field.style.setProperty("--composer-input-height", "48px");
  field.style.overflowY = "hidden";
  field.form?.classList.remove("is-expanded");
  field.form?.classList.add("is-collapsed");
  field.scrollTop = 0;
}
function clearSupportChatField(field) {
  if (!field) return;
  field.value = "";
  field.defaultValue = "";
  field.rows = 1;
  field.scrollTop = 0;
  field.style.setProperty("--composer-input-height", "48px");
  field.style.overflowY = "hidden";
  field.form?.classList.remove("is-expanded");
  field.form?.classList.add("is-collapsed");
  // Force WebKit to commit the empty value before the height transition.
  void field.offsetHeight;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.setSelectionRange?.(0, 0);
  window.requestAnimationFrame(() => {
    field.style.setProperty("--composer-input-height", "48px");
    void field.offsetHeight;
    window.requestAnimationFrame(() => {
      resizeSupportChatField(field);
      field.scrollTop = 0;
    });
  });
}
function bindSupportChatKeyboardField(field, viewportProperty) {
  if (!field) return;
  field.addEventListener("input", () => resizeSupportChatField(field));
  resizeSupportChatField(field);
  field.addEventListener("focus", () => {
    window.setTimeout(() => syncContactKeyboardViewport(true), 80);
  });
  field.addEventListener("blur", () => {
    window.setTimeout(() => {
      if (document.activeElement !== field) {
        collapseSupportChatField(field);
        document.documentElement.classList.remove("contact-keyboard-open", "support-inbox-keyboard-open");
        document.documentElement.style.removeProperty(viewportProperty);
      }
    }, 180);
  });
}
bindSupportChatKeyboardField(byId("contact-form")?.elements?.message, "--contact-viewport-height");
bindSupportChatKeyboardField(byId("support-reply-form")?.elements?.message, "--support-inbox-viewport-height");
function keepSupportChatInputFocused(formId) {
  const form = byId(formId);
  const field = form?.elements?.message;
  const button = form?.querySelector('.contact-send-button[type="submit"]');
  if (!field || !button) return;
  // On iOS, tapping the submit button can move focus away from the textarea
  // and dismiss the software keyboard. Keep the textarea as the focused control.
  button.addEventListener("pointerdown", event => {
    if (event.pointerType === "touch" && document.activeElement === field) {
      event.preventDefault();
    }
  });
}
keepSupportChatInputFocused("contact-form");
keepSupportChatInputFocused("support-reply-form");
function bindSupportChatSwipeDismiss(formId, surfaceId) {
  const field = byId(formId)?.elements?.message;
  const surface = byId(surfaceId);
  if (!field || !surface) return;
  let start = null;
  surface.addEventListener("touchstart", event => {
    if (event.touches.length !== 1 || document.activeElement !== field ||
        event.target.closest("button, a, [data-no-keyboard-dismiss]")) {
      start = null;
      return;
    }
    start = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }, { passive: true });
  surface.addEventListener("touchend", event => {
    if (!start || event.changedTouches.length !== 1) {
      start = null;
      return;
    }
    const touch = event.changedTouches[0];
    const deltaY = touch.clientY - start.y;
    const deltaX = Math.abs(touch.clientX - start.x);
    start = null;
    const keyboardVisible = window.innerHeight - Math.round(window.visualViewport?.height || window.innerHeight) > 80;
    if (keyboardVisible && deltaY >= 70 && deltaY > deltaX * 1.25) {
      field.blur();
    }
  }, { passive: true });
}
bindSupportChatSwipeDismiss("contact-form", "screen-contact");
bindSupportChatSwipeDismiss("support-reply-form", "support-inbox-messages");

window.visualViewport?.addEventListener("resize", () => syncContactKeyboardViewport(true));
window.visualViewport?.addEventListener("scroll", () => syncContactKeyboardViewport());
window.addEventListener("resize", () => syncContactKeyboardViewport());
tg?.onEvent?.("viewportChanged", () => syncContactKeyboardViewport(true));

// Keep the same Telegram link handling as the working profile username.
const contactBotLink = byId("contact-bot-link");
if (contactBotLink) {
  const supportBotUrl = "https://t.me/vpn_view_bot";
  contactBotLink.href = supportBotUrl;
  contactBotLink.target = "_blank";
  contactBotLink.rel = "noopener noreferrer";
  contactBotLink.onclick = event => {
    if (typeof tg?.openTelegramLink === "function") {
      event.preventDefault();
      tg.openTelegramLink(supportBotUrl);
    }
  };
}

async function loadContactConversation(notifyNewMessages = false) {
  const root = byId("contact-messages");
  if (!root || !tg?.initData) return;
  const requestId = ++contactConversationRequestId;
  try {
    const result = await supportRequest("get");
    if (requestId !== contactConversationRequestId ||
        !byId("screen-contact")?.classList.contains("active")) return;
    const messages = result.messages || [];
    const messageKey = message => String(message.id || (String(message.created_at || "") + "|" + String(message.sender || "") + "|" + String(message.body || "")));
    if (contactMessageBaseline !== null && notifyNewMessages) {
      const previousIndex = messages.findIndex(message => messageKey(message) === contactMessageBaseline);
      const hasNewIncoming = previousIndex >= 0
        ? messages.slice(previousIndex + 1).some(message => message.sender === "admin")
        : messages[messages.length - 1]?.sender === "admin";
      if (hasNewIncoming) playSupportNotificationSound();
    }
    if (messages.length) contactMessageBaseline = messageKey(messages[messages.length - 1]);
    renderSupportMessages(root, messages, "user", result.thread?.admin_last_read_at);
    contactUnreadRequestId++;
    renderContactUnreadBadge(0);
  } catch (_) {}
}
byId("contact-form")?.addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const field = form.elements.message;
  const message = String(field?.value || "").trim();
  if (!message || button.disabled) return;
  // Restore textarea focus synchronously inside the submit gesture so iOS keeps its keyboard open.
  field.focus({ preventScroll: true });
  const plane = button.querySelector(".contact-send-plane");
  if (plane) {
    button.classList.remove("is-sending");
    plane.getAnimations?.().forEach(animation => animation.cancel());
    void plane.offsetWidth;
    plane.addEventListener("animationend", () => button.classList.remove("is-sending"), { once: true });
    button.classList.add("is-sending");
  }
  button.disabled = true;
  try {
    playChatSendSound();
    messageSentHaptic();
    if (supportMessageEditContext?.viewerRole === "user" && form.dataset.editingMessageId) {
      await supportRequest("edit", { message_id: supportMessageEditContext.messageId, message });
      supportMessageEditContext = null;
      delete form.dataset.editingMessageId;
      form.classList.remove("is-editing-message");
      form.querySelector(".support-edit-cancel")?.setAttribute("hidden", "");
      form.querySelector('button[type="submit"]')?.setAttribute("aria-label", t("Отправить"));
    } else {
      await supportRequest("send", { message });
    }
    clearSupportChatField(field);
    await loadContactConversation();
  } catch (_) {
    // Keep the draft in the input so the user can retry.
  } finally {
    button.disabled = false;
  }
});
function renderSupportUnreadBadge(count) {
  const row = byId("support-inbox-menu-row");
  const badge = row?.querySelector(".support-unread-badge");
  if (!row || !badge) return;
  const value = Math.max(0, Number(count) || 0);
  badge.textContent = value > 99 ? "99+" : String(value);
  badge.hidden = value === 0;
  row.setAttribute("aria-label", value ? t("Сообщения. Новых сообщений: ") + value : t("Сообщения"));
}
async function loadSupportUnreadBadge() {
  const isOwner = Number(tg?.initDataUnsafe?.user?.id || 0) === ANALYTICS_OWNER_TELEGRAM_ID;
  if (!isOwner || !tg?.initData) return;
  const requestId = ++supportUnreadRequestId;
  try {
    const result = await supportRequest("unread_count");
    if (requestId !== supportUnreadRequestId) return;
    const count = Math.max(0, Number(result.count) || 0);
    const isViewingThread = byId("screen-support-inbox")?.classList.contains("active") && activeSupportThreadId !== null;
    if (!isViewingThread && lastSupportUnreadCount !== null && count > lastSupportUnreadCount) {
      playSupportNotificationSound();
      showInAppSupportPopup("Новое сообщение", "Вам написали в поддержку VPN Finder.", "support-inbox");
    }
    lastSupportUnreadCount = count;
    renderSupportUnreadBadge(count);
  } catch (_) {}
}
let activeSupportThreadId = null;
function renderSupportThreadList(threads) {
  const root = byId("support-inbox-list");
  if (!root) return;
  root.innerHTML = (threads || []).map(thread => {
    const name = [thread.first_name, thread.last_name].filter(Boolean).join(" ") ||
      (thread.username ? "@" + thread.username : String(thread.telegram_id));
    const preview = (thread.last_message?.sender === "admin" ? t("Вы: ") : "") + (thread.last_message?.body || "");
    const timestamp = thread.last_message?.created_at || thread.last_message_at;
    const unread = Math.max(0, Number(thread.admin_unread_count) || 0);
    return '<button type="button" class="support-thread-row' + (unread > 0 || thread.admin_unread ? ' is-unread' : '') +
      '" data-support-thread="' + esc(thread.id) + '" data-support-name="' + esc(name) + '">' +
      '<span class="support-thread-top"><span class="support-thread-name">' + esc(name) + '</span>' +
      '<time class="support-thread-time">' + esc(formatSupportTime(timestamp, true)) + '</time></span>' +
      '<span class="support-thread-bottom"><span class="support-thread-preview">' + esc(preview) + '</span>' +
      (unread ? '<span class="support-thread-unread">' + (unread > 99 ? "99+" : unread) + '</span>' : '') +
      '</span></button>';
  }).join("");
}
async function loadSupportInbox() {
  const listRequestId = ++supportInboxListRequestId;
  supportThreadRequestId++;
  const row = byId("support-inbox-menu-row");
  const isOwner = Number(tg?.initDataUnsafe?.user?.id || 0) === ANALYTICS_OWNER_TELEGRAM_ID;
  if (row) row.hidden = !isOwner;
  if (!isOwner) return;
  const list = byId("support-inbox-list");
  const conversation = byId("support-inbox-conversation");
  if (conversation) conversation.hidden = true;
  if (list) list.hidden = false;
  document.documentElement.classList.add("support-inbox-list-mode");
  document.documentElement.classList.remove("support-inbox-chat-mode");
  activeSupportThreadId = null;
  try {
    const result = await supportRequest("list");
    if (listRequestId !== supportInboxListRequestId ||
        !byId("screen-support-inbox")?.classList.contains("active") ||
        activeSupportThreadId !== null) return;
    renderSupportThreadList(result.threads);
    supportUnreadRequestId++;
    renderSupportUnreadBadge((result.threads || []).reduce((sum, thread) => sum + (Number(thread.admin_unread_count) || 0), 0));
  } catch (_) {}
}
loadSupportUnreadBadge();
loadContactUnreadBadge();
loadNotificationSettings();
setInterval(() => {
  if (document.visibilityState !== "visible") return;
  loadSupportUnreadBadge();
  if (byId("screen-support-inbox")?.classList.contains("active") && activeSupportThreadId !== null) refreshActiveSupportThread(true);
  if (byId("screen-contact")?.classList.contains("active")) {
    loadContactConversation(true);
  } else {
    loadContactUnreadBadge();
  }
}, 15000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    loadSupportUnreadBadge();
    loadContactUnreadBadge();
    if (byId("screen-contact")?.classList.contains("active")) loadContactConversation(true);
    if (byId("screen-support-inbox")?.classList.contains("active") && activeSupportThreadId !== null) refreshActiveSupportThread(true);
  }
});
async function refreshActiveSupportThread(notifyNewMessages = false) {
  const threadId = activeSupportThreadId;
  if (!threadId || !byId("screen-support-inbox")?.classList.contains("active")) return;
  const requestId = ++supportThreadRequestId;
  try {
    const result = await supportRequest("get", { thread_id: threadId });
    if (requestId !== supportThreadRequestId || activeSupportThreadId !== threadId || !byId("screen-support-inbox")?.classList.contains("active")) return;
    const messages = result.messages || [];
    const key = message => String(message.id || (String(message.created_at || "") + "|" + String(message.sender || "") + "|" + String(message.body || "")));
    if (activeSupportMessageBaseline !== null && notifyNewMessages) {
      const previousIndex = messages.findIndex(message => key(message) === activeSupportMessageBaseline);
      const hasNewIncoming = previousIndex >= 0
        ? messages.slice(previousIndex + 1).some(message => message.sender === "user")
        : messages[messages.length - 1]?.sender === "user";
      if (hasNewIncoming) playSupportNotificationSound();
    }
    if (messages.length) activeSupportMessageBaseline = key(messages[messages.length - 1]);
    renderSupportMessages(byId("support-inbox-messages"), messages, "admin", result.thread?.user_last_read_at);
  } catch (_) {}
}
async function openSupportThread(threadId, name) {
  const requestId = ++supportThreadRequestId;
  activeSupportThreadId = threadId;
  try {
    const result = await supportRequest("get", { thread_id: threadId });
    if (requestId !== supportThreadRequestId ||
        activeSupportThreadId !== threadId ||
        !byId("screen-support-inbox")?.classList.contains("active")) return;
    byId("support-inbox-list").hidden = true;
    byId("support-inbox-conversation").hidden = false;
    document.documentElement.classList.remove("support-inbox-list-mode");
    document.documentElement.classList.add("support-inbox-chat-mode");
    const threadProfile = result.thread?.profile || {};
    const fullName = [threadProfile.first_name || result.thread?.first_name, threadProfile.last_name || result.thread?.last_name].filter(Boolean).join(" ") || name || "";
    const username = String(threadProfile.username || result.thread?.username || "").replace(/^@/, "");
    const avatarUrl = String(threadProfile.photo_url || "");
    const initial = (fullName || username || "П").slice(0, 1).toLocaleUpperCase(appDateLocale());
    const title = byId("support-thread-title");
    title.innerHTML =
      '<span class="support-thread-name-glass">' +
      '<span class="support-thread-header-copy"><strong class="support-thread-header-name">' + esc(fullName) + '</strong>' +
      (username ? '<a class="support-thread-header-username" href="https://t.me/' + encodeURIComponent(username) + '" target="_blank" rel="noopener noreferrer">@' + esc(username) + '</a>' : '') + '</span>' +
      '</span>' +
      '<span class="support-thread-avatar-glass"><span class="support-thread-header-avatar">' +
      (avatarUrl ? '<img src="' + esc(avatarUrl) + '" alt="" referrerpolicy="no-referrer">' : '<span>' + esc(initial) + '</span>') +
      '</span></span>';
    const threadAvatar = title.querySelector(".support-thread-header-avatar img");
    if (threadAvatar) threadAvatar.addEventListener("error", () => {
      const fallback = document.createElement("span");
      fallback.textContent = initial;
      threadAvatar.replaceWith(fallback);
    }, { once: true });
    const messages = result.messages || [];
    const latestMessage = messages[messages.length - 1];
    activeSupportMessageBaseline = latestMessage ? String(latestMessage.id || (String(latestMessage.created_at || "") + "|" + String(latestMessage.sender || "") + "|" + String(latestMessage.body || ""))) : null;
    renderSupportMessages(byId("support-inbox-messages"), messages, "admin", result.thread?.user_last_read_at);
    loadSupportUnreadBadge();
  } catch (_) {}
}
byId("support-inbox-list")?.addEventListener("click", event => {
  const item = event.target.closest("[data-support-thread]");
  if (item) openSupportThread(item.dataset.supportThread, item.dataset.supportName);
});
byId("support-inbox-back")?.addEventListener("click", () => loadSupportInbox());
byId("support-reply-form")?.addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const field = form.elements.message;
  const message = String(field?.value || "").trim();
  if (!activeSupportThreadId || !message || button.disabled) return;
  // Restore textarea focus synchronously inside the submit gesture so iOS keeps its keyboard open.
  field.focus({ preventScroll: true });
  const plane = button.querySelector(".contact-send-plane");
  if (plane) {
    button.classList.remove("is-sending");
    plane.getAnimations?.().forEach(animation => animation.cancel());
    void plane.offsetWidth;
    plane.addEventListener("animationend", () => button.classList.remove("is-sending"), { once: true });
    button.classList.add("is-sending");
  }
  button.disabled = true;
  try {
    const threadId = activeSupportThreadId;
    playChatSendSound();
    messageSentHaptic();
    if (supportMessageEditContext?.viewerRole === "admin" && form.dataset.editingMessageId) {
      await supportRequest("edit", { thread_id: threadId, message_id: supportMessageEditContext.messageId, message });
      supportMessageEditContext = null;
      delete form.dataset.editingMessageId;
      form.classList.remove("is-editing-message");
      form.querySelector(".support-edit-cancel")?.setAttribute("hidden", "");
      form.querySelector('button[type="submit"]')?.setAttribute("aria-label", t("Отправить"));
    } else {
      await supportRequest("reply", { thread_id: threadId, message });
    }
    clearSupportChatField(field);
    if (activeSupportThreadId !== threadId) return;
    const requestId = ++supportThreadRequestId;
    const result = await supportRequest("get", { thread_id: threadId });
    if (requestId !== supportThreadRequestId ||
        activeSupportThreadId !== threadId ||
        !byId("screen-support-inbox")?.classList.contains("active")) return;
    const messages = result.messages || [];
    const latestMessage = messages[messages.length - 1];
    activeSupportMessageBaseline = latestMessage ? String(latestMessage.id || (String(latestMessage.created_at || "") + "|" + String(latestMessage.sender || "") + "|" + String(latestMessage.body || ""))) : null;
    renderSupportMessages(byId("support-inbox-messages"), messages, "admin", result.thread?.user_last_read_at);
  } catch (_) {
  } finally {
    button.disabled = false;
  }
});
byId("provider-form")?.addEventListener("submit", event => {
  event.preventDefault();
  sendProfileInbox("provider", event.currentTarget, "provider-status");
});

loadServices();

// Featured services stay stable; catalog changes only after an explicit user action or data update.
})();


/* Owner promo benefit sheet: open, page navigation and two-stage vertical drag. */
(()=>{
 const tg = window.Telegram?.WebApp;
 const sheet=document.getElementById("owner-benefit-sheet");
 const backdrop=document.getElementById("owner-benefit-backdrop");
 if(!sheet||!backdrop)return;
 // Keep the fixed presentation layer outside transformed screen containers.
 document.body.append(backdrop,sheet);
 const scroll=sheet.querySelector(".owner-benefit-sheet-scroll");
 sheet.setAttribute("tabindex","-1");
 let activePage="catalog",startY=0,lastY=0,dragging=false,ignoreNextPop=false,returnFocus=null;
 const pages=[...sheet.querySelectorAll("[data-benefit-page]")];
 const dots=[...sheet.querySelectorAll("[data-benefit-page-to]")];
 let dotSpringX=1,dotSpringY=1,dotSpringVelocityX=0,dotSpringVelocityY=0,dotSpringFrame=0,dotSpringTarget=null;
 function animateBenefitDotSpring(){
  if(dotSpringFrame)return;
  const tick=()=>{
   dotSpringVelocityX=(dotSpringVelocityX+(1-dotSpringX)*0.14)*0.72;
   dotSpringVelocityY=(dotSpringVelocityY+(1-dotSpringY)*0.14)*0.72;
   dotSpringX+=dotSpringVelocityX;
   dotSpringY+=dotSpringVelocityY;
   if(dotSpringTarget?.isConnected){
    dotSpringTarget.style.setProperty("--benefit-dot-spring-x",dotSpringX.toFixed(4));
    dotSpringTarget.style.setProperty("--benefit-dot-spring-y",dotSpringY.toFixed(4));
   }
   if(Math.abs(dotSpringVelocityX)<0.00008&&Math.abs(dotSpringVelocityY)<0.00008&&
      Math.abs(dotSpringX-1)<0.0003&&Math.abs(dotSpringY-1)<0.0003){
    dotSpringX=1;dotSpringY=1;dotSpringVelocityX=0;dotSpringVelocityY=0;
    if(dotSpringTarget?.isConnected){
     dotSpringTarget.style.setProperty("--benefit-dot-spring-x","1");
     dotSpringTarget.style.setProperty("--benefit-dot-spring-y","1");
    }
    dotSpringFrame=0;
    return;
   }
   dotSpringFrame=requestAnimationFrame(tick);
  };
  dotSpringFrame=requestAnimationFrame(tick);
 }
 function setPage(key){
  if(!pages.some(p=>p.dataset.benefitPage===key))return;
  const changed=key!==activePage;
  activePage=key;
  window.setOwnerBenefitHeroAnimation?.(key);
  pages.forEach(p=>p.classList.toggle("is-active",p.dataset.benefitPage===key));
  dots.forEach(d=>d.classList.toggle("is-active",d.dataset.benefitPageTo===key));
  if(changed){
   if(dotSpringTarget&&dotSpringTarget!==dots.find(d=>d.dataset.benefitPageTo===key)){
    dotSpringTarget.style.removeProperty("--benefit-dot-spring-x");
    dotSpringTarget.style.removeProperty("--benefit-dot-spring-y");
   }
   dotSpringTarget=dots.find(d=>d.dataset.benefitPageTo===key)||null;
   dotSpringVelocityX+=0.12;
   dotSpringVelocityY-=0.045;
   animateBenefitDotSpring();
  }
  const title=sheet.querySelector(".owner-benefit-page.is-active h2");
  sheet.querySelectorAll(".owner-benefit-page h2").forEach(heading=>heading.removeAttribute("id"));
  if(title)title.id="owner-benefit-title";
  scroll.scrollTop=0;
 }
 function open(key,trigger){
  returnFocus=trigger instanceof HTMLElement?trigger:(document.activeElement instanceof HTMLElement?document.activeElement:null);
  const benefitCta=sheet.querySelector(".owner-benefit-sheet-cta span");
  if(benefitCta)benefitCta.textContent=window.finderGetOwnerPromoPlanLabel?.() || "Подключить сервис";
  window.finderSetNativeButton?.("hidden");
  setPage(key);backdrop.hidden=false;sheet.setAttribute("aria-hidden","false");
  requestAnimationFrame(()=>{
   backdrop.classList.add("is-visible");
   sheet.classList.add("is-open");
   document.body.classList.add("owner-benefit-sheet-open");
   try{sheet.focus({preventScroll:true});}catch(_){}
  });
  try{tg?.BackButton?.show();}catch(_){}
  if(!history.state?.ownerBenefitSheet){history.pushState({...(history.state||{}),ownerBenefitSheet:true},"","#benefit");}
 }
 function close(fromPop=false){
  if(!sheet.classList.contains("is-open"))return;
  sheet.classList.remove("is-open","is-expanded");backdrop.classList.remove("is-visible");
  window.pauseOwnerBenefitHeroAnimation?.();
  sheet.setAttribute("aria-hidden","true");document.body.classList.remove("owner-benefit-sheet-open");
  if(document.getElementById("screen-owner-promo")?.classList.contains("active"))window.finderSetNativeButton?.("hidden");
  window.setTimeout(()=>{
   if(sheet.classList.contains("is-open"))return;
   backdrop.hidden=true;
   if(returnFocus?.isConnected){try{returnFocus.focus({preventScroll:true});}catch(_){}}
   returnFocus=null;
  },390);
  try{
   if(document.getElementById("screen-owner-promo")?.classList.contains("active"))tg?.BackButton?.show();
   else tg?.BackButton?.hide();
  }catch(_){}
  if(!fromPop&&history.state?.ownerBenefitSheet){ignoreNextPop=true;history.back();}
 }
 function expand(value){const changed=sheet.classList.contains("is-expanded")!==value;sheet.classList.toggle("is-expanded",value);if(changed){try{tg?.HapticFeedback?.selectionChanged();}catch(_){}}}
 sheet.addEventListener("finder-benefit-back",()=>{try{tg?.HapticFeedback?.impactOccurred?.("light");}catch(_){}close();});
 document.addEventListener("keydown",event=>{
  if(!sheet.classList.contains("is-open"))return;
  if(event.key==="Escape"){
   event.preventDefault();
   close();
   return;
  }
  if(event.key!=="Tab")return;
  const focusable=[...sheet.querySelectorAll('button:not(:disabled),a[href],[tabindex]:not([tabindex="-1"])')]
   .filter(element=>element.getClientRects().length>0);
  if(!focusable.length){event.preventDefault();sheet.focus({preventScroll:true});return;}
  const first=focusable[0],last=focusable[focusable.length-1];
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
 });
 document.addEventListener("click",e=>{
  const trigger=e.target.closest("[data-owner-benefit]");
  if(trigger){e.preventDefault();open(trigger.dataset.ownerBenefit,trigger);return;}
  if(e.target===backdrop){e.preventDefault();close();return;}
  const dot=e.target.closest("[data-benefit-page-to]");
  if(dot){setPage(dot.dataset.benefitPageTo);}
 });
 window.addEventListener("popstate",()=>{
  if(ignoreNextPop){ignoreNextPop=false;return;}
  // Keep iOS edge-swipe/browser history gestures from dismissing the presentation.
  if(sheet.classList.contains("is-open")){
   history.pushState({...(history.state||{}),ownerBenefitSheet:true},"","#benefit");
  }
 });
 const handle=sheet.querySelector(".owner-benefit-sheet-grabber");
 handle.addEventListener("touchstart",e=>{startY=lastY=e.touches[0].clientY;dragging=true;sheet.style.transition="none";},{passive:true});
 handle.addEventListener("touchmove",e=>{if(!dragging)return;lastY=e.touches[0].clientY;},{passive:true});
 handle.addEventListener("touchend",()=>{if(!dragging)return;dragging=false;sheet.style.transition="";const delta=lastY-startY;if(delta < -28)expand(true);else if(delta>28){try{tg?.HapticFeedback?.impactOccurred?.("light");}catch(_){}close(false,true);}},{passive:true});
 sheet.addEventListener("touchstart",e=>{if(scroll.scrollTop===0){startY=e.touches[0].clientY;dragging=true;}},{passive:true});
 sheet.addEventListener("touchend",e=>{if(!dragging)return;dragging=false;const delta=e.changedTouches[0].clientY-startY;if(delta < -90)expand(true);else if(delta>90&&scroll.scrollTop<=0){try{tg?.HapticFeedback?.impactOccurred?.("light");}catch(_){}close(false,true);}},{passive:true});
 sheet.addEventListener("touchcancel",()=>{dragging=false;},{passive:true});
 // Contain vertical edge gestures inside the presentation when a page has no scroll range.
 // This prevents short final pages from passing the same swipe to the screen underneath.
 let verticalStart=null;
 sheet.addEventListener("touchstart",e=>{
  if(e.touches.length!==1){verticalStart=null;return;}
  const t=e.touches[0];
  verticalStart={x:t.clientX,y:t.clientY};
 },{capture:true,passive:true});
 sheet.addEventListener("touchmove",e=>{
  if(!verticalStart||e.touches.length!==1)return;
  const t=e.touches[0],dx=t.clientX-verticalStart.x,dy=t.clientY-verticalStart.y;
  if(Math.abs(dy)<8||Math.abs(dy)<=Math.abs(dx)*1.15)return;
  const target=e.target instanceof Element?e.target:null;
  const inScroll=!!target?.closest(".owner-benefit-sheet-scroll");
  const maxScroll=Math.max(0,scroll.scrollHeight-scroll.clientHeight);
  const atTop=scroll.scrollTop<=0;
  const atBottom=scroll.scrollTop>=maxScroll-1;
  const blocked=!inScroll||maxScroll<=1||(dy>0&&atTop)||(dy<0&&atBottom);
  if(blocked){e.preventDefault();e.stopPropagation();}
 },{capture:true,passive:false});
 sheet.addEventListener("touchend",()=>{verticalStart=null;},{capture:true,passive:true});
 sheet.addEventListener("touchcancel",()=>{verticalStart=null;},{capture:true,passive:true});
 // Horizontal gestures switch presentation pages; browser/app back gestures stay contained.
 let horizontalStart=null,horizontalDelta=0,horizontalLocked=false;
 sheet.addEventListener("touchstart",e=>{
  if(e.touches.length!==1){horizontalStart=null;horizontalLocked=false;return;}
  horizontalStart={x:e.touches[0].clientX,y:e.touches[0].clientY};
  horizontalDelta=0;horizontalLocked=false;
 },{capture:true,passive:true});
 sheet.addEventListener("touchmove",e=>{
  if(!horizontalStart||e.touches.length!==1)return;
  const dx=e.touches[0].clientX-horizontalStart.x;
  const dy=e.touches[0].clientY-horizontalStart.y;
  if(Math.abs(dx)>9&&Math.abs(dx)>Math.abs(dy)*1.15){
   horizontalLocked=true;horizontalDelta=dx;
   e.preventDefault();e.stopPropagation();
  }
 },{capture:true,passive:false});
 sheet.addEventListener("touchend",e=>{
  if(horizontalStart&&horizontalLocked&&Math.abs(horizontalDelta)>48){
   const index=pages.findIndex(p=>p.dataset.benefitPage===activePage);
   const next=index+(horizontalDelta<0?1:-1);
   if(next>=0&&next<pages.length){setPage(pages[next].dataset.benefitPage);try{tg?.HapticFeedback?.selectionChanged();}catch(_){}}
  }
  horizontalStart=null;horizontalDelta=0;horizontalLocked=false;
 },{capture:true,passive:true});
 sheet.addEventListener("touchcancel",()=>{horizontalStart=null;horizontalDelta=0;horizontalLocked=false;},{capture:true,passive:true});
})();


// Owner promo haptics: feedback only after a completed activation.
(()=>{
 const promoTelegram=window.Telegram?.WebApp;
 const feedbackFor=(element,kind)=>{
  if(kind==="selection"&&element.getAttribute("aria-checked")==="true")return;
  try{
   const feedback=promoTelegram?.HapticFeedback;
   if(kind==="selection"&&typeof feedback?.selectionChanged==="function")feedback.selectionChanged();
   else if(typeof feedback?.impactOccurred==="function")feedback.impactOccurred("light");
   else feedback?.selectionChanged?.();
  }catch(error){console.warn("[VPN Finder] Promo haptic unavailable:",error);}
 };
 const resolve=(target)=>{
  if(!(target instanceof Element))return null;
  const plan=target.closest("#screen-owner-promo [data-owner-plan]");
  if(plan)return {element:plan,kind:"selection"};
  const action=target.closest(
   "#screen-owner-promo button:not(:disabled),"+
   "#screen-owner-promo a[href],"+
   "#owner-benefit-sheet button:not(:disabled),"+
   "#owner-benefit-sheet a[href],"+
   "#owner-benefit-backdrop"
  );
  if(!action)return null;
  return {element:action,kind:action.matches("[data-benefit-page-to]")?"selection":"impact"};
 };
 // A click is emitted after the user actually activates an item.
 document.addEventListener("click",event=>{
  const item=resolve(event.target);
  if(item)feedbackFor(item.element,item.kind);
 },{capture:true});
})();

// Owner promo tariff indicator uses the same damped spring constants and impulse as the navigation lens.
let promoRadioSpringFrame = 0;
let promoRadioSpringX = 1;
let promoRadioSpringY = 1;
let promoRadioSpringVelocityX = 0;
let promoRadioSpringVelocityY = 0;
let promoRadioSpringTarget = null;
function triggerPromoRadioSpring(radio) {
  if (!radio) return;
  if (promoRadioSpringTarget && promoRadioSpringTarget !== radio) {
    promoRadioSpringTarget.style.setProperty("--promo-radio-scale-x", "1");
      promoRadioSpringTarget.style.setProperty("--promo-radio-scale-y", "1");
    promoRadioSpringX = 1;
    promoRadioSpringY = 1;
    promoRadioSpringVelocityX = 0;
    promoRadioSpringVelocityY = 0;
  }
  promoRadioSpringTarget = radio;
  promoRadioSpringVelocityX += 0.12;
  promoRadioSpringVelocityY -= 0.045;
  if (promoRadioSpringFrame) return;
  const stiffness = 0.15;
  const damping = 0.75;
  const tick = () => {
    if (!promoRadioSpringTarget?.isConnected) {
      promoRadioSpringFrame = 0;
      promoRadioSpringTarget = null;
      return;
    }
    promoRadioSpringVelocityX = (promoRadioSpringVelocityX + (1 - promoRadioSpringX) * stiffness) * damping;
    promoRadioSpringVelocityY = (promoRadioSpringVelocityY + (1 - promoRadioSpringY) * stiffness) * damping;
    promoRadioSpringX += promoRadioSpringVelocityX;
    promoRadioSpringY += promoRadioSpringVelocityY;
    if (Math.abs(promoRadioSpringVelocityX) < 0.00008 &&
        Math.abs(promoRadioSpringVelocityY) < 0.00008 &&
        Math.abs(promoRadioSpringX - 1) < 0.0003 &&
        Math.abs(promoRadioSpringY - 1) < 0.0003) {
      promoRadioSpringX = 1;
      promoRadioSpringY = 1;
      promoRadioSpringVelocityX = 0;
      promoRadioSpringVelocityY = 0;
      promoRadioSpringTarget.style.setProperty("--promo-radio-scale-x", "1");
      promoRadioSpringTarget.style.setProperty("--promo-radio-scale-y", "1");
      promoRadioSpringTarget = null;
      promoRadioSpringFrame = 0;
      return;
    }
    promoRadioSpringTarget.style.setProperty("--promo-radio-scale-x", promoRadioSpringX.toFixed(4));
    promoRadioSpringTarget.style.setProperty("--promo-radio-scale-y", promoRadioSpringY.toFixed(4));
    promoRadioSpringFrame = requestAnimationFrame(tick);
  };
  if (!promoRadioSpringFrame) promoRadioSpringFrame = requestAnimationFrame(tick);
}

// Owner promo plan selector: keep the selected term and CTA label in sync.
document.addEventListener("click", event => {
  if (!(event.target instanceof Element)) return;
  const plan = event.target.closest("#screen-owner-promo [data-owner-plan]");
  if (!plan) return;
  event.preventDefault();
  const screen = plan.closest("#screen-owner-promo");
  if (!screen || plan.getAttribute("aria-checked") === "true") return;

  const price = String(plan.dataset.price || "").trim();
  const period = String(plan.dataset.period || "").trim();
  if (!/^\d+$/.test(price) || !period) {
    console.warn("[VPN Finder] Invalid owner promo plan data:", plan);
    return;
  }

  const rows = screen.querySelectorAll("[data-owner-plan]");
  rows.forEach(item => {
    const selected = item === plan;
    item.classList.toggle("is-selected", selected);
    item.setAttribute("aria-checked", selected ? "true" : "false");
  });
  triggerPromoRadioSpring(plan.querySelector(".owner-promo-radio"));

  const formattedPrice = price.replace(/(\d)(?=(\d{3})+(?!\d))/g, "$1 ");
  const label = screen.querySelector("#owner-promo-cta span");
  if (label) label.textContent = `Подключить за ${formattedPrice} ₽ на ${period}`;
  const benefitLabel = document.querySelector("#owner-benefit-sheet .owner-benefit-sheet-cta span");
  if (benefitLabel) benefitLabel.textContent = `Подключить за ${formattedPrice} ₽ на ${period}`;
  if (document.getElementById("screen-owner-promo")?.classList.contains("active")) setNativeButton("hidden");
});


// Owner promo compact title appears after scrolling, like Telegram Premium.
const updateOwnerPromoScrollTitle = () => {
  const screen = document.getElementById("screen-owner-promo");
  if (!screen) return;
  screen.classList.toggle("is-scrolled", window.scrollY > 250 && screen.classList.contains("active"));
};
window.addEventListener("scroll", updateOwnerPromoScrollTitle, { passive: true });
