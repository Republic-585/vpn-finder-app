import { createAppKit } from "@reown/appkit";
import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { SolanaAdapter } from "@reown/appkit-adapter-solana";
import {
  arbitrum,
  avalanche,
  base,
  bsc,
  mainnet,
  optimism,
  polygon,
  solana
} from "@reown/appkit/networks";

const projectId = "ddb693f1a9b55c652b1b8fb2f2ee817c";
const evmNetworks = [mainnet, arbitrum, optimism, polygon, bsc, base, avalanche];
const networks = [...evmNetworks, solana];

const wagmiAdapter = new WagmiAdapter({
  projectId,
  networks: evmNetworks
});

const solanaAdapter = new SolanaAdapter();

const appKit = createAppKit({
  adapters: [wagmiAdapter, solanaAdapter],
  networks,
  projectId,
  metadata: {
    name: "Finder",
    description: "Finder digital services",
    url: "https://republic-585.github.io",
    icons: ["https://republic-585.github.io/vpn-finder-app/assets/icons/finder-pwa-icon.svg"]
  },
  themeMode: "dark",
  themeVariables: {
    "--w3m-accent": "#8B8D91",
    "--w3m-border-radius-master": "12px"
  },
  features: {
    analytics: false,
    email: false,
    socials: false,
    swaps: false,
    onramp: false
  }
});

let waitingForUserConnection = false;

appKit.subscribeAccount(account => {
  if (!waitingForUserConnection || !account?.address) return;

  const caip = typeof account.caipAddress === "string" ? account.caipAddress : "";
  const namespace = caip.split(":")[0] || account.namespace || "";
  const chainPart = caip.split(":")[1];
  const chainId = Number(String(account.chainId ?? chainPart ?? "0").split(":").pop());

  if (namespace !== "eip155" && namespace !== "solana") return;

  waitingForUserConnection = false;
  window.dispatchEvent(new CustomEvent("finder:reown-account", {
    detail: {
      address: account.address,
      namespace,
      chainId,
      caipAddress: caip
    }
  }));
});

window.FinderReownAppKit = Object.freeze({
  open() {
    waitingForUserConnection = true;
    appKit.open({ view: "Connect" });
  },
  disconnect() {
    return appKit.disconnect();
  },
  getAccount() {
    return appKit.getAccount();
  }
});
