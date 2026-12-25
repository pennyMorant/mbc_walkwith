import { useListQueryHarness } from "./support/list_query_harness";
import { renderComponent } from "./support/render_vue";

import type { AdminPermission, CareRequestAdmin } from "@mbc/api-contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { beforeEach, describe, expect, test } from "bun:test";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { h, reactive, ref, type App, type Component } from "vue";
import { routeLocationKey, routerKey } from "vue-router";
import { VApp } from "vuetify/components";

import { ApiRequestError, formatApiErrorMessage } from "../src/core/api/api_errors";
import { renewRefusedSubmission } from "../src/core/api/submission_id";
import { useAdminAuthStore } from "../src/core/auth/auth_store";
import { apiErrorMessages } from "../src/core/i18n/api_error_messages";

const { mount, settle } = useListQueryHarness();

type Body = Record<string, unknown> & { clientRequestId: string };

// A backend that keys creates by clientRequestId as the real one does. The
// first create is stored but its answer is lost, the case that leaves a form
// holding a used id; the same id with other details is refused.
let creates: Body[];
let reads: URL[];
let readsAtCreate: number[];
let pinia: Pinia;

const conflictBody = {
  code: "idempotency_conflict",
  category: "state_conflict",
  sourceLayer: "domain",
  message: "Already submitted. Refresh to see it before adding another.",
  recoverable: true,
  retryable: false,
  evidence: {},
  nextAction: "refresh"
};

beforeEach(() => {
  creates = [];
  reads = [];
  readsAtCreate = [];
  const stored = new Map<string, string>();
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if ((init?.method ?? "GET") === "GET") {
      reads.push(url);
      return Response.json({ data: { items: [], nextCursor: null } });
    }
    const sent = `${url.pathname} ${String(init?.body)}`;
    const body = JSON.parse(String(init?.body)) as Body;
    creates.push(body);
    readsAtCreate.push(reads.length);
    const earlier = stored.get(body.clientRequestId);
    if (earlier !== undefined && earlier !== sent) {
      return Response.json({ error: conflictBody, requestId: "r" }, { status: 409 });
    }
    stored.set(body.clientRequestId, sent);
    throw new TypeError("Failed to fetch");
  }) as typeof fetch;

  pinia = createPinia();
  setActivePinia(pinia);
  useAdminAuthStore().$patch({
    permissions: [
      "giving:export",
      "sermons:create",
      "life_posts:update",
      "reading_plans:manage",
      "sermon_guides:manage",
      "care:manage",
      "users:manage"
    ] satisfies AdminPermission[]
  });
});

/**
 * Submits, edits after the lost answer, submits again (refused), then once
 * more without touching the form.
 */
async function submitEditSubmitTwice(submit: () => void, edit: () => void) {
  submit();
  await settle(30);
  edit();
  submit();
  await settle(30);
  submit();
  await settle(30);
}

function expectNewSubmissionAfterRefusal() {
  expect(creates).toHaveLength(3);
  const [lost, refused, again] = creates as [Body, Body, Body];
  // No answer keeps the id: the request may have been saved.
  expect(refused.clientRequestId).toBe(lost.clientRequestId);
  // The refusal renews only the id; everything typed is sent again.
  expect(again.clientRequestId).not.toBe(refused.clientRequestId);
  expect({ ...again, clientRequestId: "" }).toEqual({ ...refused, clientRequestId: "" });
}

/** Renders a page and gives the props and listeners its children received. */
async function openPage(page: Component) {
  const children = new Map<string, Record<string, any>>();
  const buttons: Array<Record<string, any>> = [];
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const reloaded: unknown[] = [];
  queryClient.invalidateQueries = (async (filters?: { queryKey?: readonly unknown[] }) => {
    reloaded.push(filters?.queryKey?.[0]);
  }) as typeof queryClient.invalidateQueries;
  // The drawer needs the app layout around the page.
  const inApp = { render: () => h(VApp, null, { default: () => h(page) }) };
  await renderComponent(inApp, {
    plugins: [
      pinia,
      {
        install(app: App) {
          VueQueryPlugin.install(app, { queryClient });
          app.provide(routeLocationKey, { query: {} } as never);
          app.provide(routerKey, {} as never);
          app.mixin({
            created(this: any) {
              const instance = this.$;
              const name = String(instance.type.__name ?? instance.type.name);
              if (name === "VBtn") buttons.push(instance.vnode.props ?? {});
              else children.set(name, instance.vnode.props ?? {});
            }
          });
        }
      }
    ]
  });
  return { buttons, children, reloaded };
}

const lostYear = 2024;

describe("a create form after its id was refused", () => {
  test("annual statement: submits again and lists the earlier year", async () => {
    const { useGivingCommands } = await import(
      "../src/features/giving/composables/use_giving_commands"
    );
    const statementFilters = reactive({ year: 2026, status: "" as const, query: "" });
    const reloadedYears: number[] = [];
    const commands = mount((queryClient) =>
      useGivingCommands({
        appliedTransactionFilters: ref({}) as never,
        reloadStatements: async () => reloadedYears.push(statementFilters.year),
        currentYear: 2026,
        queryClient,
        statementFilters
      })
    );
    commands.statementForm.year = lostYear;
    commands.statementForm.donorName = "Grace Lee";
    await submitEditSubmitTwice(commands.generateStatement, () => {
      commands.statementForm.year = 2025;
      commands.statementForm.donorName = "Daniel Chan";
    });
    expectNewSubmissionAfterRefusal();
    expect(reloadedYears).toEqual([lostYear]);
    expect(commands.statementForm.year).toBe(2025);
  });

  test("manual sermon draft", async () => {
    const { useSermonsPageController } = await import(
      "../src/features/sermons/composables/use_sermons_page_controller"
    );
    const page = mount(() => useSermonsPageController());
    page.openCreateSermon();
    page.manualSermonForm.title = "Grace";
    page.manualSermonForm.speaker = "Pastor Lee";
    page.manualSermonForm.sermonDate = "2026-12-20";
    await submitEditSubmitTwice(page.createManualSermon, () => {
      page.manualSermonForm.title = "Hope";
    });
    expectNewSubmissionAfterRefusal();
    const libraryReads = reads.filter((url) => url.pathname.endsWith("/admin/sermons"));
    expect(libraryReads.length).toBeGreaterThan(1);
    expect(readsAtCreate[2]).toBeGreaterThan(readsAtCreate[1]!);
  });

  test("Life post keeps what was typed and reloads the list", async () => {
    const { useLifePostsPageController } = await import(
      "../src/features/life-posts/composables/use_life_posts_page_controller"
    );
    const page = mount(() => useLifePostsPageController());
    page.newPost();
    page.form.title = "Picnic";
    await submitEditSubmitTwice(page.saveLifePost, () => {
      page.form.title = "Church picnic";
    });
    expectNewSubmissionAfterRefusal();
    expect(page.form.title).toBe("Church picnic");
    expect(readsAtCreate[2]).toBeGreaterThan(readsAtCreate[1]!);
  });

  test("reading plan keeps what was typed and reloads the list", async () => {
    const { useReadingPlansPage } = await import(
      "../src/features/reading-plans/composables/use_reading_plans_page"
    );
    const page = mount(() => useReadingPlansPage());
    page.newPlan();
    page.planForm.title = "Gospel of John";
    await submitEditSubmitTwice(page.savePlan, () => {
      page.planForm.durationDays = 21;
    });
    expectNewSubmissionAfterRefusal();
    expect(page.planForm.durationDays).toBe(21);
    expect(readsAtCreate[2]).toBeGreaterThan(readsAtCreate[1]!);
  });

  test("discussion guide keeps what was typed and reloads the list", async () => {
    const { useSermonDiscussionGuidesPage } = await import(
      "../src/features/sermon-discussion-guides/composables/use_sermon_discussion_guides_page"
    );
    const page = mount(() => useSermonDiscussionGuidesPage());
    page.newGuide();
    Object.assign(page.guideForm, { title: "Hope", sermonId: "sermon-1" });
    await submitEditSubmitTwice(page.saveGuide, () => {
      page.guideForm.title = "Living hope";
    });
    expectNewSubmissionAfterRefusal();
    expect(page.guideForm.title).toBe("Living hope");
    expect(readsAtCreate[2]).toBeGreaterThan(readsAtCreate[1]!);
  });

  test("offline event registration", async () => {
    const { useLifeEventRegistrationCommands } = await import(
      "../src/features/life-posts/composables/use_life_event_registration_commands"
    );
    const { createLifeEventRegistrationWorkspace } = await import(
      "../src/features/life-posts/life_event_registration_workspace"
    );
    const workspace = createLifeEventRegistrationWorkspace();
    const dialog = workspace.registrationCreateDialog;
    Object.assign(dialog, { show: true, attendeeName: "Grace Lee" });
    const reloaded: string[] = [];
    const commands = mount(() =>
      useLifeEventRegistrationCommands({
        ...workspace,
        selectedPost: ref({ id: "post-1" }) as never,
        canManage: ref(true),
        t: (key) => key,
        showToast: () => {},
        nullableTrimmed: (value) => value.trim() || null,
        workspaceSessionId: ref(1),
        refreshRegistrationData: async (postId) => void reloaded.push(postId),
        checkCreate: () => true,
        checkEdit: () => true
      })
    );
    await submitEditSubmitTwice(commands.createRegistration, () => {
      dialog.attendeeName = "Daniel Chan";
    });
    expectNewSubmissionAfterRefusal();
    expect(reloaded).toEqual(["post-1"]);
    expect(dialog).toMatchObject({ show: true, attendeeName: "Daniel Chan" });
  });

  test("care follow-up keeps its note", async () => {
    const { default: CarePage } = await import("../src/features/care/pages/CarePage.vue");
    const { children, reloaded } = await openPage(CarePage);
    children.get("CareRequestResults")!.onOpen({
      id: "care-1",
      status: "submitted",
      privacyLevel: "pastoral_only",
      assigneeAdminUserId: null,
      nextFollowUpAt: null,
      internalNote: ""
    } as Partial<CareRequestAdmin>);
    const drawer = children.get("CareRequestDrawer")!;
    const form = drawer["follow-up-form"] ?? drawer.followUpForm;
    form.note = "Called on Sunday";
    await submitEditSubmitTwice(
      () => drawer.onAddFollowUp(),
      () => {
        form.note = "Visited on Monday";
      }
    );
    expectNewSubmissionAfterRefusal();
    expect(reloaded).toEqual(["care-requests", "care-follow-ups"]);
    expect(form.note).toBe("Visited on Monday");
  });

  test("new member drawer that stays open", async () => {
    const { default: MembersPage } = await import(
      "../src/features/members/pages/MembersPage.vue"
    );
    const { buttons, children, reloaded } = await openPage(MembersPage);
    buttons.find((props) => (props["prepend-icon"] ?? props.prependIcon) === "mdi-plus")!.onClick();
    const drawer = children.get("MemberEditorDrawer")!;
    Object.assign(drawer.form, { email: "grace@example.com", displayName: "Grace" });
    await submitEditSubmitTwice(
      () => drawer.onSave(),
      () => {
        drawer.form.displayName = "Grace Lee";
      }
    );
    expectNewSubmissionAfterRefusal();
    expect(reloaded).toEqual(["members"]);
  });
});

describe("renewRefusedSubmission", () => {
  const refusal = new ApiRequestError(conflictBody.message, 409, "r", conflictBody);

  test("keeps the id for every other failure", () => {
    const form = { clientRequestId: "sent" };
    for (const error of [
      ApiRequestError.network(new TypeError("Failed to fetch")),
      ApiRequestError.unexpectedResponse(502),
      new ApiRequestError("Email in use.", 409, "r", {
        code: "member_email_conflict",
        nextAction: "refresh"
      }),
      new Error("schema")
    ]) {
      expect(renewRefusedSubmission(form, "sent", error)).toBe(false);
      expect(form.clientRequestId).toBe("sent");
    }
  });

  test("leaves a form that was reset while the request ran", () => {
    const form = { clientRequestId: "next" };
    expect(renewRefusedSubmission(form, "sent", refusal)).toBe(true);
    expect(form.clientRequestId).toBe("next");
  });

  test("the message says so in every language, not in the backend's words", () => {
    const shown = (["en", "es", "zh-Hans", "zh-Hant"] as const).map((locale) => {
      const text = formatApiErrorMessage(
        refusal,
        (key) => (apiErrorMessages[locale] as Record<string, string>)[key] ?? key
      );
      expect(text).toBe(apiErrorMessages[locale]["apiError.alreadySubmitted"]);
      return text;
    });
    expect(new Set(shown).size).toBe(4);
  });
});
