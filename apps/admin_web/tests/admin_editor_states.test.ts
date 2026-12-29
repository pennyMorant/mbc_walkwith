import { FailedAnswer, usePageHarness } from "./support/page_harness";

import { describe, expect, test } from "bun:test";
import { h, nextTick } from "vue";

import { useAdminAuthStore } from "../src/core/auth/auth_store";
import type { DrawerDirtyGuard } from "../src/core/ui/use_drawer_dirty_guard";
import { useCoursePageController } from "../src/features/courses/composables/use_course_page_controller";
import { useGroupMinistryPage } from "../src/features/groups/composables/use_group_ministry_page";
import { useSermonsPageController } from "../src/features/sermons/composables/use_sermons_page_controller";
import { useServingPage } from "../src/features/serving/composables/use_serving_page";

const api = usePageHarness();
const times = { createdAt: "2031-03-01T10:00:00.000Z", updatedAt: "2031-03-01T10:00:00.000Z" };
const page = (...items: object[]) => ({ items, nextCursor: null });

type Failing = { save: () => void; close: () => void; open: () => void; error: () => string };
const failing: Record<string, { route: string; start: () => Failing }> = {
  group: {
    route: "PATCH /groups/x",
    start: () => {
      const groups = api.runController(useGroupMinistryPage);
      const open = () => groups.editGroup({ id: "x", name: "G", description: "", meetingTime: "", location: "", leaderName: "", visibility: "members", status: "active", capacity: null } as never);
      return { open, close: () => (groups.drawer.value = false), save: groups.saveGroup, error: () => groups.editorCommandErrorMessage.value };
    }
  },
  course: {
    route: "PATCH /courses/x",
    start: () => {
      const courses = api.runController(useCoursePageController);
      courses.selectCourse({ id: "x", title: "C", description: "", teacherName: "", location: "", scheduleText: "", visibility: "members", status: "draft", capacity: null } as never);
      return { open: courses.editCourse, close: () => (courses.drawer.value = false), save: courses.saveCourse, error: () => courses.courseMutationErrorMessage.value };
    }
  },
  sermon: {
    route: "PATCH /sermons/x",
    start: () => {
      const sermons = api.runController(useSermonsPageController);
      const open = () => sermons.openSermon({ id: "x", revision: 1, title: "S", sourceLocale: "en", speaker: "P", sermonDate: "2031-03-02", topics: [], outline: [], references: [], status: "draft", audio: { status: "missing" } } as never);
      return { open, close: () => (sermons.detailDrawer.value = false), save: sermons.saveCurrentSermon, error: () => sermons.sermonMutationErrorMessage.value };
    }
  }
};

test.each(Object.keys(failing))("a %s opened again does not show its earlier save's error", async (name) => {
  const { route, start } = failing[name]!;
  api.on(route, () => {
    throw new FailedAnswer(503, "unavailable");
  });
  const editor = start();
  editor.open();
  editor.save();
  await api.settle(40);
  expect(editor.error()).not.toBe("");
  editor.close();
  editor.open();
  await nextTick();
  expect(editor.error()).toBe("");
});

describe("an admin who saved their own account", () => {
  const user = { id: "u1", email: "u@example.com", name: "Lee", role: "admin", status: "active" };

  async function saveOwnAccount(readSession: () => never) {
    api.on("PATCH /users/u1", ({ body }) => ({ ...user, ...(body as object) }));
    api.on("GET /auth/me", readSession);
    const { default: UsersPage } = await import("../src/features/users/pages/UsersPage.vue");
    let store: ReturnType<typeof useAdminAuthStore> | undefined;
    const { child, router } = await api.renderPage({
      setup() {
        store = useAdminAuthStore();
        store.user = user as never;
        store.accessToken = "synthetic";
        return () => h(UsersPage);
      }
    });
    child("AdminUserResults").emit("open", user);
    child("AdminUserEditorDrawer").props.form.name = "Lee Chen";
    child("AdminUserEditorDrawer").emit("save");
    await api.settle(40);
    expect(api.sent.some(({ path }) => path === "/auth/me")).toBe(true);
    return { path: router.currentRoute.value.path, name: store!.user?.name };
  }

  test("stays signed in when the session cannot be read", async () => {
    const network = await saveOwnAccount(() => {
      throw new TypeError("offline");
    });
    expect(network).toEqual({ path: "/page", name: "Lee Chen" });
    const outage = await saveOwnAccount(() => {
      throw new FailedAnswer(503, "unavailable");
    });
    expect(outage).toEqual({ path: "/page", name: "Lee Chen" });
  });

  test("is signed out when the session is refused", async () => {
    const refused = await saveOwnAccount(() => {
      throw new FailedAnswer(403, "forbidden");
    });
    expect(refused).toEqual({ path: "/login", name: undefined });
  });
});

describe("the serving forms", () => {
  test("ask before typed text is lost, not for what the page chose", async () => {
    api.on("POST /serving/teams", ({ body }) => ({ id: "team", ...(body as object), ...times }));
    const serving = api.runController(useServingPage);
    serving.teamForm.name = "Welcome";
    expect(serving.editor.isDirty.value).toBe(true);
    serving.createTeam();
    await api.settle(40);
    expect(serving.roleForm.teamId).toBe("team");
    expect(serving.editor.isDirty.value).toBe(false);
    serving.checkInForm.note = "Late";
    expect(serving.editor.isDirty.value).toBe(true);
  });

  test("a saved assignment is no unsaved change, though the member stays chosen", async () => {
    api.on("GET /serving/roles", () => page({ id: "r", teamId: "t", name: "Door", description: "", status: "active", ...times }));
    api.on("POST /serving/assignments", ({ body }) => ({
      id: "s", teamName: "T", roleName: "Door", memberDisplayName: "Ana", memberEmail: "a@example.com",
      endsAt: null, location: "", note: "", responseNote: "", ...(body as object), ...times
    }));
    const serving = api.runController(useServingPage);
    await api.settle();
    serving.assignmentForm.teamId = "t";
    await nextTick();
    Object.assign(serving.assignmentForm, { roleId: "r", userId: "m", title: "Sunday", startsAt: "2031-03-02T09:00" });
    expect(serving.editor.isDirty.value).toBe(true);
    serving.createAssignment();
    await api.settle(40);
    expect(serving.assignmentForm).toMatchObject({ userId: "m", title: "" });
    expect(serving.editor.isDirty.value).toBe(false);
  });

  test("a typed arrival note stays when a reload brings another status", async () => {
    let status = "pending";
    const record = (id: string, recordStatus: string) => ({
      id, assignmentId: id, userId: "m", status: recordStatus, checkedInAt: null, note: "", ...times
    });
    api.on("GET /serving/check-ins", () => page(record("s1", status), record("s2", "pending")));
    const serving = api.runController(useServingPage);
    await api.settle();
    serving.checkInForm.assignmentId = "s1";
    await nextTick();
    serving.checkInForm.note = "Called ahead";
    status = "missed";
    await serving.refreshAll();
    await api.settle();
    expect(serving.checkInForm).toMatchObject({ status: "missed", note: "Called ahead" });
    serving.checkInForm.assignmentId = "s2";
    await nextTick();
    expect(serving.checkInForm.note).toBe("");
  });

  test("a dialog closes on save, and asks before it drops what was typed", async () => {
    api.on("POST /serving/teams", ({ body }) => ({ id: "team", ...(body as object), ...times }));
    const serving = api.runController(useServingPage);
    serving.openDialog("team");
    serving.closeDialog();
    expect(serving.dialog.value).toBeNull();

    serving.openDialog("team");
    serving.teamForm.name = "Welcome";
    serving.closeDialog();
    expect(serving.dialog.value).toBe("team");
    serving.editor.confirmOpen.value = false;
    expect(serving.teamForm.name).toBe("Welcome");
    serving.closeDialog();
    serving.editor.confirmDiscard();
    expect(serving.dialog.value).toBeNull();
    expect(serving.teamForm.name).toBe("");

    serving.openDialog("team");
    serving.teamForm.name = "Welcome";
    serving.createTeam();
    await api.settle(40);
    expect(serving.dialog.value).toBeNull();
  });

  test("a refused save stays in its dialog and goes when it closes", async () => {
    api.on("POST /serving/teams", () => {
      throw new FailedAnswer(500, "synthetic");
    });
    const serving = api.runController(useServingPage);
    serving.openDialog("team");
    serving.teamForm.name = "Welcome";
    serving.createTeam();
    await api.settle(40);
    expect(serving.dialog.value).toBe("team");
    expect(serving.teamCreateErrorMessage.value).not.toBe("");
    expect(serving.setupCommandErrorMessage.value).toBe("");
    serving.closeDialog();
    serving.editor.confirmDiscard();
    expect(serving.teamCreateErrorMessage.value).toBe("");
  });

  test("a saved arrival leaves nothing unsaved behind its closed dialog", async () => {
    const record = { id: "c", assignmentId: "s1", userId: "m", checkedInAt: null, note: "", ...times };
    api.on("GET /serving/check-ins", () => page({ ...record, status: "pending" }));
    api.on("POST /serving/assignments/s1/check-in", ({ body }) => ({ ...record, ...(body as object) }));
    const serving = api.runController(useServingPage);
    await api.settle();
    serving.openDialog("checkIn");
    serving.checkInForm.assignmentId = "s1";
    await nextTick();
    Object.assign(serving.checkInForm, { status: "missed", note: "Ill" });
    serving.saveCheckIn();
    await api.settle(40);
    expect(serving.dialog.value).toBeNull();
    expect(serving.editor.isDirty.value).toBe(false);
  });

  test("the page asks when it is left", async () => {
    const { default: ServingPage } = await import("../src/features/serving/pages/ServingPage.vue");
    const { child, router } = await api.renderPage(ServingPage);
    const guard = child("AdminUnsavedChangesDialog").props.guard as DrawerDirtyGuard;
    child("ServingTeamDialog").props.modelValue.name = "Welcome";
    void router.push("/other");
    await api.settle();
    expect(router.currentRoute.value.path).toBe("/page");
    expect(guard.confirmOpen.value).toBe(true);
  });
});

test("the source language cannot change while the record is being saved", async () => {
  const card = await Bun.file(new URL("../src/features/content-localization/components/ContentLocalizationCard.vue", import.meta.url)).text();
  const select = card.slice(card.indexOf('v-model="selectedSourceLocale"'));
  expect(select.slice(0, select.indexOf("/>"))).toContain(':disabled="!canEdit"');
});
