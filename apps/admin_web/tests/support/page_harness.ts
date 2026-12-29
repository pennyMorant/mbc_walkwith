import "./render_vue";

import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { adminPermissionSchema } from "@mbc/api-contracts";
import { afterEach, beforeEach } from "bun:test";
import { createPinia, type Pinia } from "pinia";
import {
  createApp,
  createSSRApp,
  effectScope,
  h,
  nextTick,
  type App,
  type Component,
  type ComponentPublicInstance,
  type FunctionalComponent
} from "vue";
import { createMemoryHistory, createRouter, RouterView, type Router } from "vue-router";
import { renderToString } from "vue/server-renderer";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";

import { useAdminAuthStore } from "../../src/core/auth/auth_store";

type Answer = (request: { body: unknown; url: URL }) => unknown;
type SentRequest = { method: string; path: string; url: URL; body: unknown };

/** What a route throws to answer like the backend's error envelope. */
export class FailedAnswer {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly nextAction?: string
  ) {}
}

/**
 * Runs a page, or its controller, against a fake backend. A route is
 * "METHOD /path" (the path after `/admin`) with what it answers; every other
 * request answers with an empty list.
 */
export function usePageHarness() {
  const routes = new Map<string, Answer>();
  const sent: SentRequest[] = [];
  const realFetch = globalThis.fetch;
  const scopes: Array<ReturnType<typeof effectScope>> = [];

  beforeEach(() => {
    routes.clear();
    sent.length = 0;
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      const method = init?.method ?? "GET";
      const path = url.pathname.replace(/^.*\/admin(?=\/)/, "");
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : null;
      sent.push({ method, path, url, body });
      try {
        const answer = routes.get(`${method} ${path}`);
        const data = answer ? await answer({ body, url }) : { items: [], nextCursor: null };
        return json(200, { data });
      } catch (error) {
        if (!(error instanceof FailedAnswer)) throw error;
        return json(error.status, { error: { code: error.code, message: error.code, nextAction: error.nextAction } });
      }
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    for (const scope of scopes.splice(0)) scope.stop();
  });

  function provideCore(app: App, pinia: Pinia = createPinia()) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    });
    app.use(pinia);
    app.use(VueQueryPlugin, { queryClient });
    app.runWithContext(() => {
      useAdminAuthStore().permissions = [...adminPermissionSchema.options];
    });
    return queryClient;
  }

  /** Runs a controller as its page's setup does. */
  function runController<T>(setup: () => T): T {
    const app = createApp({});
    provideCore(app);
    // Without a page there is no route to leave; vue-router says so.
    const warn = console.warn;
    console.warn = () => {};
    const scope = effectScope();
    scopes.push(scope);
    try {
      return app.runWithContext(() => scope.run(setup))!;
    } finally {
      console.warn = warn;
    }
  }

  /** Renders a page inside the router and hands out its live components. */
  async function renderPage(page: Component, path = "/page") {
    const found: ComponentPublicInstance[] = [];
    const router: Router = createRouter({
      history: createMemoryHistory("/"),
      routes: [
        { path: "/page", component: page },
        { path: "/other", component: { render: () => h("p", "other") } },
        { path: "/login", name: "login", component: { render: () => h("p", "login") } }
      ]
    });
    const app = createSSRApp({
      render: () => h(components.VApp, null, () => h(RouterView))
    });
    provideCore(app);
    app.use(createVuetify({ components: { ...components, VDialog: OpenDialog }, ssr: { clientWidth: 1280 } }));
    app.mixin({
      created() {
        found.push(this as unknown as ComponentPublicInstance);
      }
    });
    await router.push(path);
    app.use(router);
    await renderToString(app);
    await settle();

    function child(name: string) {
      const instance = found.findLast(
        (item) =>
          item.$options.__name === name || item.$options.name === name
      );
      if (!instance) throw new Error(`${name} is not on the page.`);
      const props = instance.$.vnode.props ?? {};
      return {
        props: instance.$props as Record<string, any>,
        /** Presses what the component emits `event` for. */
        emit(event: string, ...args: unknown[]) {
          const handler = props[`on${event[0]!.toUpperCase()}${event.slice(1)}`];
          if (!handler) throw new Error(`${name} has no ${event} listener.`);
          handler(...args);
        }
      };
    }
    return { child, router };
  }

  async function settle(ms = 15) {
    await nextTick();
    await Bun.sleep(ms);
  }

  return {
    on: (route: string, answer: Answer) => void routes.set(route, answer),
    renderPage,
    runController,
    sent,
    settle
  };
}

/** The server renders no dialog content; a page test needs what is inside. */
const OpenDialog: FunctionalComponent = (_props, { slots }) => slots.default?.();

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });
}
