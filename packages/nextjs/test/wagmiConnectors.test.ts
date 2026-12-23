import assert from "node:assert/strict";
import { test } from "node:test";

const ALCHEMY_KEY = "alchemy-key";
const saved = { "stadds.apiKeys": JSON.stringify({ alchemy: ALCHEMY_KEY }) } as Record<string, string>;
globalThis.localStorage = {
  getItem: (name: string) => saved[name] ?? null,
  setItem: (name: string, value: string) => (saved[name] = value),
} as unknown as Storage;

test("wallet apps never receive the Alchemy key of the visitor", async () => {
  // the keys are read when the module loads
  const { appChains, wagmiConnectors } = await import("../services/web3/wagmiConnectors");

  assert.match(JSON.stringify(appChains.publicClient({ chainId: 137 }).transport), /alchemy-key/);
  const wallets = wagmiConnectors().filter(({ id }) => id !== "burner-wallet");
  assert.ok(wallets.length > 0);
  for (const { id, chains } of wallets) assert.doesNotMatch(JSON.stringify(chains), /alchemy-key/, id);
});

test("the burner wallet uses a free node if the Alchemy key does not work", async () => {
  const { wagmiConnectors } = await import("../services/web3/wagmiConnectors");
  const hosts: string[] = [];
  globalThis.fetch = (async (url: string) => {
    hosts.push(new URL(url).host);
    // the browser hides the 401 of Alchemy from the site
    if (url.includes(ALCHEMY_KEY)) throw new TypeError("Failed to fetch");
    const headers = { "Content-Type": "application/json" };
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x89" }), { headers });
  }) as typeof fetch;

  const burner = wagmiConnectors().find(({ id }) => id === "burner-wallet");
  assert.equal(await (await burner?.getWalletClient())?.getChainId(), 137);
  assert.deepEqual(hosts, ["polygon-mainnet.g.alchemy.com", "polygon.drpc.org"]);
});
