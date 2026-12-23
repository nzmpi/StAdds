import assert from "node:assert/strict";
import { test } from "node:test";

test("wallet apps never receive the Alchemy key of the visitor", async () => {
  const apiKeys = JSON.stringify({ alchemy: "alchemy-key" });
  globalThis.localStorage = { getItem: () => apiKeys } as unknown as Storage;
  // the keys are read when the module loads
  const { appChains, wagmiConnectors } = await import("../services/web3/wagmiConnectors");

  assert.match(JSON.stringify(appChains.publicClient({ chainId: 137 }).transport), /alchemy-key/);
  const wallets = wagmiConnectors().filter(({ id }) => id !== "burner-wallet");
  assert.ok(wallets.length > 0);
  for (const { id, chains } of wallets) assert.doesNotMatch(JSON.stringify(chains), /alchemy-key/, id);
});
