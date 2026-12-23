import { LOOKUP_NETWORKS, RpcTransaction, findPublicKey, recoverPublicKey, resultFor } from "../utils/findPublicKey";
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
// chain id => transactions or an error text
let etherscan: Record<string, Sent[] | string> = {};
let refusals = 0;
let infuraStatus = 200;
let infuraCalls = 0;

globalThis.fetch = (async (url: string, init: RequestInit) => {
  assert.ok(init.signal, "every request needs a time limit");
  const { host, searchParams } = new URL(url);
  if (host === "api.etherscan.io") {
    if (refusals-- > 0) return new Response(JSON.stringify({ result: "Max calls per sec rate limit reached (3/sec)" }));
    return new Response(JSON.stringify({ result: etherscan[searchParams.get("chainid")!] ?? [] }));
  }
  ++infuraCalls;
  const [hash] = JSON.parse(init.body as string).params;
  const sent = Object.values(etherscan).flatMap(list => (typeof list === "string" ? [] : list));
  const result = sent.find(tx => tx.hash === hash)?.rpc ?? null;
  return new Response(JSON.stringify({ result }), { status: infuraStatus });
}) as typeof fetch;

beforeEach(() => {
  etherscan = {};
  refusals = 0;
  infuraStatus = 200;
  infuraCalls = 0;
});

test("skips incoming transactions and networks that fail", async () => {
  etherscan = {
    1: "Invalid API Key",
    137: [await send(other, LEGACY), await send(wallet, LEGACY)],
  };
  assert.deepEqual(await findPublicKey(address), { address, publicKey, network: "Polygon", unchecked: ["Mainnet"] });
  assert.equal(infuraCalls, 1);
});

test("tells apart not found and not checked", async () => {
  assert.deepEqual(await findPublicKey(address), { address, unchecked: [] });

  for (const { chainId } of LOOKUP_NETWORKS) etherscan[chainId] = "Invalid API Key";
  assert.deepEqual(await findPublicKey(address), { address, unchecked: LOOKUP_NETWORKS.map(({ label }) => label) });
});

test("asks Etherscan again after its rate limit", async () => {
  etherscan = { 1: [await send(wallet, LEGACY)] };
  refusals = 1;
  assert.deepEqual(await findPublicKey(address), { address, publicKey, network: "Mainnet", unchecked: [] });
});

test("does not retry a busy node", async () => {
  etherscan = { 137: [await send(wallet, LEGACY)] };
  infuraStatus = 429;
  assert.deepEqual(await findPublicKey(address), { address, unchecked: ["Polygon"] });
  assert.equal(infuraCalls, 1);
});

test("never uses the result of another address", () => {
  const result = { address, publicKey, unchecked: [] };
  assert.equal(resultFor(address, result), result);
  assert.equal(resultFor(other.address, result), undefined);
});
