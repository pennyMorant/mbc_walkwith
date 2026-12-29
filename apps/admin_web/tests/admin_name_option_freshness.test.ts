import { usePageHarness } from "./support/page_harness";

import { describe, expect, test } from "bun:test";
import { useQueryClient } from "@tanstack/vue-query";
import { ref } from "vue";

import {
  useGroupNameOptions,
  usePersonNameOptions,
  useSermonNames
} from "../src/core/query/use_admin_name_options";
import { useGroupMinistryPage } from "../src/features/groups/composables/use_group_ministry_page";
import { useSermonLibraryQuery } from "../src/features/sermons/composables/use_sermon_library_query";

const api = usePageHarness();
const times = { createdAt: "2026-05-01T00:00:00.000Z", updatedAt: "2026-05-01T00:00:00.000Z" };
const sermon = (id: string, title: string) => ({
  id, revision: 1, title, sourceLocale: "en", speaker: "Pastor", sermonDate: "2026-05-03",
  series: null, topics: [], primaryReference: null, summary: null, transcript: null,
  reviewMarkdown: null, outline: [], references: [], status: "draft",
  audio: { status: "missing" }, ...times
});

describe("names in pickers", () => {
  test("a group just added is offered at once", async () => {
    const groups: object[] = [];
    api.on("GET /groups", () => ({ items: groups, nextCursor: null }));
    api.on("POST /groups", ({ body }) => {
      const group = {
        ...(body as object), id: "g1", memberCount: 0, myApplicationId: null,
        myApplicationStatus: null, myMembershipStatus: null, ...times
      };
      groups.push(group);
      return group;
    });
    const page = api.runController(() => ({
      ...useGroupMinistryPage(),
      picker: useGroupNameOptions(true)
    }));
    await api.settle();
    expect(page.picker.options.value).toEqual([]);
    page.newGroup();
    page.form.name = "Young families";
    page.saveGroup();
    await api.settle(40);
    expect(page.picker.options.value).toEqual([{ title: "Young families", value: "g1" }]);
  });

  test("a changed sermon asks for its title again", async () => {
    let title = "Grace";
    api.on("GET /sermons", () => ({ items: [sermon("s1", title)], nextCursor: null }));
    const page = api.runController(() => ({
      library: useSermonLibraryQuery(useQueryClient()),
      names: useSermonNames(true, ["s1"])
    }));
    await api.settle();
    expect(page.names.value.get("s1")).toBe("Grace");
    title = "Grace and peace";
    page.library.refreshList();
    await api.settle();
    expect(page.names.value.get("s1")).toBe("Grace and peace");
  });

  test("members, groups, sermons and accounts refresh the names when saved", async () => {
    for (const path of [
      "members/pages/MembersPage.vue",
      "groups/composables/use_group_ministry_page.ts",
      "sermons/composables/use_sermon_library_query.ts",
      "users/pages/UsersPage.vue"
    ]) {
      const source = await Bun.file(new URL(`../src/features/${path}`, import.meta.url)).text();
      expect(source, path).toContain("refreshAdminNameOptions(queryClient)");
    }
  });

  test("a sermon picker searches every sermon by title", async () => {
    api.on("GET /sermons", ({ url }) => ({
      items: url.searchParams.get("query") === "advent" ? [sermon("old", "Advent 2019")] : [],
      nextCursor: null
    }));
    const search = ref("");
    const picker = api.runController(() => usePersonNameOptions("sermons", true, search, 5));
    await api.settle();
    search.value = "advent";
    await api.settle(40);
    expect(picker.options.value).toEqual([{ title: "Advent 2019", value: "old" }]);
  });

  test("a list names sermons older than the latest hundred, one lookup each", async () => {
    api.on("GET /sermons", () => ({ items: [sermon("new", "Grace")], nextCursor: null }));
    api.on("GET /sermons/old", () => sermon("old", "Advent 2019"));
    const names = api.runController(() => useSermonNames(true, ["new", "old", "old"]));
    await api.settle(40);
    expect(Object.fromEntries(names.value)).toEqual({ new: "Grace", old: "Advent 2019" });
    expect(api.sent.filter((request) => request.path.startsWith("/sermons/"))).toHaveLength(1);
  });
});
