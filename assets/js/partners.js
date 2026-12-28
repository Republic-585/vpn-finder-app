(() => {
  const tg = window.Telegram?.WebApp;
  const base = "https://januqesxribuqzmmmdun.supabase.co/functions/v1/";
  const endpoint = base + "partner-portal";
  const profileEndpoint = base + "telegram-profile";
  const $ = (id) => document.getElementById(id);
  const userId = Number(tg?.initDataUnsafe?.user?.id || 0);
  const isOwner = userId === 7838131644;
  let currentDashboard = null;
  let dashboardTab = "services";
  let applicationListTab = "active";
  let currentApplication = null;
  let currentAdmin = null;
  let entryLoading = false;
  let dashboardLoading = false;
  let dashboardRequest = null;
  let dashboardLoadedAt = 0;
  let adminLoading = false;
  let step = 1;
  const stepNames = ["Сервис", "Характеристики", "Партнёрство", "Контакт"];

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[ch]);
  const fmt = value => new Intl.NumberFormat(window.finderGetLanguage?.() === "en" ? "en-US" : "ru-RU").format(Number(value || 0));
  const statusText = value => ({
    draft:"Черновик",submitted:"Отправлена",reviewing:"На проверке",
    changes_requested:"Нужны изменения",approved:"Одобрена",published:"Опубликована",
    rejected:"Отклонена",pending:"На модерации",active:"Активен",paused:"Приостановлен",expired:"Срок истёк",
    suspended:"Приостановлен",invited:"Приглашение",revoked:"Отозвано"
  }[value] || "В обработке");
  const statusClass = value => ["active","published"].includes(value) ? "is-active" : ["pending","submitted","reviewing","approved","changes_requested"].includes(value) ? "is-pending" : "";
  function renderDashboardIdentity(profile = null) {
    const user = tg?.initDataUnsafe?.user || {};
    const nameNode = $("partner-dashboard-user-name");
    const usernameNode = $("partner-dashboard-user-username");
    const photoNode = $("partner-dashboard-user-photo");
    const fallbackNode = $("partner-dashboard-user-fallback");
    if (!nameNode || !usernameNode || !photoNode || !fallbackNode) return;
    const profileName = String(profile?.display_name || $("profile-name")?.textContent || "").trim();
    const telegramName = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
    const displayName = profileName && !["Откройте приложение через Telegram", "Не удалось загрузить профиль"].includes(profileName)
      ? profileName : (telegramName || "Пользователь");
    const profileUsername = String(profile?.username || $("profile-username")?.textContent || user.username || "").replace(/^@/, "").trim();
    const photoUrl = String(profile?.photo_url || $("profile-photo")?.getAttribute("src") || user.photo_url || "").trim();
    nameNode.textContent = displayName;
    usernameNode.textContent = profileUsername ? "@" + profileUsername : "";
    usernameNode.hidden = !profileUsername;
    fallbackNode.textContent = (displayName.trim().slice(0, 1) || "П").toLocaleUpperCase("ru-RU");
    photoNode.onerror = () => { photoNode.hidden = true; fallbackNode.hidden = false; };
    photoNode.onload = () => { photoNode.hidden = false; fallbackNode.hidden = true; };
    if (photoUrl && photoNode.getAttribute("src") !== photoUrl) photoNode.src = photoUrl;
    else if (!photoUrl) {
      photoNode.removeAttribute("src");
      photoNode.hidden = true;
      fallbackNode.hidden = false;
    }
  }
  window.addEventListener("finder:telegram-profile-updated", event => renderDashboardIdentity(event.detail || null));
  function feedback(id, message, error = false) {
    const node = $(id);
    if (!node) return;
    node.textContent = message || "";
    node.style.color = error ? "#FF777B" : "";
  }
  function haptic() {
    try { tg?.HapticFeedback?.selectionChanged(); } catch (_) {}
  }
  async function ensureProfile() {
    if (!tg?.initData) throw new Error("Откройте Mini App через Telegram.");
    const response = await fetch(profileEndpoint, {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({initData:tg.initData})
    });
    const result = await response.json().catch(()=>null);
    if (!response.ok || !result?.ok) throw new Error(result?.error || "Не удалось подтвердить Telegram.");
  }
  async function api(action, values = {}) {
    await ensureProfile();
    const response = await fetch(endpoint, {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({initData:tg.initData,action,...values})
    });
    const result = await response.json().catch(()=>null);
    if (!response.ok || !result?.ok) throw new Error(result?.error || "Не удалось выполнить запрос.");
    return result;
  }
  function showEntryState(state) {
    $("partner-entry-guest").hidden = state !== "guest";
    $("partner-entry-member").hidden = state !== "member";
    $("partner-entry-application").hidden = state !== "application";
    const cabinetButton = $("partner-dashboard-open");
    const cabinetWrap = $("partner-header-cabinet");
    const cabinetMenu = $("partner-cabinet-menu-row");
    const cabinetGroup = $("profile-cabinet-group");
    if (cabinetMenu) cabinetMenu.hidden = false;
    if (cabinetGroup) cabinetGroup.hidden = false;
    if (cabinetWrap) cabinetWrap.hidden = false;
    if (cabinetButton) {
      cabinetButton.hidden = false;
      cabinetButton.removeAttribute("aria-hidden");
      if (state !== "member") cabinetButton.removeAttribute("data-go");
    }
  }
  function getDashboardData(force = false) {
    if (dashboardRequest) return dashboardRequest;
    if (!force && currentDashboard && Date.now() - dashboardLoadedAt < 30000) return Promise.resolve(currentDashboard);
    dashboardRequest = api("dashboard").then(data => {
      currentDashboard = data;
      dashboardLoadedAt = Date.now();
      return data;
    }).finally(() => { dashboardRequest = null; });
    return dashboardRequest;
  }
  async function loadEntry() {
    if (entryLoading) return;
    entryLoading = true;
    feedback("partner-entry-status","");
    try {
      const data = await getDashboardData();
      const app = data.applications?.[0];
      currentApplication = ["changes_requested","draft"].includes(app?.status) ? app : null;
      if (data.memberships?.length) {
        showEntryState("member");
        const cabinetActive=(data.memberships||[]).length>0;
        const cabinetButton=$("partner-dashboard-open");
        if(cabinetButton){
          cabinetButton.hidden=false;
          $("partner-header-cabinet")?.removeAttribute("hidden");
          cabinetButton.disabled=false;
          if(cabinetActive)cabinetButton.dataset.go="partner-dashboard";
          else cabinetButton.removeAttribute("data-go");
        }
        const update=$("partner-entry-member-update");
        if(currentApplication&&update){
          const draft=app.status==="draft";
          update.hidden=false;
          update.innerHTML='<strong>'+esc(app.service_name)+'</strong><span class="partner-status is-pending">'+esc(statusText(app.status))+'</span><p>'+esc(app.admin_note||(draft?"Оплата не завершена. Продолжите заявку, чтобы открыть счёт.":"Нужно внести изменения."))+'</p><button class="partner-secondary-button" type="button" data-action="partner-edit-application">'+(draft?"Продолжить заявку":"Исправить заявку")+'</button>';
        }else if(update){update.hidden=true;update.innerHTML="";}
      } else {
        if (app) {
          showEntryState("application");
          $("partner-entry-application").innerHTML =
            '<strong>' + esc(app.service_name) + '</strong>' +
            '<span class="partner-status ' + statusClass(app.status) + '">' + esc(statusText(app.status)) + '</span>' +
            '<p>' + esc(app.admin_note || (app.status === "changes_requested" ? "Нужно внести изменения." : app.status === "draft" ? "Оплата не завершена. Продолжите заявку, чтобы открыть счёт." : "Мы проверяем заявку. Статус обновится здесь.")) + '</p>' +
            (["changes_requested","draft"].includes(app.status) ? '<button class="partner-secondary-button" type="button" data-action="partner-edit-application">'+(app.status === "draft" ? "Продолжить заявку" : "Исправить заявку")+'</button>' : "");
        } else showEntryState("guest");
      }
    } catch (error) {
      showEntryState("guest");
      feedback("partner-entry-status",error.message,true);
    } finally { entryLoading = false; }
  }
  function serviceStats(stats, id) {
    return (stats || []).find(x => x.service_id === id) || {views:0,clicks:0,unique_clicks:0,conversions:0};
  }
  function dashboardTotals(groups) {
    return (groups || []).reduce((total, group) => {
      (group.stats || []).forEach(item => {
        total.views += Number(item.views || 0); total.clicks += Number(item.clicks || 0);
        total.unique += Number(item.unique_clicks || 0); total.conversions += Number(item.conversions || 0);
      });
      total.services += (group.services || []).length;
      total.active += (group.links || []).filter(item => item.status === "active").length;
      return total;
    }, {services:0,active:0,views:0,clicks:0,unique:0,conversions:0});
  }
  function dashboardTabButton(key, label, count) {
    return '<button type="button" class="partner-dashboard-tab'+(dashboardTab===key?' is-active':'')+'" data-action="partner-dashboard-tab" data-tab="'+key+'" aria-pressed="'+(dashboardTab===key?'true':'false')+'"><span>'+label+'</span>'+(count?'<span class="partner-dashboard-tab-count">'+fmt(count)+'</span>':'')+'</button>';
  }
  function renderDashboardContent() {
    const root = $("partner-dashboard-content"), data = currentDashboard;
    if (!root || !data) return;
    const groups = data.memberships || [];
    renderDashboardIdentity();
    if (!groups.length) { root.innerHTML = '<div class="partner-empty">Кабинет пока недоступен.</div>'; return; }
    const totals = dashboardTotals(groups), applications = data.applications || [];
    const activeStatuses = ["draft","submitted","reviewing","pending","changes_requested"];
    const historyStatuses = ["approved","published","rejected"];
    const activeApplications = applications.filter(app => activeStatuses.includes(app.status));
    const historyApplications = applications.filter(app => historyStatuses.includes(app.status));
    const overview = '<div class="partner-dashboard-overview"><div class="partner-dashboard-overview-main"><span>Мои сервисы</span><strong>'+fmt(totals.services)+'</strong><small>'+fmt(totals.active)+' активных</small></div><div class="partner-dashboard-overview-side"><div><strong>'+fmt(activeApplications.length)+'</strong><span>Активные заявки</span></div><div><strong>'+fmt(totals.views)+'</strong><span>Просмотры</span></div></div></div>';
    const serviceGroups = groups.map(group => {
      const cards = (group.services || []).map(service => {
        const stat = serviceStats(group.stats, service.id), link = (group.links || []).find(x => x.service_id === service.id) || {};
        const status = link.status === "active" ? "active" : (link.status || "pending");
        const logo = service.logo_url ? '<img class="partner-dashboard-service-logo" src="'+esc(service.logo_url)+'" alt="" loading="lazy">' : '<span class="partner-dashboard-service-logo partner-dashboard-service-fallback">'+esc((service.name || "F").trim().slice(0,1).toUpperCase())+'</span>';
        const details = [service.min_price!==null&&service.min_price!==undefined?String(service.min_price)+" "+(service.price_currency||"RUB"):"",service.devices_limit?service.devices_limit+" устройств":"",service.countries_count?service.countries_count+" стран":""].filter(Boolean).join(" · ");
        return '<article class="partner-dashboard-service"><div class="partner-dashboard-service-top">'+logo+'<div class="partner-dashboard-service-title"><strong>'+esc(service.name)+'</strong><span class="partner-status '+statusClass(status)+'">'+esc(statusText(status))+'</span></div></div><div class="partner-dashboard-service-metrics"><span><strong>'+fmt(stat.views)+'</strong> просмотров</span><span><strong>'+fmt(stat.clicks)+'</strong> переходов</span></div>'+(details?'<p class="partner-dashboard-service-meta">'+esc(details)+'</p>':"")+'<div class="partner-action-row"><button type="button" data-action="partner-edit" data-service-id="'+esc(service.id)+'" data-partner-id="'+esc(group.partner.id)+'">Изменить карточку</button></div></article>';
      }).join("");
      return '<section class="partner-dashboard-group"><h2>'+esc(group.partner.name)+'</h2>'+(cards||'<div class="partner-empty">Сервисов пока нет.</div>')+'<button class="connect-button partner-dashboard-add" type="button" data-go="partner-apply">Добавить сервис</button></section>';
    }).join("");
    const renderApplications = items => items.length ? items.map(app => {
      const canEdit = ["changes_requested","draft"].includes(app.status);
      const note = app.admin_note ? '<div class="partner-dashboard-application-note"><strong>Комментарий модерации</strong><p>'+esc(app.admin_note)+'</p></div>' : "";
      const action = canEdit ? '<button class="partner-secondary-button" type="button" data-action="partner-edit-application" data-application-id="'+esc(app.id)+'">'+(app.status==="draft"?"Продолжить заявку":"Исправить заявку")+'</button>' : "";
      return '<article class="partner-dashboard-application"><div class="partner-dashboard-application-head"><strong>'+esc(app.service_name)+'</strong><span class="partner-status '+statusClass(app.status)+'">'+esc(statusText(app.status))+'</span></div>'+note+'<span class="partner-dashboard-application-date">'+new Date(app.created_at).toLocaleDateString(window.finderGetLanguage?.()==="en"?"en-US":"ru-RU")+'</span>'+(action?'<div class="partner-action-row">'+action+'</div>':"")+'</article>';
    }).join("") : '<div class="partner-empty">'+(applicationListTab==="active"?"Активных заявок пока нет.":"История заявок пока пуста.")+'</div>';
    const applicationRows = '<div class="partner-application-subtabs" role="group" aria-label="Заявки"><button type="button" class="'+(applicationListTab==="active"?"is-active":"")+'" data-action="partner-application-list-tab" data-tab="active" aria-pressed="'+(applicationListTab==="active"?'true':'false')+'">Активные <span>'+fmt(activeApplications.length)+'</span></button><button type="button" class="'+(applicationListTab==="history"?"is-active":"")+'" data-action="partner-application-list-tab" data-tab="history" aria-pressed="'+(applicationListTab==="history"?'true':'false')+'">История <span>'+fmt(historyApplications.length)+'</span></button></div>'+renderApplications(applicationListTab==="active"?activeApplications:historyApplications);
    const analyticsGroups = groups.map(group => {
      const rows = (group.services || []).map(service => {
        const stat = serviceStats(group.stats, service.id);
        return '<div class="partner-analytics-row"><div><strong>'+esc(service.name)+'</strong><span>'+fmt(stat.unique_clicks)+' уникальных</span></div><div><strong>'+fmt(stat.views)+'</strong><span>просмотров</span></div><div><strong>'+fmt(stat.clicks)+'</strong><span>переходов</span></div></div>';
      }).join("");
      return '<section class="partner-dashboard-group"><h2>'+esc(group.partner.name)+'</h2>'+(rows||'<div class="partner-empty">Данные появятся после публикации сервиса.</div>')+'</section>';
    }).join("");
    const analyticsSummary = '<div class="partner-analytics-summary"><div><strong>'+fmt(totals.views)+'</strong><span>Просмотры</span></div><div><strong>'+fmt(totals.clicks)+'</strong><span>Переходы</span></div><div><strong>'+fmt(totals.unique)+'</strong><span>Уникальные</span></div></div>';
    root.innerHTML = overview+'<nav class="partner-dashboard-tabs" aria-label="Разделы кабинета">'+dashboardTabButton("services","Сервисы",totals.services)+dashboardTabButton("applications","Заявки",activeApplications.length)+dashboardTabButton("analytics","Аналитика",0)+'</nav><div class="partner-dashboard-panel" data-dashboard-panel="services"'+(dashboardTab!=="services"?' hidden':'')+'>'+(serviceGroups||'<div class="partner-empty">У вас пока нет сервисов.</div>')+'</div><div class="partner-dashboard-panel" data-dashboard-panel="applications"'+(dashboardTab!=="applications"?' hidden':'')+'><h2>Заявки</h2>'+applicationRows+'</div><div class="partner-dashboard-panel" data-dashboard-panel="analytics"'+(dashboardTab!=="analytics"?' hidden':'')+'><h2>Аналитика</h2>'+analyticsSummary+analyticsGroups+'</div>';
  }
  async function loadDashboard(force = false) {
    if (currentDashboard) renderDashboardContent();
    if (dashboardLoading) return;
    dashboardLoading = true;
    const root = $("partner-dashboard-content");
    if (!currentDashboard && root) root.innerHTML = '<div class="loading-state"><span class="loader"></span></div>';
    try { currentDashboard = await getDashboardData(force); renderDashboardContent(); }
    catch(error) { if (!currentDashboard && root) root.innerHTML='<div class="partner-empty">'+esc(error.message)+'</div>'; }
    finally { dashboardLoading=false; }
  }
  async function createRenewal(button) {
    const row=button.closest(".partner-renew-row"),select=row?.querySelector(".partner-renew-select"),status=row?.querySelector("[data-renew-status]");
    const planCode=String(select?.value||"30");
    button.disabled=true;
    if(status)status.textContent="Создаём счёт…";
    try{
      const result=await api("create_renewal_invoice",{partner_id:button.dataset.partnerId,service_id:button.dataset.serviceId,plan_code:planCode});
      if(!tg||typeof tg.openInvoice!=="function")throw new Error("Откройте Finder через Telegram, чтобы оплатить размещение.");
      if(status)status.textContent="Открываем оплату…";
      tg.openInvoice(result.invoice_url,paymentStatus=>{
        if(!status)return;
        if(paymentStatus==="paid"){
          status.textContent="Оплата прошла. Обновляем срок…";
          setTimeout(()=>loadDashboard(true),1500);
          if(tg?.HapticFeedback?.notificationOccurred)tg.HapticFeedback.notificationOccurred("success");
        }else if(paymentStatus==="cancelled")status.textContent="Оплата отменена.";
        else if(paymentStatus==="failed")status.textContent="Не удалось открыть оплату.";
        else if(paymentStatus==="pending")status.textContent="Ожидаем подтверждение оплаты…";
      });
    }catch(error){if(status)status.textContent=error.message;}
    finally{button.disabled=false;}
  }
  function renderApplication(app) {
    const p=app.payload||{},id=esc(app.id);
    const facts=[p.min_price!==null&&p.min_price!==undefined&&p.min_price!==""?"от "+p.min_price+" "+(p.price_currency||"RUB"):"",p.devices_limit?p.devices_limit+" устройств":"",p.countries_count?p.countries_count+" стран":"",p.trial_days!==null&&p.trial_days!==undefined&&p.trial_days!==""?(Number(p.trial_days)>0?"Тест "+p.trial_days+" дн.":"Без теста"):"",p.traffic_limit||"",Array.isArray(p.platforms)?p.platforms.join(", "):"",p.whitelist_support===true?"Обход белых списков":p.whitelist_support===false?"Без обхода белых списков":""].filter(Boolean);
    const plans=(p.plans||[]).map(x=>typeof x==="string"?x:[x.name,x.price_rub!==undefined?x.price_rub+" ₽":x.price!==undefined?x.price+" "+(x.currency||p.price_currency||""):"",x.duration_days?x.duration_days+" дн.":x.duration_months?x.duration_months+" мес.":x.period||""].filter(Boolean).join(" · ")).filter(Boolean).join(" / ");
    const features=Array.isArray(p.features)?p.features.join(" · "):"";
    const categories=(currentAdmin?.categories||[]).map(x=>'<option value="'+esc(x.slug)+'"'+(x.slug===(p.category_slug||"vpn")?" selected":"")+'>'+esc(x.name_ru||x.slug)+'</option>').join("");
    const types=(currentAdmin?.types||[]).map(x=>'<option value="'+esc(x.slug)+'"'+(x.slug===(p.type_slug||(p.telegram_url?"bot":"website"))?" selected":"")+'>'+esc(x.name_ru||x.slug)+'</option>').join("");
    const platforms=Array.isArray(p.platforms)?p.platforms.join(", "):"";
    const planLines=(p.plans||[]).map(x=>typeof x==="string"?x:[x.name,x.price_rub??x.price??"",x.duration_days?(x.duration_days+" дней"):x.duration_months?(x.duration_months+" мес."):x.period??""].filter(y=>y!==null&&y!==undefined&&y!=="").join(" · ")).join("\n");
    const featureLines=Array.isArray(p.features)?p.features.join("\n"):"";
    return '<div class="partner-admin-row"><div class="partner-admin-head"><strong>'+esc(app.service_name)+'</strong><span class="partner-status '+statusClass(app.status)+'">'+esc(statusText(app.status))+'</span></div>'+
      '<div class="partner-admin-meta">Заявка '+id+' · Telegram ID '+esc(app.applicant_telegram_id)+'</div>'+
      (app.admin_note?'<div class="partner-admin-meta">Комментарий: '+esc(app.admin_note)+'</div>':"")+
      '<form class="profile-form partner-form partner-admin-edit-card" id="partner-admin-card-'+id+'" data-admin-card-form="'+id+'">'+
      '<label>Название<input name="service_name" maxlength="120" required value="'+esc(app.service_name)+'"></label>'+
      '<label>Описание<textarea name="description" rows="3" maxlength="1500">'+esc(p.description||"")+'</textarea></label>'+
      '<label>Официальный сайт<input name="website_url" type="url" maxlength="300" value="'+esc(p.website_url||"")+'"></label>'+
      '<label>Telegram-ссылка<input name="telegram_url" maxlength="300" value="'+esc(p.telegram_url||"")+'"></label>'+
      '<label>Логотип · URL<input name="logo_url" type="url" maxlength="500" value="'+esc(p.logo_url||"")+'"></label>'+
      '<label>Категория<select name="category_slug">'+categories+'</select></label>'+
      '<label>Формат<select name="type_slug">'+types+'</select></label>'+
      '<label>Минимальная цена<input name="min_price" type="number" min="0" step="0.01" value="'+esc(p.min_price??"")+'"></label>'+
      '<label>Валюта<select name="price_currency"><option value="RUB"'+((p.price_currency||"RUB")==="RUB"?" selected":"")+'>RUB</option><option value="USD"'+(p.price_currency==="USD"?" selected":"")+'>USD</option><option value="EUR"'+(p.price_currency==="EUR"?" selected":"")+'>EUR</option></select></label>'+
      '<label>Количество устройств<input name="devices_limit" type="number" min="1" max="1000" step="1" value="'+esc(p.devices_limit??"")+'"></label>'+
      '<label>Количество стран<input name="countries_count" type="number" min="1" max="250" step="1" value="'+esc(p.countries_count??"")+'"></label>'+
      '<label>Пробный период, дней<input name="trial_days" type="number" min="0" max="365" step="1" value="'+esc(p.trial_days??"")+'"></label>'+
      '<label>Лимит трафика<input name="traffic_limit" maxlength="120" value="'+esc(p.traffic_limit||"")+'"></label>'+
      '<label>Платформы · через запятую<input name="platforms" maxlength="240" value="'+esc(platforms)+'"></label>'+
      '<label>Тарифы · название, цена, срок<textarea name="plans" rows="3" maxlength="1200">'+esc(planLines)+'</textarea></label>'+
      '<label>Возможности · по одной на строку<textarea name="features" rows="3" maxlength="1200">'+esc(featureLines)+'</textarea></label>'+
      '<label>Обход белых списков<select name="whitelist_support"><option value="true"'+(p.whitelist_support===true?" selected":"")+'>Поддерживается</option><option value="false"'+(p.whitelist_support!==true?" selected":"")+'>Не поддерживается</option></select></label>'+
      '<label>Условия возврата<textarea name="refund_policy" rows="2" maxlength="500">'+esc(p.refund_policy||"")+'</textarea></label>'+
      '<div class="partner-admin-preview"><img data-preview-logo src="'+esc(p.logo_url||"")+'" alt=""'+(!p.logo_url?' hidden':'')+'><div><strong data-preview-name>'+esc(app.service_name)+'</strong><p data-preview-description>'+esc(p.description||"")+'</p><span data-preview-url>'+esc(p.website_url||"")+'</span></div></div>'+
      '<div class="partner-action-row"><button type="button" class="is-primary" data-action="partner-admin-save-card" data-id="'+id+'">Сохранить карточку</button></div>'+
      '<p class="profile-form-status" id="partner-admin-card-status-'+id+'" role="status"></p></form>'+
      '<div class="partner-admin-meta">Партнёрство: '+esc(p.commission_model||"manual")+' · Подтверждение: '+esc(p.confirmation_method||"manual")+'</div>'+
      '<textarea class="partner-admin-note" data-note-id="'+id+'" rows="2" maxlength="1000" placeholder="Комментарий владельцу"></textarea>'+
      '<div class="partner-action-row">'+
      (app.status==="submitted"||app.status==="reviewing"||app.status==="changes_requested"?
        '<button class="is-primary" type="button" data-action="partner-admin-review" data-id="'+id+'" data-decision="approved">Одобрить</button>'+
        '<button type="button" data-action="partner-admin-review" data-id="'+id+'" data-decision="changes_requested">Запросить изменения</button>'+
        '<button type="button" data-action="partner-admin-review" data-id="'+id+'" data-decision="rejected">Отклонить</button>':"")+
      (app.status==="approved"?
        '<label class="partner-publish-link">Партнёрская ссылка для каталога<input type="url" maxlength="2048" required data-affiliate-url="'+id+'" placeholder="https://..."></label>'+
        '<button class="is-primary" type="button" data-action="partner-admin-publish" data-id="'+id+'">Опубликовать</button>':"")+
      '</div></div>';
  }
  async function saveAdminCard(id,button) {
    const form=$("partner-admin-card-"+id);if(!form)return;
    const f=new FormData(form),get=n=>String(f.get(n)||"").trim(),number=n=>get(n)===""?null:Number(get(n)),currency=get("price_currency")||"RUB";
    const payload={description:get("description"),website_url:get("website_url"),telegram_url:get("telegram_url"),logo_url:get("logo_url"),category_slug:get("category_slug"),type_slug:get("type_slug"),min_price:number("min_price"),price_currency:currency,devices_limit:number("devices_limit"),countries_count:number("countries_count"),trial_days:number("trial_days"),traffic_limit:get("traffic_limit"),platforms:get("platforms").split(",").map(x=>x.trim()).filter(Boolean),plans:parsePlans(get("plans"),currency),features:get("features").split(/\r?\n/).map(x=>x.trim()).filter(Boolean),whitelist_support:get("whitelist_support")==="true",refund_policy:get("refund_policy")};
    button.disabled=true;feedback("partner-admin-card-status-"+id,"Сохраняем карточку…");
    try{await api("admin_update_application",{application_id:id,service_name:get("service_name"),payload});feedback("partner-admin-card-status-"+id,"Карточка сохранена.");await loadAdmin();}
    catch(error){feedback("partner-admin-card-status-"+id,error.message,true);}
    finally{button.disabled=false;}
  }
  async function loadAdmin() {
    if (!isOwner || adminLoading) return;
    adminLoading=true;
    $("partner-admin-applications").innerHTML='<div class="loading-state"></div>';
    $("partner-admin-versions").innerHTML='<div class="loading-state"></div>';
    try {
      const data=await api("admin_list");currentAdmin=data;
      const apps=(data.applications||[]).filter(x=>["submitted","reviewing","changes_requested","approved"].includes(x.status));
      $("partner-admin-applications").innerHTML=apps.length?apps.map(renderApplication).join(""):'<div class="partner-empty">Новых заявок нет.</div>';
      const versions=(data.versions||[]).filter(x=>x.status==="pending"||x.status==="changes_requested");
      $("partner-admin-versions").innerHTML=versions.length?versions.map(v=>
        '<div class="partner-admin-row"><div class="partner-admin-head"><strong>Изменение №'+fmt(v.version_number)+'</strong><span class="partner-status is-pending">На модерации</span></div>'+
        '<div class="partner-admin-meta">Сервис '+esc(v.service_id)+' · Партнёр '+esc(v.partner_id)+'</div>'+
        '<div class="partner-admin-meta">'+esc(JSON.stringify(v.payload||{}).slice(0,500))+'</div>'+
        '<textarea class="partner-admin-note" data-note-id="'+esc(v.id)+'" rows="2" maxlength="1000" placeholder="Комментарий владельцу"></textarea>'+
        '<div class="partner-action-row"><button class="is-primary" type="button" data-action="partner-version-review" data-id="'+esc(v.id)+'" data-decision="approved">Одобрить</button>'+
        '<button type="button" data-action="partner-version-review" data-id="'+esc(v.id)+'" data-decision="changes_requested">Запросить изменения</button>'+
        '<button type="button" data-action="partner-version-review" data-id="'+esc(v.id)+'" data-decision="rejected">Отклонить</button></div></div>').join(""):'<div class="partner-empty">Новых изменений нет.</div>';
    } catch(error) {
      $("partner-admin-applications").innerHTML='<div class="partner-empty">'+esc(error.message)+'</div>';
      $("partner-admin-versions").innerHTML="";
    } finally {adminLoading=false;}
  }
  function setStep() {
    step=1;
    document.querySelectorAll("#partner-application-form [data-partner-step]").forEach(node=>{
      node.hidden=false;
      node.classList.remove("is-active");
    });
  }
  function validateApplicationForm() {
    const form=$("partner-application-form");
    const fields=[...form.querySelectorAll("input:not([type=hidden]):not([type=file]),textarea,select")];
    for(const field of fields){
      const emptyRequired=field.required&&!String(field.value||"").trim();
      if(emptyRequired||!field.checkValidity()){
        field.reportValidity?.();
        field.focus({preventScroll:true});
        field.scrollIntoView({behavior:"smooth",block:"center"});
        return false;
      }
    }
    return true;
  }
  function parsePlans(value,currency="RUB") {
    return String(value||"").split(/\r?\n/).map(line=>{
      const parts=line.split(/[—–|]/).map(x=>x.trim()).filter(Boolean);
      if(!parts.length)return null;
      const priceText=parts[1]||"",price=Number(priceText.replace(/[^0-9,\.]/g,"").replace(",","."));
      const period=parts[2]||"",duration=Number((period.match(/\d+/)||[])[0]||0);
      const plan={name:parts[0]};
      if(priceText&&Number.isFinite(price)){if(currency==="RUB")plan.price_rub=price;else{plan.price=price;plan.currency=currency;}}
      if(duration){if(/мес|month/i.test(period))plan.duration_months=duration;else plan.duration_days=duration;}
      return plan;
    }).filter(Boolean).slice(0,12);
  }
  function formPayload(form) {
    const f=new FormData(form),get=n=>String(f.get(n)||"").trim(),type=get("type_slug"),link=get("service_url");
    const isTelegramFormat=["bot","channel"].includes(type);
    return {
      category_slug:get("category_slug"),type_slug:type,
      website_url:isTelegramFormat?"":link,telegram_url:isTelegramFormat?link:"",
      description:get("description"),logo_url:get("logo_url"),contact_telegram:get("contact_telegram"),
      platforms:get("platforms").split(",").map(x=>x.trim()).filter(Boolean),
      min_price:get("min_price"),price_currency:get("price_currency")||"RUB",devices_limit:get("devices_limit"),
      countries_count:get("countries_count"),trial_days:get("trial_days"),traffic_limit:get("traffic_limit"),
      plans:parsePlans(get("plans"),get("price_currency")||"RUB"),
      features:get("features").split(/\r?\n/).map(x=>x.trim()).filter(Boolean),
      whitelist_support:get("whitelist_support")==="true",refund_policy:get("refund_policy"),
      commission_model:"manual",commission_value:"",commission_currency:"RUB",confirmation_method:"manual"
    };
  }
  function updateCategoryFields(form) {
    const category=form.elements.category_slug?.value||"";
    const vpnFields=form.querySelector("[data-partner-category='vpn']");
    if(vpnFields)vpnFields.hidden=category!=="vpn";
  }
  let logoPreviewObjectUrl="";
  function setLogoPreview(url,label="Логотип") {
    const wrap=$("partner-logo-preview"),img=$("partner-logo-preview-image"),name=$("partner-logo-preview-name");
    if(!wrap||!img||!name)return;
    if(logoPreviewObjectUrl&&url!==logoPreviewObjectUrl){URL.revokeObjectURL(logoPreviewObjectUrl);logoPreviewObjectUrl="";}
    if(!url){wrap.hidden=true;img.removeAttribute("src");name.textContent="";return;}
    if(String(url).startsWith("blob:"))logoPreviewObjectUrl=url;
    img.src=url;name.textContent=label;wrap.hidden=false;
  }
  async function normalizeLogo(file) {
    let bitmap;
    try{bitmap=await createImageBitmap(file);}catch(_){throw new Error("Не удалось открыть изображение. Выберите PNG, JPG или WebP.");}
    try{
      if(bitmap.width<1||bitmap.height<1||bitmap.width*bitmap.height>50000000)throw new Error("Размер изображения слишком большой.");
      const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
      const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Не удалось обработать изображение.");
      const scale=Math.min(448/bitmap.width,448/bitmap.height),width=Math.max(1,Math.round(bitmap.width*scale)),height=Math.max(1,Math.round(bitmap.height*scale));
      ctx.clearRect(0,0,512,512);ctx.drawImage(bitmap,Math.round((512-width)/2),Math.round((512-height)/2),width,height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      if(!blob||blob.type!=="image/png"||blob.size>2*1024*1024)throw new Error("Не удалось подготовить логотип в допустимом размере.");
      return new File([blob],"service-logo.png",{type:"image/png"});
    }finally{bitmap.close?.();}
  }
  async function uploadLogo(file) {
    const normalized=await normalizeLogo(file);
    await ensureProfile();
    const body=new FormData();body.append("initData",tg.initData);body.append("file",normalized,normalized.name);
    const response=await fetch(endpoint,{method:"POST",body});
    const result=await response.json().catch(()=>null);
    if(!response.ok||!result?.ok)throw new Error(result?.error||"Не удалось загрузить логотип.");
    return result.logo_url;
  }
  async function submitApplication(form) {
    const button=$("partner-submit-button");button.disabled=true;feedback("partner-application-status","Сохраняем заявку…");
    try{
      const fd=new FormData(form),name=String(fd.get("service_name")||"").trim(),applicationId=String(fd.get("application_id")||"").trim();
      const payload=formPayload(form),logoFile=fd.get("logo_file");
      if(logoFile instanceof File&&logoFile.size){
        if(logoFile.size>2*1024*1024)throw new Error("Размер логотипа не должен превышать 2 МБ.");
        feedback("partner-application-status","Загружаем логотип…");payload.logo_url=await uploadLogo(logoFile);
      }
      const request={application_id:applicationId||null,service_name:name,payload};
      const selected=document.querySelector('#screen-owner-promo [data-owner-plan][aria-checked="true"]');
      const planCode=String(selected?.dataset.ownerPlan||"");
      if(["30","180","365"].includes(planCode))request.plan_code=planCode;
      if(!applicationId&&!request.plan_code)throw new Error("Сначала выберите тариф размещения.");
      const result=await api("submit_application",request);
      if(result.invoice_url){
        if(!tg||typeof tg.openInvoice!=="function")throw new Error("Откройте Finder через Telegram, чтобы оплатить размещение.");
        const savedId=String(result.application?.id||"");if(savedId){form.elements.application_id.value=savedId;form.dataset.applicationStatus="draft";}
        feedback("partner-application-status","Открываем оплату…");
        tg.openInvoice(result.invoice_url,status=>{
          if(status==="paid"){
            feedback("partner-application-status","Оплата прошла. Заявка отправлена на модерацию.");
            form.reset();delete form.dataset.applicationStatus;setLogoPreview("");currentApplication=null;setStep(1);
            if(tg?.HapticFeedback?.notificationOccurred)tg.HapticFeedback.notificationOccurred("success");
            setTimeout(()=>{loadEntry();document.querySelector('[data-go="owners"]')?.click();},900);
          }else if(status==="cancelled")feedback("partner-application-status","Оплата отменена. Заявка сохранена.");
          else if(status==="failed")feedback("partner-application-status","Не удалось открыть оплату. Повторите попытку.",true);
          else if(status==="pending")feedback("partner-application-status","Ожидаем подтверждение оплаты…");
        });
      }else{
        form.reset();setLogoPreview("");currentApplication=null;setStep(1);
        feedback("partner-application-status","Заявка отправлена повторно.");
        setTimeout(()=>{if(document.querySelector('#screen-owners.active'))loadEntry();},350);
        setTimeout(()=>document.querySelector('[data-go="owners"]')?.click(),900);
      }
    }catch(error){feedback("partner-application-status",error.message,true);}
    finally{button.disabled=false;}
  }
  function openEdit(serviceId,partnerId) {
    const group=(currentDashboard?.memberships||[]).find(x=>x.partner.id===partnerId);
    const service=group?.services?.find(x=>x.id===serviceId);
    if(!service)return;
    const form=$("partner-edit-form"),f=form.elements;
    f.partner_id.value=partnerId;f.service_id.value=serviceId;f.name.value=service.name||"";
    f.website_url.value=service.website_url||"";f.description.value=service.description||"";f.logo_url.value=service.logo_url||"";
    f.min_price.value=service.min_price??service.min_price_rub??"";f.price_currency.value=service.price_currency||"RUB";
    f.devices_limit.value=service.devices_limit??"";f.countries_count.value=service.countries_count??"";
    f.trial_days.value=service.trial_days??"";f.traffic_limit.value=service.traffic_limit||"";
    f.platforms.value=(service.platforms||[]).join(", ");f.features.value=(service.features||[]).join("\n");
    f.whitelist_support.value=service.whitelist_support===false?"false":"true";f.refund_policy.value=service.refund_policy||"";
    f.plans.value=(service.plans||[]).map(p=>typeof p==="string"?p:[p.name,p.price_rub??p.price??"",p.duration_days?(p.duration_days+" дней"):p.duration_months?(p.duration_months+" мес."):p.period??""].filter(x=>x!==null&&x!==undefined&&x!=="").join(" · ")).join("\n");
    $("partner-edit-section").hidden=false;
    $("partner-edit-section").scrollIntoView({behavior:"smooth",block:"start"});
  }
  async function submitEdit(form) {
    const f=new FormData(form),get=n=>String(f.get(n)||"").trim(),button=form.querySelector('button[type="submit"]');
    button.disabled=true;feedback("partner-edit-status","Отправляем на модерацию…");
    try{
      const payload={
        name:get("name"),website_url:get("website_url"),description:get("description"),logo_url:get("logo_url"),
        min_price:get("min_price")===""?null:Number(get("min_price")),price_currency:get("price_currency"),
        devices_limit:get("devices_limit")===""?null:Number(get("devices_limit")),
        countries_count:get("countries_count")===""?null:Number(get("countries_count")),
        trial_days:get("trial_days")===""?null:Number(get("trial_days")),traffic_limit:get("traffic_limit"),
        platforms:get("platforms").split(",").map(x=>x.trim()).filter(Boolean),
        plans:parsePlans(get("plans"),get("price_currency")||"RUB"),
        features:get("features").split(/\r?\n/).map(x=>x.trim()).filter(Boolean),
        whitelist_support:get("whitelist_support")==="true",refund_policy:get("refund_policy")
      };
      await api("request_update",{partner_id:get("partner_id"),service_id:get("service_id"),payload});
      feedback("partner-edit-status","Изменения отправлены на модерацию.");
      $("partner-edit-section").hidden=true;await loadDashboard(true);
    }catch(error){feedback("partner-edit-status",error.message,true);}
    finally{button.disabled=false;}
  }
  async function createInvite(form) {
    const f=new FormData(form),name=String(f.get("partner_name")||"").trim(),tid=String(f.get("telegram_id")||"").trim();
    const button=form.querySelector('button[type="submit"]');button.disabled=true;feedback("partner-invite-create-status","Создаём приглашение…");
    try{
      const result=await api("admin_invite_create",{partner_name:name,telegram_id:tid||null});
      $("partner-invite-result").hidden=false;
      $("partner-invite-result").innerHTML='<span>Код приглашения · 7 дней</span><code id="partner-created-code">'+esc(result.code)+'</code><button type="button" data-action="partner-copy-code">Скопировать код</button>';
      form.reset();feedback("partner-invite-create-status","Приглашение создано.");
    }catch(error){feedback("partner-invite-create-status",error.message,true);}
    finally{button.disabled=false;}
  }
  async function adminAction(action,id,decision) {
    if(!window.confirm(decision==="approved"?"Одобрить изменения?":decision==="rejected"?"Отклонить?":decision==="publish"?"Опубликовать сервис в каталоге?":"Запросить изменения?"))return;
    try{
      const note=document.querySelector('.partner-admin-note[data-note-id="'+CSS.escape(id)+'"]')?.value.trim()||"";
      if(["changes_requested","rejected"].includes(decision)&&!note){tg?.showAlert?.(decision==="rejected"?"Укажите причину отклонения.":"Добавьте комментарий для владельца.");return;}
      if(action==="application")await api("admin_review",{application_id:id,decision,note});
      if(action==="publish"){
        const referralUrl=document.querySelector('[data-affiliate-url="'+CSS.escape(id)+'"]')?.value.trim()||"";
        if(!referralUrl){tg?.showAlert?.("Укажите партнёрскую ссылку для каталога.");return;}
        await api("admin_publish",{application_id:id,referral_url:referralUrl});
      }
      if(action==="version")await api("admin_version_review",{version_id:id,decision,note});
      await loadAdmin();
    }catch(error){tg?.showAlert?.(error.message||"Ошибка");}
  }
  function openApplicationEdit() {
    const app=currentApplication;if(!app)return;
    const form=$("partner-application-form"),f=form.elements,p=app.payload||{};
    f.application_id.value=app.id;f.service_name.value=app.service_name||"";
    f.category_slug.value=p.category_slug||"vpn";f.type_slug.value=p.type_slug||(p.telegram_url?"bot":"website");
    f.service_url.value=p.telegram_url||p.website_url||"";
    f.description.value=p.description||"";f.logo_url.value=p.logo_url||"";setLogoPreview(p.logo_url||"","Текущий логотип");
    form.dataset.applicationStatus=app.status||"";
    updateCategoryFields(form);
    f.min_price.value=p.min_price??"";f.price_currency.value=p.price_currency||"RUB";
    f.devices_limit.value=p.devices_limit??"";f.countries_count.value=p.countries_count??"";
    f.trial_days.value=p.trial_days??"";f.traffic_limit.value=p.traffic_limit||"";
    f.platforms.value=(p.platforms||[]).join(", ");f.features.value=(p.features||[]).join("\n");
    f.whitelist_support.value=p.whitelist_support===false?"false":"true";
    f.plans.value=(p.plans||[]).map(x=>typeof x==="string"?x:[x.name,x.price_rub??x.price??"",x.duration_days?(x.duration_days+" дней"):x.duration_months?(x.duration_months+" мес."):x.period??""].filter(y=>y!==null&&y!==undefined&&y!=="").join(" · ")).join("\n");
    f.refund_policy.value=p.refund_policy||"";
    f.commission_model.value=p.commission_model||"manual";f.commission_value.value=p.commission_value??"";
    f.commission_currency.value=p.commission_currency||"RUB";
    f.confirmation_method.value=p.confirmation_method||"manual";f.contact_telegram.value=p.contact_telegram||"";
    setStep();document.querySelector('[data-go="partner-apply"]')?.click();
  }
  async function acceptInvite() {
    const code=String($("partner-invite-code")?.value||"").trim();
    if(!code){feedback("partner-invite-status","Введите код приглашения.",true);return;}
    try{await api("invite_accept",{code});feedback("partner-invite-status","Приглашение принято.");$("partner-invite-code").value="";await loadEntry();}
    catch(error){feedback("partner-invite-status",error.message,true);}
  }
  async function copyValue(value) {
    if(!value)return;
    try{await navigator.clipboard.writeText(value);}catch(_){
      const area=document.createElement("textarea");area.value=value;area.style.position="fixed";area.style.opacity="0";document.body.append(area);area.select();document.execCommand("copy");area.remove();
    }
    tg?.showPopup?.({title:"Готово",message:"Ссылка скопирована.",buttons:[{type:"ok"}]});
  }
  async function copyCode() {
    const value=$("partner-created-code")?.textContent||"";if(!value)return;
    try{await navigator.clipboard.writeText(value);}catch(_){
      const area=document.createElement("textarea");area.value=value;area.style.position="fixed";area.style.opacity="0";document.body.append(area);area.select();document.execCommand("copy");area.remove();
    }
    tg?.showPopup?.({title:"Готово",message:"Код приглашения скопирован.",buttons:[{type:"ok"}]});
  }

  document.addEventListener("click",async event=>{
    const button=event.target.closest("[data-action^='partner-']");
    if(!button)return;
    const action=button.dataset.action;
    if(action==="partner-open-cabinet"){
      event.preventDefault();event.stopPropagation();
      try{
        if(!currentDashboard)currentDashboard=await api("dashboard");
        const active=(currentDashboard?.memberships||[]).length>0;
        
        if(typeof window.showFinderScreen==="function")window.showFinderScreen("partner-dashboard");
        else throw new Error("Не удалось открыть кабинет. Перезапустите Finder.");
      }catch(error){tg?.showAlert?.(error.message);}
      return;
    }
    else if(action==="partner-dashboard-tab"){dashboardTab=button.dataset.tab||"services";renderDashboardContent();}
    else if(action==="partner-application-list-tab"){applicationListTab=button.dataset.tab==="history"?"history":"active";renderDashboardContent();}
    else if(action==="partner-accept-invite"){acceptInvite();}
    else if(action==="partner-edit-application"){const app=(currentDashboard?.applications||[]).find(x=>String(x.id)===String(button.dataset.applicationId))||currentApplication;if(app)currentApplication=app;openApplicationEdit();}
    else if(action==="partner-edit"){openEdit(button.dataset.serviceId,button.dataset.partnerId);}
    else if(action==="partner-cancel-edit"){$("partner-edit-section").hidden=true;}
    else if(action==="partner-copy-code"){copyCode();}
    else if(action==="partner-logo-clear"){const input=$("partner-logo-file");if(input)input.value="";setLogoPreview("");}
    else if(action==="partner-copy-ref"){copyValue(button.dataset.url||"");}
    else if(action==="partner-renew"){createRenewal(button);}
    else if(action==="partner-admin-save-card"){saveAdminCard(button.dataset.id,button);}
    else if(action==="partner-admin-review"){adminAction("application",button.dataset.id,button.dataset.decision);}
    else if(action==="partner-admin-publish"){adminAction("publish",button.dataset.id,"publish");}
    else if(action==="partner-version-review"){adminAction("version",button.dataset.id,button.dataset.decision);}
    else return;
    event.preventDefault();event.stopPropagation();
  },true);
  document.addEventListener("input",event=>{
    const form=event.target.closest("[data-admin-card-form]");if(!form)return;
    const value=name=>String(new FormData(form).get(name)||"");
    const name=form.querySelector("[data-preview-name]"),description=form.querySelector("[data-preview-description]"),url=form.querySelector("[data-preview-url]"),logo=form.querySelector("[data-preview-logo]");
    if(name)name.textContent=value("service_name");if(description)description.textContent=value("description");if(url)url.textContent=value("website_url");
    if(logo){const src=value("logo_url");logo.hidden=!src;if(src)logo.src=src;else logo.removeAttribute("src");}
  });
  $("partner-logo-file")?.addEventListener("change",event=>{
    const file=event.currentTarget.files?.[0];if(!file){setLogoPreview("");return;}
    const allowed=["image/png","image/jpeg","image/webp"];
    if(!allowed.includes(file.type)||file.size>2*1024*1024){event.currentTarget.value="";setLogoPreview("");feedback("partner-application-status","Выберите PNG, JPG или WebP до 2 МБ.",true);return;}
    if(logoPreviewObjectUrl)URL.revokeObjectURL(logoPreviewObjectUrl);
    logoPreviewObjectUrl=URL.createObjectURL(file);setLogoPreview(logoPreviewObjectUrl,file.name||"Логотип выбран");
    feedback("partner-application-status","");
  });
  $("partner-application-form")?.addEventListener("change",event=>{
    if(event.target.name==="category_slug")updateCategoryFields(event.currentTarget);
  });
  if($("partner-application-form"))updateCategoryFields($("partner-application-form"));
  $("partner-application-form")?.addEventListener("submit",event=>{event.preventDefault();event.stopImmediatePropagation();if(!validateApplicationForm())return;submitApplication(event.currentTarget);},true);
  $("partner-edit-form")?.addEventListener("submit",event=>{event.preventDefault();event.stopImmediatePropagation();submitEdit(event.currentTarget);},true);
  $("partner-invite-form")?.addEventListener("submit",event=>{event.preventDefault();event.stopImmediatePropagation();createInvite(event.currentTarget);},true);

  if(isOwner&&$("partners-admin-menu-row"))$("partners-admin-menu-row").hidden=false;
  const observer=new MutationObserver(()=>{
    if($("screen-profile")?.classList.contains("active"))loadEntry();
    if($("screen-profile")?.classList.contains("active"))loadEntry();
  if($("screen-owners")?.classList.contains("active"))loadEntry();
    if($("screen-partner-dashboard")?.classList.contains("active"))loadDashboard();
    if($("screen-partner-admin")?.classList.contains("active"))loadAdmin();
  });
  document.querySelectorAll(".screen").forEach(node=>observer.observe(node,{attributes:true,attributeFilter:["class"]}));
  if($("screen-owners")?.classList.contains("active"))loadEntry();
  if($("screen-partner-dashboard")?.classList.contains("active"))loadDashboard();
  if($("screen-partner-admin")?.classList.contains("active"))loadAdmin();
})();