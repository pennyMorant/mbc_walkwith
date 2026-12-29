import {
  adminLoginResponseSchema,
  memberApprovalListResponseSchema,
  memberApprovalResponseSchema
} from "@mbc/api-contracts";
import { inArray, like } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";

import { createManagedDb } from "../src/shared/db/client.js";
import { adminUsers } from "../src/shared/db/schema/admin.js";
import { users } from "../src/shared/db/schema/members.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, testConfig } from "./route_test_harness.js";

const databaseUrl = process.env.TEST_DATABASE_URL;
const domain = "approvals.example.com";
const adminEmail = `owner@${domain}`;
const roles = ["admin", "pastor", "content_editor", "finance", "viewer"] as const;
const emailOf = (role: string) => `${role}@${domain}`;
const remoteAddress = "203.0.113.79";
const password = "ApprovalPass123!";

async function cleanUpDatabase() {
  const { db, close } = createManagedDb(databaseUrl!);
  await db.delete(users).where(like(users.email, `%@${domain}`));
  await db
    .delete(adminUsers)
    .where(inArray(adminUsers.email, [adminEmail, ...roles.map(emailOf)]));
  await close();
}

describe.each(databaseUrl ? ["memory", "Postgres"] : ["memory"])(
  "approving sign-ups in %s",
  (store) => {
    const closers: (() => Promise<unknown>)[] = [];
    afterEach(async () => {
      for (const close of closers.splice(0)) await close();
    });

    async function setup() {
      const inPostgres = store === "Postgres";
      const { app, close } = await buildTestApp({
        devAdminEmail: adminEmail,
        adminAuthRateLimitPerIp: 1_000_000,
        memberAuthRateLimitPerIp: 1_000_000,
        ...(inPostgres ? { useMockData: false, databaseUrl } : {})
      });
      closers.push(close);
      if (inPostgres) closers.unshift(cleanUpDatabase);
      const send = (method: "GET" | "POST", url: string, token?: string, payload?: object) =>
        app.inject({
          method,
          url: `/v1${url}`,
          remoteAddress,
          headers: token ? { authorization: `Bearer ${token}` } : {},
          ...(payload ? { payload } : {})
        });
      const signIn = async (email: string, secret = password) =>
        expectResponseData(
          await send("POST", "/admin/auth/login", undefined, { email, password: secret }),
          adminLoginResponseSchema
        ).accessToken;
      const owner = await signIn(adminEmail, testConfig.devAdminPassword);
      const tokens: Record<string, string> = {};
      for (const role of roles) {
        await send("POST", "/admin/users", owner, { email: emailOf(role), name: role, role, password });
        tokens[role] = await signIn(emailOf(role));
      }
      const waiting = async () => {
        const email = `${randomUUID()}@${domain}`;
        const created = await send("POST", "/admin/members", owner, {
          clientRequestId: randomUUID(),
          email,
          displayName: "Synthetic Person",
          status: "pending"
        });
        return created.json().data.id as string;
      };
      const review = (id: string, token: string, decision = "approve") =>
        send("POST", `/admin/member-approvals/${id}`, token, { decision });
      return { send, owner, tokens, waiting, review };
    }

    it("is for co-workers, not for those who only look or keep the books", async () => {
      const { send, tokens, waiting, review } = await setup();
      for (const role of ["admin", "pastor", "content_editor"]) {
        const id = await waiting();
        const list = expectResponseData(
          await send("GET", "/admin/member-approvals", tokens[role]),
          memberApprovalListResponseSchema
        );
        expect(list.items.map((item) => item.id)).toContain(id);
        expect(
          expectResponseData(await review(id, tokens[role]!), memberApprovalResponseSchema)
        ).toEqual({ status: "active" });
        // No right to change the member otherwise.
        expect(
          (await send("POST", "/admin/members", tokens[role], {})).statusCode
        ).toBe(403);
      }
      const id = await waiting();
      for (const role of ["finance", "viewer"]) {
        expect((await send("GET", "/admin/member-approvals", tokens[role])).statusCode).toBe(403);
        expect((await review(id, tokens[role]!)).statusCode).toBe(403);
      }
    });

    it("answers once, and never brings back a closed member", async () => {
      const { tokens, waiting, review } = await setup();
      const id = await waiting();
      const answers = await Promise.all([
        review(id, tokens.pastor!, "decline"),
        review(id, tokens.admin!, "decline")
      ]);
      expect(answers.map((answer) => answer.statusCode).sort()).toEqual([200, 409]);
      const late = await review(id, tokens.content_editor!);
      expect(late.json().error.code).toBe("member_not_pending");
      expect((await review(randomUUID(), tokens.admin!)).statusCode).toBe(409);
    });
  }
);
