import { loadApiKeys } from "./apiKeys";
import { NETWORKS, getNodeUrls } from "./networks";
import { publicKeyToAddress } from "./stealth";
import { SigningKey, Transaction, keccak256, toQuantity } from "ethers";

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

const REQUEST_TIMEOUT_MS = 5_000;
const NETWORK_TIMEOUT_MS = 20_000;
// the last transaction can be of a type that ethers doesn't know, an older one can still work
const MAX_TRANSACTIONS = 3;

const fetchResult = async (url: string, cancelled?: AbortSignal, init?: RequestInit) => {
  cancelled?.throwIfAborted();
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  const { result, error } = await response.json();
  if (error) throw new Error(error.message);
  return result;
};

type Network = (typeof NETWORKS)[number];

const createNode = (network: Network, cancelled?: AbortSignal) => {
  const deadline = Date.now() + NETWORK_TIMEOUT_MS;
  const urls = getNodeUrls(network);
  let current = 0;
  return async (method: string, ...params: unknown[]) => {
    if (Date.now() > deadline) throw new Error(`${network.label} is too slow`);
    let lastError;
    for (let attempt = 0; attempt < urls.length; ++attempt) {
      try {
        return await fetchResult(urls[current], cancelled, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        });
      } catch (error) {
        lastError = error;
        // stay on the next node, this one is probably busy for longer
        current = (current + 1) % urls.length;
      }
    }
    throw lastError;
  };
};

type Node = ReturnType<typeof createNode>;

/** Returns the public key only if it belongs to the address */
const checkedPublicKey = (address: string, tx: RpcTransaction) => {
  try {
    const publicKey = recoverPublicKey(tx);
    if (publicKeyToAddress(publicKey).toLowerCase() === address.toLowerCase()) return publicKey;
  } catch (error) {
    console.error("Could not recover the public key from a transaction:", error);
  }
};

/**
 * Finds sent transactions with a node only. A node knows how many transactions an address had sent
 * at any block, so a binary search finds the block of the last one.
 */
const searchBlocks = async (address: string, node: Node, firstBlock = 0) => {
  const countAt = async (block: number | "latest") =>
    Number(await node("eth_getTransactionCount", address, block === "latest" ? block : toQuantity(block)));

  const total = await countAt("latest");
  if (total === 0) return;
  let last = Number(await node("eth_blockNumber"));

  for (let count = total; count > Math.max(0, total - MAX_TRANSACTIONS); --count) {
    // the first block where the address had sent `count` transactions
    let first = firstBlock;
    while (first < last) {
      const middle = Math.floor((first + last) / 2);
      if ((await countAt(middle)) >= count) last = middle;
      else first = middle + 1;
    }
    const block = await node("eth_getBlockByNumber", toQuantity(last), true);
    const sent = block.transactions.filter((tx: { from: string }) => tx.from.toLowerCase() === address.toLowerCase());
    for (const tx of sent) {
      const publicKey = checkedPublicKey(address, tx);
      if (publicKey) return publicKey;
    }
  }
};

/** The same with Etherscan, it needs fewer requests */
const searchEtherscan = async (
  address: string,
  node: Node,
  chainId: number,
  apikey: string,
  cancelled?: AbortSignal,
) => {
  const query = new URLSearchParams({
    chainid: String(chainId),
    module: "account",
    action: "txlist",
    address,
    page: "1",
    offset: "100",
    sort: "desc",
    apikey,
  });
  const url = `https://api.etherscan.io/v2/api?${query}`;
  let list = await fetchResult(url, cancelled);
  if (typeof list === "string" && /rate limit/i.test(list)) {
    // the free plan allows 3 calls per second, and one search can make more
    await new Promise(resolve => setTimeout(resolve, 1_100));
    list = await fetchResult(url, cancelled);
  }
  // on errors Etherscan returns a text
  if (!Array.isArray(list)) throw new Error(list);

  const sent = list.filter((tx: { from: string }) => tx.from.toLowerCase() === address.toLowerCase());
  for (const { hash } of sent.slice(0, MAX_TRANSACTIONS)) {
    const tx = await node("eth_getTransactionByHash", hash);
    const publicKey = tx && checkedPublicKey(address, tx);
    if (publicKey) return publicKey;
  }
};

const findOnNetwork = async (address: string, network: Network, cancelled?: AbortSignal) => {
  const { etherscan } = loadApiKeys();
  if (etherscan) {
    try {
      const publicKey = await searchEtherscan(
        address,
        createNode(network, cancelled),
        network.chainId,
        etherscan,
        cancelled,
      );
      if (publicKey) return publicKey;
    } catch (error) {
      // for example, some networks need a paid plan
      console.error(`Etherscan failed on ${network.label}:`, error);
    }
  }
  return searchBlocks(address, createNode(network, cancelled), network.firstBlock);
};

export type LookupResult = {
  address: string;
  publicKey?: string;
  network?: string;
  // networks that did not answer, the public key can still be there
  unchecked: string[];
};

/** Finds the public key of an address from a transaction it has sent. No new requests start once it is cancelled. */
export const findPublicKey = async (address: string, cancelled?: AbortSignal): Promise<LookupResult> => {
  const unchecked: string[] = [];
  for (const network of NETWORKS) {
    try {
      const publicKey = await findOnNetwork(address, network, cancelled);
      if (publicKey) return { address, publicKey, network: network.label, unchecked };
    } catch (error) {
      if (cancelled?.aborted) break;
      console.error(`Public key lookup failed on ${network.label}:`, error);
      unchecked.push(network.label);
    }
  }
  return { address, unchecked };
};

/** A result of the previous address must never be shown for the current one */
export const resultFor = (address: string, result?: LookupResult) => (result?.address === address ? result : undefined);
