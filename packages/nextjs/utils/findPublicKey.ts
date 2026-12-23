import { publicKeyToAddress } from "./stealth";
import { InfuraProvider, SigningKey, Transaction, TransactionResponse, keccak256 } from "ethers";

// `name` is the network name in ethers
export const LOOKUP_NETWORKS = [
  { name: "mainnet", label: "Mainnet", chainId: 1 },
  { name: "sepolia", label: "Sepolia", chainId: 11155111 },
  { name: "matic", label: "Polygon", chainId: 137 },
  { name: "optimism", label: "Optimism", chainId: 10 },
  { name: "arbitrum", label: "Arbitrum", chainId: 42161 },
];

export const recoverPublicKey = (tx: TransactionResponse) => {
  const unsignedTx = Transaction.from({
    type: tx.type,
    chainId: tx.chainId,
    nonce: tx.nonce,
    to: tx.to,
    value: tx.value,
    data: tx.data,
    gasLimit: tx.gasLimit,
    accessList: tx.accessList,
    // for type 2 ethers fills gasPrice with the price paid, which is not signed
    ...(tx.type === 2
      ? { maxFeePerGas: tx.maxFeePerGas, maxPriorityFeePerGas: tx.maxPriorityFeePerGas }
      : { gasPrice: tx.gasPrice }),
  });
  return SigningKey.recoverPublicKey(keccak256(unsignedTx.unsignedSerialized), tx.signature);
};

const findOnNetwork = async (address: string, { name, chainId }: (typeof LOOKUP_NETWORKS)[number]) => {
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
  const { result } = await (await fetch(`https://api.etherscan.io/v2/api?${query}`)).json();
  // on errors `result` is a text
  if (!Array.isArray(result)) throw new Error(result);

  // only transactions sent by the address are signed with its key
  const sent = result.filter((tx: { from: string }) => tx.from.toLowerCase() === address.toLowerCase());
  const provider = new InfuraProvider(name, process.env.NEXT_PUBLIC_INFURA_API_KEY);
  for (const { hash } of sent.slice(0, 5)) {
    try {
      const tx = await provider.getTransaction(hash);
      const publicKey = tx && recoverPublicKey(tx);
      if (publicKey && publicKeyToAddress(publicKey).toLowerCase() === address.toLowerCase()) return publicKey;
    } catch (error) {
      // ethers may not know the type of this transaction, an older one can still work
      console.error(`Could not recover the public key from ${hash}:`, error);
    }
  }
};

/** Finds the public key of an address from a transaction it has sent */
export const findPublicKey = async (address: string) => {
  for (const network of LOOKUP_NETWORKS) {
    try {
      const publicKey = await findOnNetwork(address, network);
      if (publicKey) return { publicKey, network: network.label };
    } catch (error) {
      // one broken network must not stop the search
      console.error(`Public key lookup failed on ${network.label}:`, error);
    }
  }
};
