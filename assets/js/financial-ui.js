(() => {
  const tg = window.Telegram?.WebApp;
  const config = window.FinderSupabaseConfig;
  const root = document.getElementById("finder-financial-content");
  if (!root || !config?.url || !config?.publishableKey) return;

  const base = config.url.replace(/\/$/, "") + "/functions/v1/";
  const profileEndpoint = base + "telegram-profile";
  const financialEndpoint = base + "financial-core";
  let loading = false;
  let active = false;
  let loaded = false;
  let loadedAt = 0;
  let profile = null;

  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[ch]);
  const locale = () => window.finderGetLanguage?.() === "en" ? "en-US" : "ru-RU";
  const money = value => new Intl.NumberFormat(locale(), {
    style:"currency", currency:"RUB", minimumFractionDigits:2, maximumFractionDigits:2
  }).format(Number(value || 0));
  const amount = value => Number.isFinite(Number(value)) ? Number(value) : 0;

  function renderIdentity(data = profile) {
    const user = tg?.initDataUnsafe?.user || {};
    const name = document.getElementById("partner-dashboard-user-name");
    const username = document.getElementById("partner-dashboard-user-username");
    const photo = document.getElementById("partner-dashboard-user-photo");
    const fallback = document.getElementById("partner-dashboard-user-fallback");
    if (!name || !username || !photo || !fallback) return;
    const displayName = String(data?.display_name || [user.first_name,user.last_name].filter(Boolean).join(" ") || "Пользователь").trim();
    const handle = String(data?.username || user.username || "").replace(/^@/,"").trim();
    const image = String(data?.photo_url || user.photo_url || "").trim();
    name.textContent = displayName;
    username.textContent = handle ? "@" + handle : "";
    username.hidden = !handle;
    fallback.textContent = displayName.slice(0,1).toLocaleUpperCase(locale()) || "П";
    photo.onerror = () => { photo.hidden = true; fallback.hidden = false; };
    photo.onload = () => { photo.hidden = false; fallback.hidden = true; };
    if (image && photo.getAttribute("src") !== image) photo.src = image;
    else if (!image) { photo.removeAttribute("src"); photo.hidden = true; fallback.hidden = false; }
  }

  async function ensureProfile() {
    if (!tg?.initData) throw new Error("Откройте Finder через Telegram.");
    const response = await fetch(profileEndpoint, {
      method:"POST",
      headers:{"apikey":config.publishableKey,"Content-Type":"application/json"},
      body:JSON.stringify({initData:tg.initData})
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok || !data.profile) throw new Error(data?.error || "Не удалось загрузить профиль.");
    profile = data.profile;
    renderIdentity();
  }

  async function api(action) {
    const response = await fetch(financialEndpoint, {
      method:"POST",
      headers:{"apikey":config.publishableKey,"Content-Type":"application/json"},
      body:JSON.stringify({action,initData:tg.initData})
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) throw new Error(data?.error || "Финансовый раздел временно недоступен.");
    return data;
  }

  function transactionTitle(row) {
    const tx = Array.isArray(row.financial_transactions) ? row.financial_transactions[0] : row.financial_transactions;
    const type = tx?.transaction_type || "";
    return ({
      wallet_topup:"Пополнение баланса",
      service_payment:"Оплата сервиса",
      adjustment:"Корректировка",
      refund:"Возврат средств"
    })[type] || tx?.description || "Операция Finder";
  }

  function renderHistory(entries) {
    const rows = (Array.isArray(entries) ? entries : []).filter(row => {
      const account = Array.isArray(row.financial_accounts) ? row.financial_accounts[0] : row.financial_accounts;
      return row.currency === "RUB" && account?.account_type === "user_available";
    }).slice(0,8);
    if (!rows.length) return '<div class="finder-financial-empty">Операций пока нет.</div>';
    return '<div class="finder-financial-history">' + rows.map(row => {
      const incoming = row.side === "credit";
      const signed = (incoming ? "+" : "−") + money(row.amount);
      const tx = Array.isArray(row.financial_transactions) ? row.financial_transactions[0] : row.financial_transactions;
      const date = tx?.created_at || row.created_at;
      const dateLabel = date && Number.isFinite(Date.parse(date))
        ? new Date(date).toLocaleString(locale(),{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})
        : "";
      return '<article class="finder-financial-row"><div class="finder-financial-row-copy"><strong>' +
        esc(transactionTitle(row)) + '</strong><span>' + esc(dateLabel) +
        '</span></div><strong class="finder-financial-row-amount' + (incoming ? ' is-incoming' : '') + '">' +
        esc(signed) + '</strong></article>';
    }).join("") + '</div>';
  }

  function render(summary, history) {
    const accounts = Array.isArray(summary.accounts) ? summary.accounts : [];
    const available = accounts.find(row => row.currency === "RUB" && row.account_type === "user_available");
    const reserved = accounts.find(row => row.currency === "RUB" && row.account_type === "user_reserved");
    const availableAmount = amount(available?.balance_amount);
    const reservedAmount = amount(reserved?.balance_amount);
    root.innerHTML =
      '<section class="finder-financial-card">' +
        '<div class="finder-financial-card-head"><span>Доступно</span><small class="finder-financial-mode">RUB</small></div>' +
        '<strong class="finder-financial-balance">' + esc(money(availableAmount)) + '</strong>' +
        '<span class="finder-financial-reserved">Зарезервировано: ' + esc(money(reservedAmount)) + '</span>' +
      '</section>' +
      '<section class="finder-financial-section"><h2>История операций</h2>' + renderHistory(history.entries) + '</section>' +
      '<button class="finder-financial-retry" type="button" data-financial-refresh>Обновить</button>';
    root.querySelector("[data-financial-refresh]")?.addEventListener("click",() => load(true));
  }

  async function load(force = false) {
    if (loading || !active) return;
    if (!force && loaded && Date.now() - loadedAt < 30000) return;
    loading = true;
    if (!loaded) root.innerHTML = '<div class="loading-state"><span class="loader"></span></div>';
    try {
      await ensureProfile();
      const [summary, history] = await Promise.all([api("summary"),api("history")]);
      render(summary,history);
      loaded = true;
      loadedAt = Date.now();
    } catch (error) {
      root.innerHTML = '<div class="finder-financial-error">' + esc(error.message || "Не удалось загрузить баланс.") +
        '</div><button class="finder-financial-retry" type="button" data-financial-refresh>Повторить</button>';
      root.querySelector("[data-financial-refresh]")?.addEventListener("click",() => load(true));
    } finally { loading = false; }
  }

  window.addEventListener("finder:telegram-profile-updated", event => {
    profile = event.detail || profile;
    renderIdentity();
  });

  const screen = document.getElementById("screen-partner-dashboard");
  const profileScreen = document.getElementById("screen-profile");
  if (!screen || !profileScreen) return;
  function syncScreens() {
    const cabinetActive = screen.classList.contains("active");
    const shouldLoad = cabinetActive || profileScreen.classList.contains("active");
    if (shouldLoad && !active) { active = true; load(); }
    else if (!shouldLoad && active) active = false;
    if (cabinetActive && loaded) load();
  }
  const observer = new MutationObserver(syncScreens);
  observer.observe(screen,{attributes:true,attributeFilter:["class"]});
  observer.observe(profileScreen,{attributes:true,attributeFilter:["class"]});
  syncScreens();
})();