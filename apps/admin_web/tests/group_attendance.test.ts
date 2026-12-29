import { usePageHarness, FailedAnswer } from "./support/page_harness";

import { describe, expect, test } from "bun:test";

import { useGroupMinistryPage } from "../src/features/groups/composables/use_group_ministry_page";

const api = usePageHarness();
const group = (id: string) =>
  ({ id, name: id, description: "", meetingTime: "", location: "", leaderName: "", visibility: "members", status: "active", capacity: null, memberCount: 3 }) as never;

/** A group of three whose saved meetings are remembered. */
async function openGroup() {
  const meetings = new Map<string, string[]>();
  const attendance = (date: string) => ({
    date,
    saved: meetings.has(date),
    members: ["ann", "ben", "cai"].map((userId) => ({
      userId,
      displayName: userId,
      present: meetings.get(date)?.includes(userId) ?? false
    }))
  });
  for (const date of ["2031-03-02", "2031-03-09"]) {
    api.on(`GET /groups/g1/attendance/${date}`, () => attendance(date));
    api.on(`PUT /groups/g1/attendance/${date}`, ({ body }) => {
      meetings.set(date, (body as { presentUserIds: string[] }).presentUserIds);
      return attendance(date);
    });
  }
  api.on("GET /groups/g1/attendance", () => ({
    items: [...meetings].map(([date, present]) => ({ date, presentCount: present.length, memberCount: 3 })),
    nextCursor: null
  }));
  const page = api.runController(useGroupMinistryPage);
  page.selectGroup(group("g1"));
  page.attendance.openDate("2031-03-02");
  await api.settle(40);
  return page;
}

describe("a group's attendance", () => {
  test("is ticked for everyone and saved once", async () => {
    const page = await openGroup();
    const { attendance } = page;
    expect(attendance.members.value).toHaveLength(3);
    attendance.toggleAll();
    attendance.toggle("ben");
    expect(page.activityEditor.isDirty.value).toBe(true);
    attendance.save();
    await api.settle(40);
    expect(api.sent.filter(({ method }) => method !== "GET").map(({ method, path, body }) => [method, path, body])).toEqual([
      ["PUT", "/groups/g1/attendance/2031-03-02", { presentUserIds: ["ann", "cai"] }]
    ]);
    expect(page.activityEditor.isDirty.value).toBe(false);
    expect(attendance.meetings.value).toMatchObject([{ date: "2031-03-02", presentCount: 2 }]);
  });

  test("asks before another day replaces ticks not saved, and opens a saved one as it was", async () => {
    const { attendance, activityEditor } = await openGroup();
    attendance.toggle("ann");
    attendance.save();
    await api.settle(40);
    attendance.openDate("2031-03-09");
    await api.settle(40);
    expect(attendance.present.value).toEqual([]);
    attendance.toggle("ben");
    attendance.openDate("2031-03-02");
    expect(activityEditor.confirmOpen.value).toBe(true);
    expect(attendance.date.value).toBe("2031-03-09");
    activityEditor.confirmDiscard();
    await api.settle(40);
    expect(attendance.present.value).toEqual(["ann"]);
  });
});

describe("adding a member", () => {
  test("closes the dialog, or keeps it open with what went wrong", async () => {
    const page = await openGroup();
    api.on("POST /groups/g1/memberships", () => {
      throw new FailedAnswer(409, "group_capacity_full");
    });
    page.openAddMember();
    page.addMember("dan");
    await api.settle(40);
    expect(page.addMemberOpen.value).toBe(true);
    expect(page.addMemberErrorMessage.value).not.toBe("");

    const time = "2031-03-01T10:00:00.000Z";
    api.on("POST /groups/g1/memberships", ({ body }) => ({
      groupId: "g1", memberDisplayName: "Dan", memberEmail: null, status: "active", createdAt: time, updatedAt: time, ...(body as object)
    }));
    page.openAddMember();
    expect(page.addMemberErrorMessage.value).toBe("");
    page.addMember("dan");
    await api.settle(40);
    expect(page.addMemberOpen.value).toBe(false);
  });
});
