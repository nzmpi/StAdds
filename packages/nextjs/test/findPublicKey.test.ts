import { RpcTransaction, findPublicKey, recoverPublicKey, resultFor } from "../utils/findPublicKey";
import { NETWORKS } from "../utils/networks";
import { Transaction, TransactionRequest, Wallet, toQuantity } from "ethers";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const wallet = new Wallet("0x" + "22".repeat(32));
const other = new Wallet("0x" + "11".repeat(32));
const { address } = wallet;
const publicKey = wallet.signingKey.publicKey;

const accessList = [{ address, storageKeys: [] }];
const LEGACY = { type: 0, gasPrice: 5 };

/** Signs a transaction and returns it the way a node does */
const send = async (from: Wallet, fields: TransactionRequest) => {
  const request = { to: address, value: 1, nonce: 1, gasLimit: 21000, chainId: 137, ...fields };
  const tx = Transaction.from(await from.signTransaction(request));
  const { r, s, networkV, yParity } = tx.signature!;
  const rpc: RpcTransaction = {
    type: toQuantity(tx.type!),
    chainId: toQuantity(tx.chainId),
    nonce: toQuantity(tx.nonce),
    to: tx.to,
    value: toQuantity(tx.value),
    input: tx.data,
    gas: toQuantity(tx.gasLimit),
    // a node also returns gasPrice for EIP-1559 transactions
    gasPrice: "0x5",
    ...(tx.type === 2 && {
      maxFeePerGas: toQuantity(tx.maxFeePerGas!),
      maxPriorityFeePerGas: toQuantity(tx.maxPriorityFeePerGas!),
    }),
    ...(tx.type !== 0 && { accessList: tx.accessList! }),
    r,
    s,
    v: toQuantity(networkV ?? yParity),
  };
  return { hash: tx.hash!, from: from.address.toLowerCase(), rpc };
};

const TRANSACTIONS = {
  legacy: LEGACY,
  // before EIP-155 the chain id was not signed
  "old legacy": { ...LEGACY, chainId: 0 },
  "access list": { type: 1, gasPrice: 5, accessList },
  "EIP-1559": { type: 2, maxFeePerGas: 5, maxPriorityFeePerGas: 1, accessList },
};
for (const [name, fields] of Object.entries(TRANSACTIONS)) {
  test(`recovers the public key from ${name} transactions`, async () => {
    assert.equal(recoverPublicKey((await send(wallet, fields)).rpc), publicKey);
  });
}

type Sent = Awaited<ReturnType<typeof send>>;
// host of a node => its blocks with transactions
let chains: Record<string, Sent[][]> = {};
let down: string[] = [];
let etherscanAnswers: unknown[] = [];
let apiKeys = {};
let urls: string[] = [];

globalThis.localStorage = { getItem: () => JSON.stringify(apiKeys) } as unknown as Storage;

globalThis.fetch = (async (url: string, init: RequestInit) => {
  assert.ok(init.signal, "every request needs a time limit");
  urls.push(url);
  const { host } = new URL(url);
  const answer = (result: unknown) => new Response(JSON.stringify({ result }));
  if (down.includes(host)) return new Response("{}", { status: 429 });
  if (host === "api.etherscan.io") return answer(etherscanAnswers.shift());

  const { method, params } = JSON.parse(init.body as string);
  // block 100 is the first one with transactions
  const blocks = [...Array(100).fill([]), ...(chains[host] ?? [])] as Sent[][];
  const [first, second] = params;
  if (method === "eth_blockNumber") return answer(toQuantity(blocks.length + 49));
  if (method === "eth_getTransactionCount") {
    const known = second === "latest" ? blocks : blocks.slice(0, Number(second) + 1);
    return answer(toQuantity(known.flat().filter(({ from }) => from === first.toLowerCase()).length));
  }
  if (method === "eth_getBlockByNumber") {
    return answer({ transactions: blocks[Number(first)].map(({ from, rpc }) => ({ ...rpc, from })) });
  }
  return answer(blocks.flat().find(({ hash }) => hash === first)?.rpc ?? null);
}) as typeof fetch;

const [mainnet, , polygon] = NETWORKS;
const hostsOf = ({ nodes }: (typeof NETWORKS)[number]) => nodes.map(url => new URL(url).host);
const setChain = (network: (typeof NETWORKS)[number], blocks: Sent[][]) => {
  for (const host of hostsOf(network)) chains[host] = blocks;
};

beforeEach(() => {
  chains = {};
  down = [];
  etherscanAnswers = [];
  apiKeys = {};
  urls = [];
});

test("finds the last sent transaction and skips incoming ones and networks that fail", async () => {
  down = hostsOf(mainnet);
  setChain(polygon, [
    [await send(other, LEGACY)],
    [await send(wallet, LEGACY), await send(other, LEGACY)],
    [await send(other, LEGACY)],
  ]);
  assert.deepEqual(await findPublicKey(address), { address, publicKey, network: "Polygon", unchecked: ["Mainnet"] });
});

test("uses an older transaction if ethers does not know the type of the last one", async () => {
  const unknown = await send(wallet, LEGACY);
  unknown.rpc = { ...unknown.rpc, type: "0x7f" };
  setChain(mainnet, [[await send(wallet, LEGACY)], [], [unknown]]);
  assert.equal((await findPublicKey(address)).publicKey, publicKey);
});

test("tells apart not found and not checked", async () => {
  assert.deepEqual(await findPublicKey(address), { address, unchecked: [] });

  down = NETWORKS.flatMap(hostsOf);
  assert.deepEqual(await findPublicKey(address), { address, unchecked: NETWORKS.map(({ label }) => label) });
});

test("uses the second node if the first one is busy, and stays on it", async () => {
  setChain(mainnet, [[await send(wallet, LEGACY)]]);
  down = [hostsOf(mainnet)[0]];
  assert.deepEqual(await findPublicKey(address), { address, publicKey, network: "Mainnet", unchecked: [] });
  assert.equal(urls.filter(url => url === mainnet.nodes[0]).length, 1);
});

test("uses the keys of the visitor and sends them only to their service", async () => {
  apiKeys = { alchemy: "alchemy-key", etherscan: "etherscan-key" };
  const sent = await send(wallet, LEGACY);
  chains["eth-mainnet.g.alchemy.com"] = [[sent]];
  etherscanAnswers = ["Max calls per sec rate limit reached (3/sec)", [sent]];
  assert.equal((await findPublicKey(address)).publicKey, publicKey);
  assert.deepEqual(
    urls.map(url => [new URL(url).host, ...(url.match(/alchemy-key|etherscan-key/g) ?? [])]),
    [
      ["api.etherscan.io", "etherscan-key"],
      ["api.etherscan.io", "etherscan-key"],
      ["eth-mainnet.g.alchemy.com", "alchemy-key"],
    ],
  );
});

test("falls back to the free nodes if the keys of the visitor do not work", async () => {
  apiKeys = { alchemy: "wrong", etherscan: "wrong" };
  down = ["eth-mainnet.g.alchemy.com"];
  etherscanAnswers = ["Invalid API Key"];
  setChain(mainnet, [[await send(wallet, LEGACY)]]);
  assert.deepEqual(await findPublicKey(address), { address, publicKey, network: "Mainnet", unchecked: [] });
});

test("sends no more requests after it is cancelled", async () => {
  setChain(polygon, [[await send(wallet, LEGACY)]]);
  const controller = new AbortController();
  const search = findPublicKey(address, controller.signal);
  controller.abort();
  assert.equal((await search).publicKey, undefined);
  assert.equal(urls.length, 1);
});

test("never uses the result of another address", () => {
  const result = { address, publicKey, unchecked: [] };
  assert.equal(resultFor(address, result), result);
  assert.equal(resultFor(other.address, result), undefined);
});
