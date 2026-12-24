import { useListQueryHarness } from "./support/list_query_harness";
import { renderComponent } from "./support/render_vue";

import { describe, expect, test } from "bun:test";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { readFileSync } from "node:fs";
import { ref } from "vue";

const harness = useListQueryHarness();
const { mount, requestsTo, settle, settleSearch } = harness;

const { personNameOrShort, personOption, typedNameSearch, usePersonName, usePersonNameOptions } = await import(
  "../src/core/query/use_admin_name_options"
);
const { useI18n } = await import("../src/core/i18n/i18n");
const { default: AdminMemberPicker } = await import("../src/core/ui/AdminMemberPicker.vue");

const queryPlugin = {
  install: (app: Parameters<typeof VueQueryPlugin.install>[0]) =>
    VueQueryPlugin.install(app, { queryClient: new QueryClient() })
};
const source = (path: string) =>
  readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

// People are picked by name or email and the page sends the id; accounts
// that cannot read those people are never asked for a typed id.
describe("member picker", () => {
  test("searches members by name once typing pauses", async () => {
    const search = ref("");
    mount(() => usePersonNameOptions("members", true, search));
    await settle();
    expect(requestsTo("/admin/members").at(-1)?.search).toBe("?limit=20");

    const before = requestsTo("/admin/members").length;
    search.value = "gra";
    await settle();
    search.value = "grace ";
    await settle();
    expect(requestsTo("/admin/members").length).toBe(before);
    await settleSearch();
    expect(requestsTo("/admin/members").at(-1)?.searchParams.get("query")).toBe("grace");
  });

  test("the title a focused picker shows is not a search", () => {
    expect(typedNameSearch("Everyone", "Everyone")).toBe("");
    expect(typedNameSearch("Grace Lee · grace@example.com", "Grace Lee · grace@example.com")).toBe("");
    expect(typedNameSearch("gra", "Everyone")).toBe("gra");
  });

  test("asks nothing without access to members", async () => {
    mount(() => usePersonNameOptions("members", false, ref("grace")));
    mount(() => usePersonName("members", false, ref("member-1")));
    await settleSearch();
    expect(requestsTo("/admin/members")).toEqual([]);
  });

  test("newcomers search their own list", async () => {
    mount(() => usePersonNameOptions("newcomers", true, ref("")));
    await settle();
    expect(requestsTo("/admin/newcomers").length).toBe(1);
  });

  test("names a person as name and email", () => {
    expect(
      personOption({ id: "member-1", displayName: "Grace Lee", email: "grace@example.com" })
    ).toEqual({ title: "Grace Lee · grace@example.com", value: "member-1" });
    expect(personOption({ id: "n-1", displayName: "Sam", email: null }).title).toBe("Sam");
  });

  test("without access it explains instead of asking for an id", async () => {
    useI18n().setLocale("en");
    const html = await renderComponent(AdminMemberPicker, {
      props: { modelValue: "", label: "Member", enabled: false, explainWhenHidden: true },
      plugins: [queryPlugin]
    });
    expect(html).toContain("Choosing a member needs access to members");
    expect(html).not.toContain("<input");
    const hidden = await renderComponent(AdminMemberPicker, {
      props: { modelValue: "", label: "Member", enabled: false },
      plugins: [queryPlugin]
    });
    expect(hidden).not.toContain("Member");
  });

  test("assignment and link fields pick people instead of typing ids", () => {
    const fields = [
      "features/discipleship/components/DiscipleshipAssignmentsPanel.vue",
      "features/reading-plans/components/ReadingPlanAssignmentsPanel.vue",
      "features/newcomers/pages/NewcomersPage.vue"
    ];
    for (const path of fields) {
      const text = source(path);
      expect(text, path).toContain("<AdminMemberPicker");
      expect(text, path).not.toMatch(/t\('(User ID|Source ID|Assignee admin user ID|Linked member user ID)'\)/);
    }
    expect(source("features/discipleship/composables/use_discipleship_page_controller.ts")).toContain(
      'authStore.can("users:read")'
    );
  });

  test("picker copy is written in every admin language", async () => {
    const { growthMessages } = await import("../src/core/i18n/growth_messages");
    const english = Object.keys(growthMessages.en).sort();
    for (const locale of ["es", "zh-Hans", "zh-Hant"] as const) {
      expect(Object.keys(growthMessages[locale]).sort()).toEqual(english);
      for (const key of english) {
        expect(growthMessages[locale][key], `${locale} ${key}`).not.toBe(growthMessages.en[key]);
      }
    }
  });

  test("lists name assigned people, or say who they are with a short id", () => {
    useI18n().setLocale("en");
    const t = useI18n().t;
    const names = new Map([["member-1", "Grace Lee"]]);
    expect(personNameOrShort(t, names, "member-1")).toBe("Grace Lee");
    expect(personNameOrShort(t, names, "1516f3de-0000-4000-8000-000000000001")).toBe(
      "Member 1516f3de"
    );
    expect(personNameOrShort(t, names, "n-7", "newcomer")).toBe("Newcomer n7");
    const results = source("features/discipleship/components/DiscipleshipAssignmentResults.vue");
    expect(results).not.toContain("{{ assignment.userId }}");
    expect(results).not.toContain("{{ progress.taskId }}");
    const plans = source("features/reading-plans/components/ReadingPlanAssignmentsPanel.vue");
    expect(plans).not.toContain("{{ assignment.userId }}");
  });
});
