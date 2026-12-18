(() => {
  const MANIFEST_URL = "https://republic-585.github.io/vpn-finder-app/tonconnect-manifest.json";
  const TELEGRAM_RETURN_URL = "https://t.me/vpn_view_bot?startapp";
  const byId = id => document.getElementById(id);
  const connectButton = byId("ton-wallet-connect");
  if (!connectButton) return;
  const title = byId("ton-wallet-status-title");
  const description = byId("ton-wallet-status-description");
  const addressWrap = byId("ton-wallet-address-wrap");
  const addressField = byId("ton-wallet-address");
  const disconnectButton = byId("ton-wallet-disconnect");
  const profileState = byId("profile-wallet-state");
  let tonConnectUI = null;
  let connectedAddress = "";
  function friendlyAddress(wallet) {
    const raw = wallet?.account?.address || "";
    const convert = window.TON_CONNECT_UI?.toUserFriendlyAddress;
    if (typeof convert === "function") { try { return convert(raw, wallet.account.chain === "-3"); } catch (_) {} }
    return raw;
  }
  function renderWallet(wallet) {
    connectedAddress = wallet ? friendlyAddress(wallet) : "";
    const connected = Boolean(wallet && connectedAddress);
    if (title) title.textContent = connected ? "Кошелёк подключён" : "Кошелёк не подключён";
    if (description) description.textContent = connected ? "Кошелёк готов к использованию в Finder." : "Подключите TON-кошелёк, чтобы использовать его в Finder.";
    if (addressWrap) addressWrap.hidden = !connected;
    if (addressField) addressField.textContent = connected ? connectedAddress : "";
    connectButton.hidden = connected;
    connectButton.disabled = !tonConnectUI;
    if (disconnectButton) disconnectButton.hidden = !connected;
    if (profileState) profileState.textContent = connected ? "Подключён" : "Не подключён";
  }
  function applyTheme() {
    if (!tonConnectUI) return;
    const dark = document.documentElement.dataset.theme !== "light";
    const themes = window.TON_CONNECT_UI?.THEME || {};
    tonConnectUI.uiOptions = { language: "ru", uiPreferences: { theme: dark ? (themes.DARK || "DARK") : (themes.LIGHT || "LIGHT") }, actionsConfiguration: { twaReturnUrl: TELEGRAM_RETURN_URL, returnStrategy: "back" } };
  }
  function showUnavailable() {
    if (title) title.textContent = "Подключение временно недоступно";
    if (description) description.textContent = "Не удалось загрузить модуль TON Connect. Попробуйте открыть Finder позже.";
    connectButton.disabled = true;
    if (profileState) profileState.textContent = "Недоступен";
  }
  try {
    const TonConnectUI = window.TON_CONNECT_UI?.TonConnectUI;
    if (typeof TonConnectUI !== "function") { showUnavailable(); return; }
    tonConnectUI = new TonConnectUI({ manifestUrl: MANIFEST_URL, actionsConfiguration: { twaReturnUrl: TELEGRAM_RETURN_URL, returnStrategy: "back" } });
    applyTheme();
    tonConnectUI.onStatusChange(wallet => renderWallet(wallet));
    renderWallet(tonConnectUI.wallet);
    new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  } catch (error) { console.error("[VPN Finder] TON Connect initialization failed:", error); showUnavailable(); }
  window.openFinderWallet = async () => {
    if (!tonConnectUI) return;
    try { await tonConnectUI.openModal(); }
    catch (error) { console.error("[VPN Finder] TON Connect modal failed:", error); }
  };
  connectButton.addEventListener("click", async () => { if (!tonConnectUI) return; connectButton.disabled = true; try { await tonConnectUI.openModal(); } catch (error) { console.error("[VPN Finder] TON Connect modal failed:", error); } finally { connectButton.disabled = false; } });
  disconnectButton?.addEventListener("click", async () => { if (!tonConnectUI) return; disconnectButton.disabled = true; try { await tonConnectUI.disconnect(); } catch (error) { console.error("[VPN Finder] TON Connect disconnect failed:", error); } finally { disconnectButton.disabled = false; } });
  byId("ton-wallet-copy")?.addEventListener("click", async () => {
    if (!connectedAddress) return;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(connectedAddress);
      else { const input = document.createElement("textarea"); input.value = connectedAddress; input.style.position = "fixed"; input.style.opacity = "0"; document.body.appendChild(input); input.select(); document.execCommand("copy"); input.remove(); }
      window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.("success");
    } catch (error) { console.error("[VPN Finder] Wallet address copy failed:", error); }
  });
})();
