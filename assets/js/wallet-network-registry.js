(() => {
  "use strict";

  // Public network metadata and wallet-native connector discovery.
  // This module never requests account access until a user explicitly calls connect().
  const NETWORKS = Object.freeze([
    { id: "bitcoin", name: "Bitcoin", family: "bitcoin", connector: "sats-connect" },
    { id: "ethereum", name: "Ethereum", family: "evm", chainId: 1, connector: "eip-1193" },
    { id: "tron", name: "TRON", family: "tron", connector: "tip-1193" },
    { id: "bsc", name: "BNB Smart Chain", family: "evm", chainId: 56, connector: "eip-1193" },
    { id: "solana", name: "Solana", family: "solana", connector: "wallet-standard" },
    { id: "ton", name: "TON", family: "ton", connector: "ton-connect" },
    { id: "polygon", name: "Polygon PoS", family: "evm", chainId: 137, connector: "eip-1193" },
    { id: "arbitrum", name: "Arbitrum One", family: "evm", chainId: 42161, connector: "eip-1193" },
    { id: "base", name: "Base", family: "evm", chainId: 8453, connector: "eip-1193" },
    { id: "avalanche", name: "Avalanche C-Chain", family: "evm", chainId: 43114, connector: "eip-1193" }
  ]);

  const solanaWallets = new Map();
  const listeners = new Set();

  function emit() {
    const snapshot = getAvailableConnectors();
    listeners.forEach(listener => {
      try { listener(snapshot); } catch (error) { console.warn("[Finder Wallet] Listener failed:", error); }
    });
    window.dispatchEvent(new CustomEvent("finder:wallet-connectors-changed", { detail: snapshot }));
  }

  function registerSolanaWallet(wallet) {
    if (!wallet || typeof wallet.name !== "string" || !wallet.features) return;
    solanaWallets.set(wallet.name, wallet);
    emit();
  }

  // Solana Wallet Standard: receive both already-registered and late-registering wallets.
  window.addEventListener("wallet-standard:register-wallet", event => {
    const register = event.detail;
    if (typeof register === "function") register(registerSolanaWallet);
  });
  window.dispatchEvent(new CustomEvent("wallet-standard:app-ready", {
    detail: { register: registerSolanaWallet }
  }));

  function getAvailableConnectors() {
    const ethereumProviders = Array.isArray(window.ethereum?.providers)
      ? window.ethereum.providers
      : (window.ethereum ? [window.ethereum] : []);
    const evm = ethereumProviders
      .filter(provider => typeof provider?.request === "function")
      .map((provider, index) => ({
        id: "evm-" + index,
        family: "evm",
        name: provider.isMetaMask ? "MetaMask" :
          provider.isCoinbaseWallet ? "Coinbase Wallet" :
          provider.isBraveWallet ? "Brave Wallet" : "EVM-кошелёк",
        provider
      }));

    const tronProvider = window.tronLink?.request
      ? window.tronLink
      : window.tron?.request
        ? window.tron
        : null;

    const solana = Array.from(solanaWallets.values()).map(wallet => ({
      id: "solana-" + wallet.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      family: "solana",
      name: wallet.name,
      wallet
    }));

    return {
      networks: NETWORKS,
      connectors: {
        ton: { available: Boolean(window.__finderTonConnectUI), mode: "native" },
        evm,
        tron: tronProvider ? [{ id: "tron-native", name: "TRON wallet", mode: "native", provider: tronProvider }] : [],
        solana,
        bitcoin: { available: false, mode: "sats-connect", requiresSdk: true }
      }
    };
  }

  async function connectEvm(provider) {
    if (typeof provider?.request !== "function") throw new Error("EVM-провайдер недоступен.");
    const accounts = await provider.request({ method: "eth_requestAccounts" });
    if (!Array.isArray(accounts) || typeof accounts[0] !== "string" || !accounts[0]) {
      throw new Error("Кошелёк не вернул публичный адрес.");
    }
    const chainId = await provider.request({ method: "eth_chainId" });
    return { family: "evm", address: accounts[0], chainId: Number.parseInt(chainId, 16), provider };
  }

  async function connectSolana(wallet) {
    const connectFeature = wallet?.features?.["standard:connect"];
    if (typeof connectFeature?.connect !== "function") throw new Error("Этот Solana-кошелёк не поддерживает стандартное подключение.");
    const result = await connectFeature.connect();
    const account = result?.accounts?.[0];
    if (!account?.address) throw new Error("Кошелёк не вернул публичный адрес.");
    return { family: "solana", address: account.address, publicKey: account.publicKey, wallet };
  }

  async function connectTron(provider = window.tron || window.tronLink) {
    if (typeof provider?.request !== "function") throw new Error("TRON-провайдер недоступен.");
    await provider.request({ method: "eth_requestAccounts" });
    const tronWeb = provider.tronWeb || window.tronWeb;
    const address = tronWeb?.defaultAddress?.base58 || tronWeb?.defaultAddress?.address;
    if (typeof address !== "string" || !address) throw new Error("TRON-кошелёк не вернул публичный адрес.");
    return { family: "tron", address, provider };
  }

  function subscribe(listener) {
    if (typeof listener !== "function") return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  window.FinderWalletNetworkRegistry = Object.freeze({
    networks: NETWORKS,
    discover: getAvailableConnectors,
    connectEvm,
    connectTron,
    connectSolana,
    subscribe
  });

  emit();
})();
