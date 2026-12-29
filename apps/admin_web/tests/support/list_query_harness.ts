import "./browser_globals";

import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { afterEach, beforeEach } from "bun:test";
import { createApp, effectScope, nextTick } from "vue";

import { adminFilterSearchDelayMs } from "../../src/core/ui/use_admin_filters";

/**
 * Runs a list composable inside a Vue Query app with `fetch` replaced, so a
 * test can change a filter and read the request the admin Web sends. Every
 * request answers with an empty list page.
 */
export function useListQueryHarness() {
  const requests: URL[] = [];
  const realFetch = globalThis.fetch;
  const scopes: Array<ReturnType<typeof effectScope>> = [];

  beforeEach(() => {
    requests.length = 0;
    globalThis.fetch = (async (input: string | URL | Request) => {
      requests.push(new URL(String(input instanceof Request ? input.url : input)));
      return new Response(JSON.stringify({ data: { items: [], nextCursor: null } }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    for (const scope of scopes.splice(0)) scope.stop();
  });

  function mount<T>(setup: (queryClient: QueryClient) => T): T {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    });
    const app = createApp({});
    app.use(VueQueryPlugin, { queryClient });
    const scope = effectScope();
    scopes.push(scope);
    return app.runWithContext(() => scope.run(() => setup(queryClient)))!;
  }

  /** Let selects apply and requests start. */
  async function settle(ms = 15) {
    await nextTick();
    await Bun.sleep(ms);
  }

  /** Let a search field's typing pause pass. */
  function settleSearch() {
    return settle(adminFilterSearchDelayMs + 40);
  }

  function lastRequest(pathname: string) {
    const match = requests.filter((url) => url.pathname.endsWith(pathname)).at(-1);
    if (!match) throw new Error(`No request to ${pathname}; saw ${requests.map(String).join(", ")}`);
    return match;
  }

  function requestsTo(pathname: string) {
    return requests.filter((url) => url.pathname.endsWith(pathname));
  }

  return { lastRequest, mount, requests, requestsTo, settle, settleSearch };
}
