import { publicKeyToAddress } from "./stealth";
import { SigningKey, Transaction, keccak256 } from "ethers";

// only networks that the free plan of Etherscan supports
export const LOOKUP_NETWORKS = [
  { infura: "mainnet", label: "Mainnet", chainId: 1 },
  { infura: "sepolia", label: "Sepolia", chainId: 11155111 },
  { infura: "polygon-mainnet", label: "Polygon", chainId: 137 },
  { infura: "arbitrum-mainnet", label: "Arbitrum", chainId: 42161 },
];

// A transaction as a node returns it, numbers are hex strings
export type RpcTransaction = {
  type?: string;
  chainId?: string;
  nonce: string;
  to: string | null;
  value: string;
  input: string;
  gas: string;
  gasPrice?: string;
  maxFeePerGas?: string;
  maxPriorityFeePerGas?: string;
  accessList?: { address: string; storageKeys: string[] }[];
  r: string;
  s: string;
  v: string;
};

export const recoverPublicKey = (tx: RpcTransaction) => {
  const type = Number(tx.type ?? 0);
  const { unsignedSerialized } = Transaction.from({
    type,
    chainId: tx.chainId ?? 0,
    nonce: Number(tx.nonce),
    to: tx.to,
    value: tx.value,
    data: tx.input,
    gasLimit: tx.gas,
    accessList: tx.accessList,
    // for type 2 nodes fill gasPrice with the price paid, which is not signed
    ...(type === 2
      ? { maxFeePerGas: tx.maxFeePerGas, maxPriorityFeePerGas: tx.maxPriorityFeePerGas }
      : { gasPrice: tx.gasPrice }),
  });
  return SigningKey.recoverPublicKey(keccak256(unsignedSerialized), { r: tx.r, s: tx.s, v: tx.v });
};

// a slow or busy service must not block the search
const fetchResult = async (url: string, init?: RequestInit) => {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  const { result, error } = await response.json();
  if (error) throw new Error(error.message);
  return result;
};

const fetchEtherscan = async (query: URLSearchParams) => {
  const url = `https://api.etherscan.io/v2/api?${query}`;
  const result = await fetchResult(url);
  if (typeof result !== "string" || !/rate limit/i.test(result)) return result;
  // the free plan allows 3 calls per second, and one search can make more
  await new Promise(resolve => setTimeout(resolve, 1_100));
  return fetchResult(url);
};

const findOnNetwork = async (address: string, { infura, chainId }: (typeof LOOKUP_NETWORKS)[number]) => {
  const query = new URLSearchParams({
    chainid: String(chainId),
    module: "account",
    action: "txlist",
    address,
    page: "1",
    // shortcut: only the last 100 transactions are searched, raise it if active receivers are not found
    offset: "100",
    sort: "desc",
    apikey: process.env.NEXT_PUBLIC_ETHERSCAN_API_KEY ?? "",
  });
  const list = await fetchEtherscan(query);
  // on errors Etherscan returns a text
  if (!Array.isArray(list)) throw new Error(list);

  // only transactions sent by the address are signed with its key
  const sent = list.filter((tx: { from: string }) => tx.from.toLowerCase() === address.toLowerCase());
  for (const { hash } of sent.slice(0, 5)) {
    const tx: RpcTransaction | null = await fetchResult(
      `https://${infura}.infura.io/v3/${process.env.NEXT_PUBLIC_INFURA_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getTransactionByHash", params: [hash] }),
      },
    );
    if (!tx) continue;
    try {
      const publicKey = recoverPublicKey(tx);
      if (publicKeyToAddress(publicKey).toLowerCase() === address.toLowerCase()) return publicKey;
    } catch (error) {
      // ethers may not know the type of this transaction, an older one can still work
      console.error(`Could not recover the public key from ${hash}:`, error);
    }
  }
};

export type LookupResult = {
  address: string;
  publicKey?: string;
  network?: string;
  // networks that did not answer, the public key can still be there
  unchecked: string[];
};

/** Finds the public key of an address from a transaction it has sent */
export const findPublicKey = async (address: string): Promise<LookupResult> => {
  const unchecked: string[] = [];
  for (const network of LOOKUP_NETWORKS) {
    try {
      const publicKey = await findOnNetwork(address, network);
      if (publicKey) return { address, publicKey, network: network.label, unchecked };
    } catch (error) {
      console.error(`Public key lookup failed on ${network.label}:`, error);
      unchecked.push(network.label);
    }
  }
  return { address, unchecked };
};

/** A result of the previous address must never be shown for the current one */
export const resultFor = (address: string, result?: LookupResult) => (result?.address === address ? result : undefined);
