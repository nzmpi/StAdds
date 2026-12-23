import { createElement } from "react";
import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error its types need another version of the React types
import { act, create } from "react-test-renderer";
import { WagmiConfig, createConfig } from "wagmi";
import { usePublicKey } from "~~/hooks/usePublicKey";
import { appChains } from "~~/services/web3/wagmiConnectors";

const ADDRESS = "0x1563915e194D8CfBA1943570603F7606A3115508";
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

test("reading a failing contract again does not restart the search", async () => {
  let contractReads = 0;
  let searches = 0;
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const { id, method } = JSON.parse(init.body as string);
    const headers = { "Content-Type": "application/json" };
    const answer = (body: object) => new Response(JSON.stringify({ jsonrpc: "2.0", id, ...body }), { headers });
    if (method === "eth_call") {
      contractReads++;
      return answer({ error: { code: -32000, message: "busy" } });
    }
    if (method === "eth_getTransactionCount") {
      searches++;
      // the first request of the search never ends
      return new Promise(() => undefined);
    }
    return answer({ result: "0x60" });
  }) as typeof fetch;

  const config = createConfig({ publicClient: appChains.publicClient });
  let hook: ReturnType<typeof usePublicKey> | undefined;
  const Probe = () => {
    hook = usePublicKey(ADDRESS);
    return null;
  };
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  let page: any;
  await act(async () => {
    page = create(createElement(WagmiConfig, { config: config as any }, createElement(Probe)));
  });
  // the site tries to read the contract a few times before it gives up
  for (let i = 0; i < 40 && searches === 0; ++i) await act(() => wait(100));
  assert.equal(searches, 1);

  const before = contractReads;
  await act(async () => {
    await config.queryClient.refetchQueries();
    await wait(200);
  });
  assert.ok(contractReads > before);
  assert.equal(searches, 1);
  assert.equal(hook?.isLoading, true);

  await act(async () => page.unmount());
  config.queryClient.clear();
});
