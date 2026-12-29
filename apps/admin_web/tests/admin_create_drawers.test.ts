import { usePageHarness } from "./support/page_harness";

import { describe, expect, test } from "bun:test";
import { createSSRApp, defineComponent, h, nextTick, reactive } from "vue";
import { routeLocationKey, routerKey } from "vue-router";
import { renderToString } from "vue/server-renderer";

import {
  adminCreatePath,
  useAdminCreateDeepLink
} from "../src/core/navigation/use_admin_create_deep_link";

const read = (path: string) =>
  Bun.file(new URL(`../src/${path}`, import.meta.url)).text();

function headerActions(source: string) {
  return source.match(/<AdminPageHeader[\s\S]*?<\/AdminPageHeader>/)?.[0] ?? "";
}

// The page's route and router, as vue-router provides them, without a
// browser history.
async function visit(query: Record<string, string>, canCreate: boolean) {
  const opened: string[] = [];
  const route = reactive({ path: "/sermons", query: { ...query } });
  const replaced: unknown[] = [];
  const router = {
    replace: (to: { query: Record<string, string> }) => {
      replaced.push(to);
      route.query = to.query;
      return Promise.resolve();
    }
  };
  const Page = defineComponent({
    setup() {
      useAdminCreateDeepLink(() => opened.push("create"), () => canCreate);
      return () => h("div");
    }
  });
  const app = createSSRApp({ render: () => h(Page) });
  app.provide(routeLocationKey, route as never);
  app.provide(routerKey, router as never);
  await renderToString(app);
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
  return { opened, query: route.query, replaced: replaced.length };
}

const pages = usePageHarness();

describe("create drawers", () => {
  test("a sermon is created in a drawer opened by the page's one primary action", async () => {
    const [page, drawer] = await Promise.all([
      read("features/sermons/pages/SermonsPage.vue"),
      read("features/sermons/components/SermonCreateDrawer.vue")
    ]);
    const header = headerActions(page);

    expect(header).toContain('@click="openCreateSermon"');
    expect(header).toContain('color="primary"');
    expect(header).toContain('t("sermonPage.new")');
    // The form no longer sits beside the list.
    expect(page).not.toContain("SermonManualDraftCard");
    expect(page).not.toContain('lg="4"');
    expect(page).toContain('<SermonCreateDrawer');
    expect(page).toContain('v-model:open="createDrawer"');
    expect(drawer).toContain("<AdminResponsiveDrawer");
    expect(drawer).toContain("<AdminDrawerHeader");
    expect(drawer).toContain('type="submit"');
    // A code the system writes is not a field the admin edits.
    expect(drawer).not.toContain('v-model="form.transcriptSource"');
  });

  test("?create=1 opens the create drawer once and is dropped from the address", async () => {
    expect(adminCreatePath("/sermons")).toBe("/sermons?create=1");

    const allowed = await visit({ create: "1", status: "draft" }, true);
    expect(allowed.opened).toEqual(["create"]);
    expect(allowed.query).toEqual({ status: "draft" });

    const refused = await visit({ create: "1" }, false);
    expect(refused.opened).toEqual([]);
    expect(refused.query).toEqual({});

    const plain = await visit({}, true);
    expect(plain.opened).toEqual([]);
    expect(plain.replaced).toBe(0);
  });

  test("the dashboard's New member opens the member form", async () => {
    const { default: page } = await import("../src/features/members/pages/MembersPage.vue");
    const { child, router } = await pages.renderPage(page, adminCreatePath("/page"));
    const guard = child("AdminUnsavedChangesDialog").props.guard;
    expect(guard.drawer.value).toBe(true);
    expect(guard.isDirty.value).toBe(false);
    expect(router.currentRoute.value.query).toEqual({});
  });
});
