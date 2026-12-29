import { afterEach, expect, test } from "bun:test";

import { ApiClient } from "../src/core/api/client";

const realFetch = globalThis.fetch;
const realStorage = globalThis.localStorage;
afterEach(() => {
  globalThis.fetch = realFetch;
  Object.defineProperty(globalThis, "localStorage", {
    value: realStorage,
    configurable: true
  });
});

test("names a body's type only when there is a body", async () => {
  const sent: RequestInit[] = [];
  Object.defineProperty(globalThis, "localStorage", {
    value: { getItem: () => null },
    configurable: true
  });
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    sent.push(init);
    return Response.json({ data: {}, meta: {} });
  }) as unknown as typeof fetch;

  const client = new ApiClient("https://example.org/v1");
  await client.delete("/a");
  await client.get("/a");
  await client.post("/a", { b: 1 });
  const types = sent.map(
    ({ headers }) => (headers as Record<string, string>)["content-type"]
  );
  expect(types).toEqual([undefined, undefined, "application/json"]);
});
