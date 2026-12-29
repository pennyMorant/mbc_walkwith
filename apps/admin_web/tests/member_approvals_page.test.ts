import { FailedAnswer, usePageHarness } from "./support/page_harness";

import { describe, expect, test } from "bun:test";

import { useMemberApprovals } from "../src/features/members/composables/use_member_approvals";

const api = usePageHarness();
const person = {
  id: "00000000-0000-4000-8000-000000000001",
  displayName: "Synthetic Person",
  email: "person@example.com",
  createdAt: "2026-12-27T00:00:00.000Z"
};
const review = `POST /member-approvals/${person.id}`;
const reviews = () => api.sent.filter(({ method }) => method === "POST");

async function open() {
  let waiting = [person];
  api.on("GET /member-approvals", () => ({ items: waiting }));
  api.on(review, ({ body }) => {
    waiting = [];
    return { status: (body as { decision: string }).decision === "approve" ? "active" : "inactive" };
  });
  const page = api.runController(useMemberApprovals);
  await api.settle();
  return page;
}

describe("the sign-ups page", () => {
  test("lets someone in and takes them off the list", async () => {
    const page = await open();
    expect(page.members.value).toHaveLength(1);
    page.approve(person);
    await api.settle();
    expect(reviews()[0]!.body).toEqual({ decision: "approve" });
    expect(page.members.value).toHaveLength(0);
  });

  test("asks before it declines", async () => {
    const page = await open();
    page.decline(person);
    expect(reviews()).toHaveLength(0);
    page.confirm.confirm();
    await api.settle();
    expect(reviews()[0]!.body).toEqual({ decision: "decline" });
  });

  test("reads the list again when another co-worker answered first", async () => {
    const page = await open();
    api.on(review, () => {
      throw new FailedAnswer(409, "member_not_pending", "refresh");
    });
    api.on("GET /member-approvals", () => ({ items: [] }));
    page.approve(person);
    await api.settle();
    expect(page.members.value).toHaveLength(0);
  });
});
