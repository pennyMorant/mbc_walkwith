import { FailedAnswer, usePageHarness } from "./support/page_harness";

import { useQueryClient } from "@tanstack/vue-query";
import { beforeEach, describe, expect, test } from "bun:test";
import type { Component } from "vue";

import { useAdminToast } from "../src/core/ui/use_admin_toast";
import type { DrawerDirtyGuard } from "../src/core/ui/use_drawer_dirty_guard";
import { useBibleKnowledgePage } from "../src/features/bible-knowledge/composables/use_bible_knowledge_page";
import { useCoursePageController } from "../src/features/courses/composables/use_course_page_controller";
import { useGivingCommands } from "../src/features/giving/composables/use_giving_commands";
import { useGroupMinistryPage } from "../src/features/groups/composables/use_group_ministry_page";
import { useLifePostsPageController } from "../src/features/life-posts/composables/use_life_posts_page_controller";
import { useNewcomerPage } from "../src/features/newcomers/composables/use_newcomer_page";
import { useSermonsPageController } from "../src/features/sermons/composables/use_sermons_page_controller";

const api = usePageHarness();
const toast = useAdminToast();
const times = {
  createdAt: "2031-03-01T10:00:00.000Z",
  updatedAt: "2031-03-01T10:00:00.000Z"
};

type Editor = {
  open: () => unknown;
  close: () => void;
  save: () => void;
  form: () => Record<string, any>;
  guard: () => DrawerDirtyGuard;
  /** The error beside the form; a rendered page keeps its first props. */
  error?: () => string;
};
type EditorCase = {
  /** The request a save sends. */
  route: string;
  record: Record<string, unknown>;
  /** The form field the save changes, and one the admin edits after it. */
  field: string;
  later: string;
  start: (record: never) => Editor | Promise<Editor>;
};

async function renderEditor(
  path: string,
  results: string,
  record: unknown,
  drawerName: string
): Promise<Editor> {
  const page = (await import(`../src/features/${path}`)) as { default: Component };
  const { child } = await api.renderPage(page.default);
  const guard = () =>
    child("AdminUnsavedChangesDialog").props.guard as DrawerDirtyGuard;
  return {
    open: () => child(results).emit("open", record),
    close: () => (guard().drawer.value = false),
    save: () => child(drawerName).emit("save"),
    form: () => child(drawerName).props.form,
    guard
  };
}

const editors: Record<string, EditorCase> = {
  "a course": {
    route: "PATCH /courses/c1",
    record: {
      id: "c1", title: "Old", description: "", teacherName: "", location: "",
      scheduleText: "", visibility: "members", status: "draft", capacity: null,
      enrolledCount: 0, lessonCount: 0, myEnrollmentStatus: null,
      myCompletedLessonCount: 0, lessons: [], ...times
    },
    field: "title",
    later: "location",
    start: (record) => {
      const page = api.runController(useCoursePageController);
      page.selectCourse(record);
      return {
        open: page.editCourse,
        close: () => (page.drawer.value = false),
        save: page.saveCourse,
        form: () => page.form,
        guard: () => page.editor,
        error: () => page.courseMutationErrorMessage.value
      };
    }
  },
  "a group": {
    route: "PATCH /groups/g1",
    record: {
      id: "g1", name: "Old", description: "", meetingTime: "", location: "",
      leaderName: "", visibility: "members", status: "active", capacity: null,
      memberCount: 0, myApplicationId: null, myApplicationStatus: null,
      myMembershipStatus: null, ...times
    },
    field: "name",
    later: "location",
    start: (record) => {
      const page = api.runController(useGroupMinistryPage);
      return {
        open: () => page.editGroup(record),
        close: () => (page.drawer.value = false),
        save: page.saveGroup,
        form: () => page.form,
        guard: () => page.editor,
        error: () => page.editorCommandErrorMessage.value
      };
    }
  },
  "a Bible knowledge entry": {
    route: "PATCH /bible-knowledge/k1",
    record: {
      id: "k1", type: "person", name: "Old", category: "Apostle", summary: "",
      description: "", sections: [], aliases: [], verseAliases: {}, status: "draft",
      locale: "en", translationId: "web",
      ...times
    },
    field: "name",
    later: "summary",
    start: (record) => {
      const page = api.runController(useBibleKnowledgePage);
      return {
        open: () => page.openEntity(record),
        close: () => (page.drawer.value = false),
        save: page.saveEntity,
        form: () => page.form,
        guard: () => page.editor,
        error: () => page.commandErrorMessage.value
      };
    }
  },
  "a life post": {
    route: "PATCH /life-posts/p1",
    record: {
      id: "p1", revision: 1, sourceLocale: "en", type: "sunday", title: "Old",
      body: "Body", meta: "Sunday", location: "", iconName: "church", startsAt: null, endsAt: null,
      visibility: "public", imageMediaId: null, imageUrl: null, sort: 0,
      ctaLabel: null, ctaUrl: null, registrationEnabled: false,
      registrationCapacity: null, registrationDeadline: null,
      registrationAllowCancellation: true, registrationMaxPartySize: 1,
      status: "draft", publishedAt: null, ...times
    },
    field: "title",
    later: "meta",
    start: (record) => {
      const page = api.runController(useLifePostsPageController);
      return {
        open: () => page.openPost(record),
        close: () => (page.drawer.value = false),
        save: page.saveLifePost,
        form: () => page.form,
        guard: () => page.editor,
        error: () => page.lifePostMutationErrorMessage.value
      };
    }
  },
  "a sermon": {
    route: "PATCH /sermons/s1",
    record: {
      id: "s1", revision: 1, title: "Old", sourceLocale: "en", speaker: "Pastor",
      sermonDate: "2026-05-03", series: null, topics: [], primaryReference: null,
      summary: null, transcript: null, reviewMarkdown: null, outline: [],
      references: [], status: "draft", audio: { status: "missing" }, ...times
    },
    field: "title",
    later: "speaker",
    start: (record) => {
      const page = api.runController(useSermonsPageController);
      return {
        open: () => page.openSermon(record),
        close: () => (page.detailDrawer.value = false),
        save: page.saveCurrentSermon,
        form: () => page.editForm,
        guard: () => page.editor,
        error: () => page.sermonMutationErrorMessage.value
      };
    }
  },
  "a newcomer": {
    route: "PATCH /newcomers/n1",
    record: {
      id: "n1", displayName: "Synthetic", status: "new", assigneeName: "Old",
      preferredLanguage: "", interest: "", ...times
    },
    field: "assigneeName",
    later: "status",
    start: (record) => {
      const page = api.runController(useNewcomerPage);
      return {
        open: () => page.openNewcomer(record),
        close: () => (page.drawer.value = false),
        save: page.saveNewcomer,
        form: () => page.form,
        guard: () => page.editor,
        error: () => page.mutationErrorMessage.value
      };
    }
  },
  "a giving fund": {
    route: "PATCH /giving/funds/f1",
    record: {
      id: "f1", code: "missions", name: "Old", description: "", isActive: true,
      sort: 0, ...times
    },
    field: "name",
    later: "description",
    start: (record) => {
      const page = api.runController(() =>
        useGivingCommands({
          appliedTransactionFilters: {} as never,
          reloadStatements: async () => undefined,
          currentYear: 2031,
          queryClient: useQueryClient(),
          statementFilters: {} as never
        })
      );
      return {
        open: () => page.openFund(record),
        close: () => (page.fundEditor.drawer.value = false),
        save: page.saveFund,
        form: () => page.fundForm,
        guard: () => page.fundEditor,
        error: () => page.fundSaveError.value
      };
    }
  },
  "a care request": {
    route: "PATCH /care-requests/r1",
    record: {
      id: "r1", userId: "m", memberDisplayName: "Synthetic", memberEmail: "m@example.com",
      title: "Visit", body: "Please", status: "submitted", internalNote: "Old",
      assigneeName: "", ...times
    },
    field: "internalNote",
    later: "status",
    start: (record) =>
      renderEditor("care/pages/CarePage.vue", "CareRequestResults", record,
        "CareRequestDrawer")
  },
  "a member": {
    route: "PATCH /members/m1",
    record: {
      id: "m1", email: "m@example.com", displayName: "Old", roles: ["member"],
      ...times,
      notificationSettings: {
        weeklyBulletin: true, sermonPublished: true, lifePostPublished: true,
        prayerUpdates: true
      }
    },
    field: "displayName",
    later: "phone",
    start: (record) => {
      api.on("GET /members/m1", () => record);
      return renderEditor("members/pages/MembersPage.vue", "MemberResults", record,
        "MemberEditorDrawer");
    }
  }
};

beforeEach(() => toast.dismiss());

describe.each(Object.keys(editors))("%s", (name) => {
  const { route, record, field, later, start } = editors[name]!;

  /** The editor with a changed field whose save waits for its answer. */
  async function saving(fails = false) {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    api.on(route, async ({ body }) => {
      await held;
      if (fails) throw new FailedAnswer(503, "unavailable");
      return { ...record, ...(body as object), revision: 2 };
    });
    const editor = await start(record as never);
    editor.open();
    await api.settle();
    editor.form()[field] = "Saved";
    editor.save();
    await api.settle();
    expect(api.sent.some(({ method, path }) => `${method} ${path}` === route)).toBe(true);
    return {
      editor,
      answer: async () => {
        answer();
        await api.settle(50);
      }
    };
  }
  function close(editor: Editor) {
    editor.close();
    if (editor.guard().confirmOpen.value) editor.guard().confirmDiscard();
    expect(editor.guard().drawer.value).toBe(false);
  }

  test("closed and opened again while its save runs, shows what was saved", async () => {
    const { editor, answer } = await saving();
    close(editor);
    editor.open();
    await api.settle();
    expect(editor.form()[field]).toBe("Old");
    await answer();
    expect(editor.form()[field]).toBe("Saved");
    expect(editor.guard().isDirty.value).toBe(false);
  });

  test("keeps an edit made after its save was sent", async () => {
    const { editor, answer } = await saving();
    editor.form()[later] = "later";
    await answer();
    expect(editor.form()).toMatchObject({ [field]: "Saved", [later]: "later" });
    expect(editor.guard().isDirty.value).toBe(true);
  });

  test("stays closed, and tells in a toast that its save failed", async () => {
    const { editor, answer } = await saving(true);
    close(editor);
    await answer();
    expect(editor.guard().drawer.value).toBe(false);
    expect(toast.state.value).toMatchObject({ open: true, tone: "error" });
    expect(toast.state.value.message).toContain("Your last change was not saved.");
  });

  test("shows a failed save beside its open form only", async () => {
    const { editor, answer } = await saving(true);
    await answer();
    expect(editor.error?.()).not.toBe("");
    expect(editor.form()[field]).toBe("Saved");
    expect(toast.state.value.open).toBe(false);
  });
});
