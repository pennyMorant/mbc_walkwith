import { FailedAnswer, usePageHarness } from "./support/page_harness";

import { describe, expect, test } from "bun:test";
import { h, nextTick, reactive, ref, type Component } from "vue";

import type { DrawerDirtyGuard } from "../src/core/ui/use_drawer_dirty_guard";
import { useLifePostsPageController } from "../src/features/life-posts/composables/use_life_posts_page_controller";
import { usePrayerPage } from "../src/features/prayer/composables/use_prayer_page";
import { useSermonsPageController } from "../src/features/sermons/composables/use_sermons_page_controller";

const api = usePageHarness();
const load = async (path: string) =>
  ((await import(`../src/features/${path}`)) as { default: Component }).default;
const times = { createdAt: "2026-05-01T00:00:00.000Z", updatedAt: "2026-05-01T00:00:00.000Z" };

async function open(path: string, results: string, event: string, record: unknown) {
  const { child, router } = await api.renderPage(await load(path));
  child(results).emit(event, record);
  await api.settle();
  const guard = child("AdminUnsavedChangesDialog").props.guard as DrawerDirtyGuard;
  expect(guard.drawer.value).toBe(true);
  expect(guard.isDirty.value).toBe(false);
  return { child, guard, router };
}

async function expectGuarded(guard: DrawerDirtyGuard, router: { push(path: string): Promise<unknown>; currentRoute: { value: { path: string } } }) {
  guard.drawer.value = false;
  expect(guard.confirmOpen.value).toBe(true);
  expect(guard.drawer.value).toBe(true);
  guard.confirmOpen.value = false;
  const leaving = router.push("/other");
  await api.settle();
  expect(router.currentRoute.value.path).toBe("/page");
  expect(guard.confirmOpen.value).toBe(true);
  guard.confirmDiscard();
  await leaving;
  expect(router.currentRoute.value.path).toBe("/other");
}

describe("admin pages ask before unsaved edits are lost", () => {
  const request = {
    id: "care-1", userId: "m", memberDisplayName: "Ana", memberEmail: "a@example.com",
    title: "Visit", body: "Please", status: "submitted", ...times
  };

  test("a care note saved before its request's update failed leaves the request's edits to save", async () => {
    api.on("GET /care-requests", () => ({ items: [request], nextCursor: null }));
    api.on("PATCH /care-requests/care-1", () => {
      throw new FailedAnswer(503, "unavailable");
    });
    api.on("POST /care-requests/care-1/follow-ups", ({ body }) => (
      { ...(body as object), id: "f", careRequestId: "care-1", ...times }
    ));
    const { child, guard, router } = await open("care/pages/CarePage.vue", "CareRequestResults", "open", request);
    const drawer = child("CareRequestDrawer");
    drawer.props.form.internalNote = "Prefers mornings";
    drawer.emit("update:note", "Called");
    await api.settle();
    drawer.emit("save");
    await api.settle(40);
    expect(child("CareRequestDrawer").props.note).toBe("");
    expect(api.sent.filter(({ method }) => method !== "GET").map(({ method, body }) => [method, body])).toEqual([
      ["POST", { clientRequestId: expect.any(String), note: "Called" }],
      ["PATCH", { internalNote: "Prefers mornings" }]
    ]);
    expect(drawer.props.form.internalNote).toBe("Prefers mornings");
    await expectGuarded(guard, router);
  });

  test("a saved care follow-up counts as saved when reading its request fails; the list still tells the new status", async () => {
    let listed = request;
    api.on("GET /care-requests", () => ({ items: [listed], nextCursor: null }));
    api.on("GET /care-requests/care-1", () => {
      throw new FailedAnswer(503, "unavailable");
    });
    api.on("POST /care-requests/care-1/follow-ups", ({ body }) => {
      listed = { ...request, status: "in_progress" };
      return { ...(body as object), id: "f", careRequestId: "care-1", ...times };
    });
    const { child } = await open("care/pages/CarePage.vue", "CareRequestResults", "open", request);
    const drawer = child("CareRequestDrawer");
    drawer.emit("update:note", "Called");
    await api.settle();
    drawer.emit("save");
    await api.settle(40);
    expect(child("CareRequestDrawer").props.note).toBe("");
    expect(drawer.props.form.status).toBe("in_progress");
  });

  test("an account's details and new password are saved apart", async () => {
    const user = { id: "u1", email: "u@example.com", name: "Lee", role: "viewer", status: "active" };
    api.on("PATCH /users/u1", ({ body }) => ({ ...user, ...(body as object) }));
    const { child, guard, router } = await open("users/pages/UsersPage.vue", "AdminUserResults", "open", user);
    const drawer = child("AdminUserEditorDrawer");
    drawer.props.form.password = "half-typed";
    drawer.props.form.name = "Lee Chen";
    drawer.emit("save");
    await api.settle();
    expect(drawer.props.form).toMatchObject({ name: "Lee Chen", password: "half-typed" });
    expect((guard as any).isFormDirty("details")).toBe(false);
    await expectGuarded(guard, router);
  });

  test("a member", async () => {
    const member = {
      id: "m1", email: "m@example.com", displayName: "Mei", ...times,
      notificationSettings: { weeklyBulletin: true, sermonPublished: true, lifePostPublished: true, prayerUpdates: true }
    };
    api.on("GET /members/m1", () => member);
    const { child, guard, router } = await open("members/pages/MembersPage.vue", "MemberResults", "open", member);
    child("MemberEditorDrawer").props.form.phone = "555";
    await expectGuarded(guard, router);
  });

  test("a setting", async () => {
    const setting = { key: "church.phone", category: "church", label: "Phone", description: "", value: "1", ...times };
    const { child, guard, router } = await open("settings/pages/SettingsPage.vue", "SettingsCompletenessPanel", "open", setting);
    child("SettingsEditorDrawer").emit("update:valueText", "2");
    await expectGuarded(guard, router);
  });

  test("an image's details", async () => {
    const closed: boolean[] = [];
    const dialog = await load("media/components/MediaAssetEditDialog.vue");
    const asset = { id: "i", consentStatus: "approved", altText: "", caption: "", copyrightSource: null, focalX: 50, focalY: 50, originalFileName: "a.png", url: null };
    const { child } = await api.renderPage({
      render: () => h(dialog, {
        modelValue: true, asset, saving: false, error: "", usages: [], usagesLoading: false,
        usagesError: "", usagesRefreshError: "", "onUpdate:modelValue": (value: boolean) => closed.push(value)
      })
    });
    const guard = child("AdminUnsavedChangesDialog").props.guard as DrawerDirtyGuard;
    child("VTextarea").emit("update:modelValue", "Youth choir");
    child("AdminDialogActions").emit("cancel");
    expect(guard.confirmOpen.value).toBe(true);
    expect(closed).toEqual([]);
    guard.confirmDiscard();
    expect(closed).toEqual([false]);
  });
});

describe("commands that save only part of a form keep the rest", () => {
  test("a life post's status command", async () => {
    const post = {
      id: "p1", revision: 1, sourceLocale: "en", type: "sunday", title: "Picnic", body: "", meta: "", location: "",
      iconName: "church", startsAt: null, endsAt: null, visibility: "public", imageMediaId: null,
      imageUrl: null, sort: 0, ctaLabel: null, ctaUrl: null, registrationEnabled: false,
      registrationCapacity: null, registrationDeadline: null, registrationAllowCancellation: true,
      registrationMaxPartySize: 1, status: "needs_review", publishedAt: null, ...times
    };
    api.on("POST /life-posts/p1/return-draft", () => ({ ...post, revision: 2, status: "draft" }));
    const page = api.runController(useLifePostsPageController);
    page.openPost(post as never);
    page.form.title = "Church picnic";
    page.returnLifePostToDraft();
    await api.settle();
    expect(page.lifePostMutationErrorMessage.value).toBe("");
    expect(page.selectedPost.value).toMatchObject({ revision: 2, status: "draft" });
    expect(page.form.title).toBe("Church picnic");
    expect(page.editor.isDirty.value).toBe(true);
  });

  test("archiving a prayer", async () => {
    const prayer = {
      id: "r1", title: "Healing", body: "", visibility: "group", groupId: "g1",
      moderationNote: "", status: "approved", ...times
    };
    api.on("POST /prayer-requests/r1/archive", () => ({ ...prayer, status: "archived" }));
    const page = api.runController(usePrayerPage);
    page.openRequest(prayer as never);
    page.form.groupId = "g2";
    page.archive();
    await api.settle();
    expect(page.selectedRequest.value?.status).toBe("archived");
    expect(page.form.groupId).toBe("g2");
    expect(page.editor.isDirty.value).toBe(true);
  });

  test("uploading a sermon's audio", async () => {
    const sermon = {
      id: "s1", revision: 1, title: "Grace", sourceLocale: "en", speaker: "Pastor",
      sermonDate: "2026-05-03", series: null, topics: [], primaryReference: null, summary: null,
      transcript: null, reviewMarkdown: null, outline: [], references: [], status: "draft",
      audio: { status: "missing" }, ...times
    };
    api.on("POST /sermons/s1/audio", () => ({ ...sermon, revision: 2, audio: { status: "ready" } }));
    const page = api.runController(useSermonsPageController);
    page.openSermon(sermon as never);
    page.editForm.title = "Grace and peace";
    page.uploadAudio(new File(["sound"], "grace.mp3", { type: "audio/mpeg" }));
    await api.settle();
    expect(page.selectedSermon.value?.revision).toBe(2);
    expect(page.editForm.title).toBe("Grace and peace");
    expect(page.missing.value).toEqual([]);
  });

});
