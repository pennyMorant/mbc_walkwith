import { randomUUID } from "node:crypto";
import type { AdminRole, AuditLog } from "@mbc/api-contracts";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createManagedDb } from "../src/shared/db/client.js";
import { adminUsers } from "../src/shared/db/schema/admin.js";
import { givingFunds } from "../src/shared/db/schema/giving.js";
import { publicPosts } from "../src/shared/db/schema/life.js";
import { users } from "../src/shared/db/schema/members.js";
import { buildTestApp, login } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const modes = [
  { mode: "in memory", config: {} },
  ...(testDatabaseUrl
    ? [
        {
          mode: "in Postgres",
          config: { useMockData: false, databaseUrl: testDatabaseUrl }
        }
      ]
    : [])
];

/** An audit row's detail is for the roles that may read the record itself. */
describe.each(modes)("audit row detail $mode", ({ mode, config }) => {
  let harness: Awaited<ReturnType<typeof buildTestApp>>;
  const tokens = {} as Record<"owner" | "admin" | "finance", string>;
  const adminIds: string[] = [];
  const fundIds: string[] = [];
  const memberIds: string[] = [];
  const postIds: string[] = [];

  beforeAll(async () => {
    harness = await buildTestApp({
      ...config,
      debugMemberAuthBypass: false,
      // The Postgres store counts the sign-ins of every test run.
      adminAuthRateLimitPerIp: 100_000,
      adminAuthRateLimitPerAccount: 100_000
    });
    tokens.owner = (await login(harness.app)).accessToken;
    for (const role of ["admin", "finance"] as const) {
      tokens[role] = await signIn(role);
    }
  });
  afterAll(async () => {
    await harness?.close();
    if (mode === "in Postgres" && testDatabaseUrl) {
      const { db, close } = createManagedDb(testDatabaseUrl);
      await db.delete(adminUsers).where(inArray(adminUsers.id, adminIds));
      await db.delete(givingFunds).where(inArray(givingFunds.id, fundIds));
      await db.delete(publicPosts).where(inArray(publicPosts.id, postIds));
      await db.delete(users).where(inArray(users.id, memberIds));
      await close();
    }
  });

  async function call(
    role: keyof typeof tokens,
    method: "GET" | "POST",
    url: string,
    payload?: object
  ) {
    const response = await harness.app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${tokens[role]}` },
      ...(payload ? { payload } : {})
    });
    expect(response.statusCode, response.body).toBe(200);
    return response.json().data;
  }

  async function signIn(role: AdminRole) {
    const email = `${role}.${randomUUID()}@example.com`;
    const password = "SyntheticPass123!";
    const user = await call("owner", "POST", "/v1/admin/users", {
      email,
      name: `Synthetic ${role}`,
      role,
      password
    });
    adminIds.push(user.id);
    const response = await harness.app.inject({
      method: "POST",
      url: "/v1/admin/auth/login",
      payload: { email, password }
    });
    return response.json().data.accessToken as string;
  }

  async function latestRow(role: keyof typeof tokens, filters: string) {
    const { items } = await call(
      role,
      "GET",
      `/v1/admin/audit-logs?limit=1&${filters}`
    );
    return items[0] as AuditLog;
  }

  it("keeps a donor search and what it added up to out of giving rows", async () => {
    const search = `donor.${randomUUID()}@example.com`;
    for (const [url, action] of [
      ["funds", "giving.funds.list"],
      ["transactions", "giving.transactions.list"],
      ["statements", "giving.statements.list"],
      ["provider-events", "giving.provider_events.list"],
      ["export", "giving.transactions.export"]
    ]) {
      await call("finance", "GET", `/v1/admin/giving/${url}?query=${search}`);
      const row = await latestRow("finance", `action=${action}`);
      expect(row.afterJson, action).toMatchObject({
        hasQuery: true,
        queryLength: search.length
      });
      expect(JSON.stringify(row.afterJson)).not.toMatch(
        /example\.com|summary|Cents/
      );
    }
    await call("finance", "GET", "/v1/admin/giving/reconciliation?year=2026");
    expect(
      (await latestRow("finance", "action=giving.reconciliation.view")).afterJson
    ).toEqual({ year: 2026, hasQuery: false, queryLength: 0 });
  });

  it("shows a giving change's amounts to giving readers only", async () => {
    const fund = await call("finance", "POST", "/v1/admin/giving/funds", {
      code: `synthetic-${randomUUID().slice(0, 8)}`,
      name: "Synthetic fund",
      targetAmountCents: 1234
    });
    fundIds.push(fund.id);
    const filters = `resourceType=giving_fund&resourceId=${fund.id}`;
    for (const role of ["owner", "finance"] as const) {
      expect((await latestRow(role, filters)).afterJson).toMatchObject({
        targetAmountCents: 1234
      });
    }
    expect(await latestRow("admin", filters)).toMatchObject({
      action: "giving.fund.create",
      resourceId: fund.id,
      beforeJson: null,
      afterJson: null
    });
  });

  it("shows finance that a member was viewed or changed, not the detail", async () => {
    const member = await call("owner", "POST", "/v1/admin/members", {
      clientRequestId: randomUUID(),
      email: `member.${randomUUID()}@example.com`,
      displayName: "Synthetic Member"
    });
    memberIds.push(member.id);
    const filters = `resourceType=member&resourceId=${member.id}`;
    expect((await latestRow("admin", filters)).afterJson).not.toBeNull();
    expect(await latestRow("finance", filters)).toMatchObject({
      resourceId: member.id,
      beforeJson: null,
      afterJson: null
    });
  });

  it("names an offline attendee by the registration's id only", async () => {
    const post = await call("owner", "POST", "/v1/admin/life-posts", {
      clientRequestId: randomUUID(),
      type: "event",
      title: "Synthetic event",
      body: "Synthetic details.",
      startsAt: "2099-05-01T10:00:00.000Z",
      registrationEnabled: true
    });
    postIds.push(post.id);
    const published = await harness.app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${post.id}/publish`,
      headers: {
        authorization: `Bearer ${tokens.owner}`,
        "x-life-post-revision": String(post.revision)
      },
      payload: { visibility: "public" }
    });
    expect(published.statusCode, published.body).toBe(200);
    const registrations = `/v1/admin/life-posts/${post.id}/registrations`;
    await call("owner", "POST", registrations, {
      clientRequestId: randomUUID(),
      attendeeName: "Synthetic Attendee",
      partySize: 1
    });
    const { items } = await call("owner", "GET", registrations);
    const row = await latestRow("owner", `resourceId=${items[0].id}`);
    expect(row.afterJson).toEqual({ lifePostId: post.id, partySize: 1 });
  });

  it("takes the action filter's characters literally", async () => {
    await call("owner", "GET", "/v1/admin/giving/funds");
    const rows = async (action: string) =>
      (await call("owner", "GET", `/v1/admin/audit-logs?action=${action}`)).items;
    expect((await rows("giving.funds.list")).length).toBeGreaterThan(0);
    expect(await rows("giving_funds_list")).toEqual([]);
    expect(await rows("giving%25list")).toEqual([]);
  });
});
