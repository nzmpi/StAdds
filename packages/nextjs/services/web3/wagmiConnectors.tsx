import { connectorsForWallets } from "@rainbow-me/rainbowkit";
import {
  braveWallet,
  coinbaseWallet,
  ledgerWallet,
  metaMaskWallet,
  rainbowWallet,
  walletConnectWallet,
} from "@rainbow-me/rainbowkit/wallets";
import { configureChains } from "wagmi";
import * as chains from "wagmi/chains";
import scaffoldConfig from "~~/scaffold.config";
import { burnerWalletConfig } from "~~/services/web3/wagmi-burner/burnerWalletConfig";
import { NETWORKS, getNodeUrls } from "~~/utils/networks";
import { getTargetNetwork } from "~~/utils/scaffold-eth";

const configuredNetwork = getTargetNetwork();
const { onlyLocalBurnerWallet } = scaffoldConfig;

const networkOf = ({ id }: chains.Chain) => NETWORKS.find(({ chainId }) => chainId === id);

const withNodes = (chain: chains.Chain, http?: string[]): chains.Chain =>
  http ? { ...chain, rpcUrls: { ...chain.rpcUrls, default: { http }, public: { http } } } : chain;

// We always want to have mainnet enabled (ENS resolution, ETH price, etc). But only once.
// Wallet apps receive the node addresses of these chains, so the visitor's Alchemy key must never be in them.
const enabledChains = (configuredNetwork.id === 1 ? [configuredNetwork] : [configuredNetwork, chains.mainnet]).map(
  chain => withNodes(chain, networkOf(chain)?.nodes),
);

/**
 * Chains for the app
 */
export const appChains = configureChains(
  enabledChains,
  [
    // only the site's own reads use the visitor's key; the local chain is not in NETWORKS
    chain => {
      const network = networkOf(chain);
      return { chain, rpcUrls: network ? { http: getNodeUrls(network) } : chain.rpcUrls.public };
    },
  ],
  {
    // We might not need this checkout https://github.com/scaffold-eth/scaffold-eth-2/pull/45#discussion_r1024496359, will test and remove this before merging
    stallTimeout: 3_000,
    // Sets pollingInterval if using chain's other than local hardhat chain
    ...(configuredNetwork.id !== chains.hardhat.id
      ? {
          pollingInterval: scaffoldConfig.pollingInterval,
        }
      : {}),
  },
);

// the burner wallet is a part of this site and sends its transactions to the node itself
const burnerNetwork = networkOf(configuredNetwork);
const burnerChain = withNodes(configuredNetwork, burnerNetwork && getNodeUrls(burnerNetwork));

const walletsOptions = { chains: appChains.chains, projectId: scaffoldConfig.walletConnectProjectId };
const wallets = [
  metaMaskWallet({ ...walletsOptions, shimDisconnect: true }),
  walletConnectWallet(walletsOptions),
  ledgerWallet(walletsOptions),
  braveWallet(walletsOptions),
  coinbaseWallet({ ...walletsOptions, appName: "scaffold-eth-2" }),
  rainbowWallet(walletsOptions),
  ...(configuredNetwork.id === chains.hardhat.id || !onlyLocalBurnerWallet
    ? [burnerWalletConfig({ chains: [burnerChain] })]
    : []),
];

/**
 * wagmi connectors for the wagmi context
 */
export const wagmiConnectors = connectorsForWallets([
  {
    groupName: "Supported Wallets",
    wallets,
  },
]);
