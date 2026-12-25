import type { MemberListItem } from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import { renderComponent } from "./support/render_vue";

const { default: MemberResults } = await import(
  "../src/features/members/components/MemberResults.vue"
);
const { useI18n } = await import("../src/core/i18n/i18n");
const { memberGroupItems, memberGroupLabel } = await import(
  "../src/features/members/member_presenters"
);

const members: MemberListItem[] = [
  {
    id: "member-ada",
    email: "ada@example.com",
    displayName: "Ada Example",
    status: "pending",
    roles: ["member", "leader"],
    appLocale: "zh-Hans",
    fellowshipGroupId: "friday-fellowship",
    createdAt: "2026-05-01T18:00:00.000Z",
    updatedAt: "2026-05-01T18:00:00.000Z"
  }
];

function render(groupNames: ReadonlyMap<string, string> | null, showGroup = true) {
  return renderComponent(MemberResults, {
    props: {
      members,
      pages: { more: false, loading: false, load() {} },
      pending: false,
      errorMessage: "",
      refreshErrorMessage: "",
      groupNames,
      showGroup
    }
  });
}

describe("member list words", () => {
  test("names the group, the language and the roles instead of their codes", async () => {
    useI18n().setLocale("en");
    const html = await render(new Map([["friday-fellowship", "Friday Fellowship"]]));
    expect(html).toContain("Friday Fellowship");
    expect(html).not.toContain("friday-fellowship");
    expect(html).toContain("Simplified Chinese");
    expect(html).not.toContain(">zh-Hans<");
    expect(html).toContain("Member, Leader");
    expect(html).toContain("Awaiting approval");
  });

  test("reads in the admin's language", async () => {
    useI18n().setLocale("zh-Hans");
    const html = await render(new Map([["friday-fellowship", "周五团契"]]));
    expect(html).toContain("周五团契");
    expect(html).toContain("简体中文");
    expect(html).toContain("会友, 带领人");
    expect(html).toContain("待审核");
    expect(html).not.toContain("待到岗");
    useI18n().setLocale("en");
  });

  test("never shows a group id while names load or when the group is gone", async () => {
    useI18n().setLocale("en");
    const t = useI18n().t;
    expect(memberGroupLabel(t, "friday-fellowship", null)).toBe("");
    expect(memberGroupLabel(t, "friday-fellowship", new Map())).toBe("Group not found");
    expect(memberGroupLabel(t, null, new Map())).toBe("No group");
    expect(memberGroupItems(t, [], "friday-fellowship")).toEqual([
      { title: "No group", value: "" },
      { title: "Group not found", value: "friday-fellowship" }
    ]);
    const hidden = await render(null, false);
    expect(hidden).not.toContain("friday-fellowship");
    expect(hidden).not.toContain(">Group<");
  });
});
