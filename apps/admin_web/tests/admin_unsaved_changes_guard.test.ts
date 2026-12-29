import "./support/browser_globals";

import { describe, expect, test } from "bun:test";
import { createSSRApp, defineComponent, h, reactive, ref } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { renderToString } from "vue/server-renderer";

import { useDrawerDirtyGuard } from "../src/core/ui/use_drawer_dirty_guard";

/** An editor with two forms on a routed page, as the admin pages have. */
async function openEditor() {
  const open = ref(true);
  const details = reactive({
    clientRequestId: "first",
    name: "Ana",
    note: null as string | null,
    status: "new"
  });
  const followUp = reactive({ note: "" });
  let guard!: ReturnType<typeof useDrawerDirtyGuard<"details" | "followUp">>;
  const Page = defineComponent({
    setup() {
      guard = useDrawerDirtyGuard({
        drawer: open,
        forms: { details: () => details, followUp: () => followUp }
      });
      return () => h("div");
    }
  });
  const router = createRouter({
    history: createMemoryHistory("/"),
    routes: [
      { path: "/page", component: Page },
      { path: "/other", component: { render: () => h("div") } },
      { path: "/login", name: "login", component: { render: () => h("div") } }
    ]
  });
  const app = createSSRApp({ render: () => h(RouterView) });
  await router.push("/page");
  app.use(router);
  await renderToString(app);
  return { details, followUp, guard, open, router };
}

const tick = () => Bun.sleep(5);

describe("unsaved changes guard", () => {
  test("an untouched editor closes at once", async () => {
    const { details, guard, open } = await openEditor();
    details.note = "";
    details.clientRequestId = "second";
    guard.drawer.value = false;
    expect(open.value).toBe(false);
    expect(guard.confirmOpen.value).toBe(false);
  });

  test("edits ask first; Keep editing stays and Discard closes", async () => {
    const { details, guard, open } = await openEditor();
    details.name = "Anna";
    guard.drawer.value = false;
    expect(open.value).toBe(true);
    expect(guard.confirmOpen.value).toBe(true);
    guard.confirmOpen.value = false;
    expect(open.value).toBe(true);
    guard.drawer.value = false;
    guard.confirmDiscard();
    expect(open.value).toBe(false);
    expect(guard.isDirty.value).toBe(false);
  });

  test("a saved form is clean without hiding edits in the other", async () => {
    const { details, followUp, guard, open } = await openEditor();
    details.name = "Anna";
    followUp.note = "Called";
    guard.markClean("details");
    expect(guard.isFormDirty("details")).toBe(false);
    expect(guard.isDirty.value).toBe(true);
    guard.markClean("followUp");
    guard.drawer.value = false;
    expect(open.value).toBe(false);
  });

  test("newer server values fill only the fields left alone", async () => {
    const { details, guard } = await openEditor();
    details.name = "Anna";
    guard.refill("details", () =>
      Object.assign(details, { name: "Ana", status: "contacted" })
    );
    expect(details).toMatchObject({ name: "Anna", status: "contacted" });
    expect(guard.isFormDirty("details")).toBe(true);
    details.name = "Ana";
    expect(guard.isFormDirty("details")).toBe(false);
  });

  test("a saved form takes the saved values, except what was edited after the save was sent", async () => {
    const { details, guard } = await openEditor();
    Object.assign(details, { name: "Anna ", note: "Draft" });
    const sent = guard.values("details");
    details.note = "Longer";
    guard.refill("details", () => Object.assign(details, { name: "Anna", note: "Draft" }), sent);
    expect(details).toMatchObject({ name: "Anna", note: "Longer" });
    details.note = "Draft";
    expect(guard.isDirty.value).toBe(false);
  });

  test("replacing one form asks only about that form", async () => {
    const { details, followUp, guard } = await openEditor();
    followUp.note = "Called";
    let replaced = 0;
    guard.requestLeave(() => (replaced += 1), ["details"]);
    expect(replaced).toBe(1);
    details.name = "Anna";
    guard.requestLeave(() => (replaced += 1), ["details"]);
    expect(replaced).toBe(1);
    guard.confirmDiscard();
    expect(replaced).toBe(2);
    expect(guard.isFormDirty("followUp")).toBe(true);
  });

  test("leaving the route or changing its query asks first", async () => {
    const { details, guard, router } = await openEditor();
    details.name = "Anna";
    const stayed = router.push("/other");
    await tick();
    expect(guard.confirmOpen.value).toBe(true);
    guard.confirmOpen.value = false;
    await stayed;
    expect(router.currentRoute.value.path).toBe("/page");

    const query = router.push("/page?open=2");
    await tick();
    expect(guard.confirmOpen.value).toBe(true);
    guard.confirmDiscard();
    await query;
    expect(router.currentRoute.value.query.open).toBe("2");

    await router.push("/other");
    expect(router.currentRoute.value.path).toBe("/other");
  });

  test("an ended session reaches sign-in without a question", async () => {
    const { details, guard, router } = await openEditor();
    details.name = "Anna";
    await router.replace({ name: "login" });
    expect(router.currentRoute.value.path).toBe("/login");
    expect(guard.confirmOpen.value).toBe(false);
  });
});
