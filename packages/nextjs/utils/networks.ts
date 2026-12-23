import { loadApiKeys } from "./apiKeys";

type Network = {
  chainId: number;
  label: string;
  // free nodes that work without a key and know old blocks, the second one is used if the first one fails
  nodes: [string, string];
  // name of the network at Alchemy
  alchemy: string;
  // the first block a node can answer for
  firstBlock?: number;
};

// the site searches public keys here, and also reads its contract and ENS names with these nodes
export const NETWORKS: Network[] = [
  {
    chainId: 1,
    label: "Mainnet",
    nodes: ["https://eth.drpc.org", "https://mainnet.gateway.tenderly.co"],
    alchemy: "eth-mainnet",
  },
  {
    chainId: 11155111,
    label: "Sepolia",
    nodes: ["https://sepolia.drpc.org", "https://sepolia.gateway.tenderly.co"],
    alchemy: "eth-sepolia",
  },
  {
    chainId: 137,
    label: "Polygon",
    nodes: ["https://polygon.drpc.org", "https://polygon.gateway.tenderly.co"],
    alchemy: "polygon-mainnet",
  },
  {
    chainId: 10,
    label: "Optimism",
    nodes: ["https://mainnet.optimism.io", "https://optimism.drpc.org"],
    alchemy: "opt-mainnet",
  },
  {
    chainId: 42161,
    label: "Arbitrum",
    nodes: ["https://arb-one.api.pocket.network", "https://rpc.sentio.xyz/arbitrum-one"],
    alchemy: "arb-mainnet",
    // older blocks are from before the Nitro upgrade
    firstBlock: 22_207_818,
  },
];

/** Alchemy comes first if the visitor has added a key */
export const getNodeUrls = ({ alchemy, nodes }: Network) => {
  const key = loadApiKeys().alchemy;
  return key ? [`https://${alchemy}.g.alchemy.com/v2/${encodeURIComponent(key)}`, ...nodes] : nodes;
};
