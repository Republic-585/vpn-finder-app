(() => {
  const APP_URL = "https://republic-585.github.io/vpn-finder-app/";
  const STORAGE_LINK = "finder-pwa-link-token";
  const STORAGE_MANAGE = "finder-pwa-manage-token";
  const DEFAULTS = {
    support_replies_enabled: true,
    news_enabled: true,
    important_enabled: true,
  };
  const telegram = window.Telegram?.WebApp;
  const isStandalone = () => window.matchMedia?.("(display-mode: standalone)")?.matches === true || navigator.standalone === true;
  const isPwaContext = () => !telegram?.initData;
  const config = window.FinderSupabaseConfig || {};
  const endpoint = String(config.url || "") + "/functions/v1/pwa-push";
  const headers = { "Content-Type": "application/json", ...(config.publishableKey ? { apikey: config.publishableKey } : {}) };
  let linkClaimed = false;
  let enabled = false;
  let statusMessage = "";
  let managerPromise = null;
  let vapidPromise = null;
  let thumbFrame = 0;
  let thumbPosition = null;
  let thumbVelocity = 0;
  let thumbTarget = 0;

  async function api(action, values = {}) {
    if (!config.url || !config.publishableKey) throw new Error("Finder API is unavailable");
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ action, ...values }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) throw new Error(result?.error || "Push request failed");
    return result;
  }
  function allPreferences(value) {
    return Object.fromEntries(Object.keys(DEFAULTS).map(key => [key, value]));
  }
  function allEnabled(preferences) {
    return Object.keys(DEFAULTS).every(key => preferences?.[key] === true);
  }
  function setStatus(message) {
    statusMessage = message || "";
    const status = document.getElementById("notification-settings-status");
    if (status) {
      status.textContent = statusMessage;
      status.hidden = !statusMessage;
    }
  }
  function setToggle(value) {
    enabled = Boolean(value);
    const button = document.getElementById("notifications-master-toggle");
    if (!button) return;
    button.setAttribute("aria-pressed", enabled ? "true" : "false");
    button.classList.toggle("is-muted", !enabled);
    button.setAttribute("aria-busy", "false");
    const thumb = button.querySelector(".notification-setting-switch i");
    if (thumb) animateThumb(thumb, enabled);
  }
  function animateThumb(thumb, value) {
    const target = value ? 22 : 0;
    if (thumbPosition === null) {
      thumbPosition = target;
      thumbTarget = target;
      thumb.style.transform = `translateX(${target}px)`;
      return;
    }
    thumbTarget = target;
    if (thumbFrame) return;
    const tick = () => {
      thumbVelocity = (thumbVelocity + (thumbTarget - thumbPosition) * 0.15) * 0.75;
      thumbPosition += thumbVelocity;
      if (Math.abs(thumbVelocity) < 0.1 && Math.abs(thumbTarget - thumbPosition) < 0.1) {
        thumbPosition = thumbTarget;
        thumbVelocity = 0;
      }
      thumb.style.transform = `translateX(${thumbPosition.toFixed(3)}px)`;
      if (thumbVelocity !== 0 || Math.abs(thumbTarget - thumbPosition) >= 0.1) {
        thumbFrame = requestAnimationFrame(tick);
      } else {
        thumb.style.transform = `translateX(${thumbTarget}px)`;
        thumbFrame = 0;
      }
    };
    thumbFrame = requestAnimationFrame(tick);
  }
  function decodeBase64Url(value) {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
    return Uint8Array.from(binary, char => char.charCodeAt(0));
  }
  function getVapidKey() {
    if (!vapidPromise) vapidPromise = api("config").then(result => decodeBase64Url(result.public_key));
    return vapidPromise;
  }
  function getPushManager() {
    if (managerPromise) return managerPromise;
    managerPromise = (async () => {
      if (window.pushManager && typeof window.pushManager.subscribe === "function") return window.pushManager;
      if (!("serviceWorker" in navigator)) throw new Error("Push notifications are not supported in this browser");
      const registration = await navigator.serviceWorker.register("./service-worker.js", { scope: "./" });
      await navigator.serviceWorker.ready;
      return registration.pushManager;
    })();
    return managerPromise;
  }
  async function refreshState() {
    if (!isPwaContext()) return;
    if (!isStandalone()) {
      setToggle(false);
      setStatus("Добавьте Finder на экран «Домой» через Safari, затем откройте его отдельной иконкой.");
      return;
    }
    try {
      const manageToken = localStorage.getItem(STORAGE_MANAGE) || "";
      if (manageToken) {
        const result = await api("status", { manage_token: manageToken });
        let hasSubscription = "Notification" in window && Notification.permission === "granted";
        if (hasSubscription) {
          const manager = await getPushManager();
          hasSubscription = Boolean(await manager.getSubscription());
        }
        const ready = hasSubscription && allEnabled(result.preferences);
        setToggle(ready);
        setStatus(ready ? "" : "Разрешите уведомления в настройках iPhone или нажмите, чтобы включить их.");
        return;
      }
      const linkToken = localStorage.getItem(STORAGE_LINK) || "";
      if (linkToken) {
        const result = await api("link_status", { link_token: linkToken });
        linkClaimed = result.claimed === true;
        setToggle(false);
        setStatus(linkClaimed
          ? "Аккаунт Telegram связан. Нажмите, чтобы разрешить уведомления."
          : "Подтвердите связь с Finder в Telegram и вернитесь сюда.");
        return;
      }
      setToggle(false);
      setStatus("");
    } catch (error) {
      setToggle(false);
      setStatus(error instanceof Error ? error.message : "Не удалось проверить уведомления.");
    }
  }
  async function openTelegramLink() {
    let token = localStorage.getItem(STORAGE_LINK) || "";
    if (!token) {
      const result = await api("create_link");
      token = result.link_token;
      localStorage.setItem(STORAGE_LINK, token);
      linkClaimed = false;
      setStatus("Откройте Telegram и подтвердите связь с Finder. Затем вернитесь в приложение.");
      window.location.assign(result.bot_url);
      return;
    }
    const result = await api("link_status", { link_token: token });
    linkClaimed = result.claimed === true;
    if (linkClaimed) {
      setStatus("Аккаунт Telegram связан. Нажмите ещё раз, чтобы разрешить уведомления.");
      return;
    }
    if (result.expired) {
      localStorage.removeItem(STORAGE_LINK);
      return openTelegramLink();
    }
    setStatus("Подтвердите связь с Finder в Telegram и вернитесь сюда.");
    window.location.assign(`https://t.me/vpn_view_bot?start=push_${token}`);
  }
  async function enablePush() {
    if (!("Notification" in window)) {
      setToggle(false);
      setStatus("Уведомления не поддерживаются этим браузером.");
      return;
    }
    const permissionPromise = Notification.permission === "granted"
      ? Promise.resolve("granted")
      : Notification.requestPermission();
    const permission = await permissionPromise;
    if (permission !== "granted") {
      setToggle(false);
      setStatus(permission === "denied"
        ? "Разрешите уведомления для Finder в настройках iPhone."
        : "Разрешение на уведомления не получено.");
      return;
    }
    const manager = await getPushManager();
    let subscription = await manager.getSubscription();
    if (!subscription) {
      const key = await getVapidKey();
      subscription = await manager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    }
    const manageToken = localStorage.getItem(STORAGE_MANAGE) || "";
    if (manageToken) {
      await api("enable", { manage_token: manageToken, subscription: subscription.toJSON() });
    } else {
      const linkToken = localStorage.getItem(STORAGE_LINK) || "";
      if (!linkToken || !linkClaimed) {
        setStatus("Сначала свяжите Finder с Telegram.");
        setToggle(false);
        return;
      }
      const result = await api("subscribe", { link_token: linkToken, subscription: subscription.toJSON() });
      localStorage.setItem(STORAGE_MANAGE, result.manage_token);
      localStorage.removeItem(STORAGE_LINK);
    }
    const currentManageToken = localStorage.getItem(STORAGE_MANAGE) || "";
    const preferences = await api("set_preferences", { manage_token: currentManageToken, enabled: true });
    setToggle(allEnabled(preferences.preferences));
    setStatus("");
  }
  async function toggleNotifications() {
    if (!isStandalone()) {
      setToggle(false);
      setStatus("Добавьте Finder на экран «Домой» через Safari, затем откройте его отдельной иконкой.");
      return;
    }
    const next = !enabled;
    if (!next) {
      const manageToken = localStorage.getItem(STORAGE_MANAGE) || "";
      if (!manageToken) {
        setToggle(false);
        setStatus("Сначала свяжите Finder с Telegram.");
        return;
      }
      const result = await api("set_preferences", { manage_token: manageToken, enabled: false });
      setToggle(allEnabled(result.preferences));
      setStatus("Уведомления отключены.");
      return;
    }
    const manageToken = localStorage.getItem(STORAGE_MANAGE) || "";
    if (!manageToken) {
      const linkToken = localStorage.getItem(STORAGE_LINK) || "";
      if (!linkToken || !linkClaimed) {
        await openTelegramLink();
        return;
      }
    }
    await enablePush();
  }
  function interceptToggle(event) {
    if (!isPwaContext()) return;
    const target = event.target instanceof Element ? event.target.closest("#notifications-master-toggle") : null;
    if (!target) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    toggleNotifications().catch(error => {
      setToggle(false);
      setStatus(error instanceof Error ? error.message : "Не удалось изменить настройки уведомлений.");
    });
  }
  function observeLegacySettings() {
    const status = document.getElementById("notification-settings-status");
    if (status) {
      const observer = new MutationObserver(() => {
        if (!isPwaContext()) return;
        if (status.textContent.includes("Не удалось загрузить настройки")) {
          status.textContent = statusMessage;
          status.hidden = !statusMessage;
          setToggle(enabled);
        }
      });
      observer.observe(status, { childList: true, characterData: true, subtree: true });
    }
    const button = document.getElementById("notifications-master-toggle");
    if (button) {
      const buttonObserver = new MutationObserver(() => {
        const expected = enabled ? "true" : "false";
        if (isPwaContext() && button.getAttribute("aria-pressed") !== expected) setToggle(enabled);
      });
      buttonObserver.observe(button, { attributes: true, attributeFilter: ["aria-pressed"] });
    }
  }

  if (isPwaContext()) {
    document.addEventListener("click", interceptToggle, true);
    observeLegacySettings();
    void getVapidKey().catch(() => {});
    if (isStandalone()) void getPushManager().catch(() => {});
    void refreshState();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void refreshState();
    });
    window.addEventListener("pageshow", () => void refreshState());
  }
})();