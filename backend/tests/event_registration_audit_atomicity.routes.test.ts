import { eventCheckInCodeSchema } from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import {
  auditRows,
  type InjectResponse,
  type IntentContext,
  publishEvent,
  register,
  registerOne,
  registrationRows,
  registrationSummary
} from "./event_registration_route_helpers.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

/**
 * A member intent and its audit row commit together. When the audit write
 * fails, the change rolls back too, so the retry makes the change again and
 * audits it, instead of finding it done and auditing nothing.
 */
const auditedIntents: {
  action: string;
  prepare: (context: IntentContext) => Promise<string | null>;
  send: (context: IntentContext, code: string | null) => Promise<InjectResponse>;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}[] = [
  {
    action: "member_register",
    prepare: async () => null,
    send: ({ app, postId, memberAccessToken }) =>
      register(app, postId, memberAccessToken, 2),
    before: { registeredCount: 0, myRegistrationStatus: null },
    after: { registeredCount: 2, myRegistrationStatus: "confirmed" }
  },
  {
    action: "member_update",
    prepare: registerOne,
    send: ({ app, postId, memberAccessToken }) =>
      app.inject({
        method: "PATCH",
        url: `/v1/member/life/posts/${postId}/registration`,
        headers: { authorization: `Bearer ${memberAccessToken}` },
        payload: { partySize: 2 }
      }),
    before: { registeredCount: 1, myPartySize: 1 },
    after: { registeredCount: 2, myPartySize: 2 }
  },
  {
    action: "member_cancel",
    prepare: registerOne,
    send: ({ app, postId, memberAccessToken }) =>
      app.inject({
        method: "POST",
        url: `/v1/member/life/posts/${postId}/registration/cancel`,
        headers: { authorization: `Bearer ${memberAccessToken}` }
      }),
    before: { registeredCount: 1, myRegistrationStatus: "confirmed" },
    after: { registeredCount: 0, myRegistrationStatus: null }
  },
  {
    action: "member_check_in",
    prepare: registerOne,
    send: ({ app, postId, memberAccessToken }) =>
      app.inject({
        method: "POST",
        url: `/v1/member/life/posts/${postId}/registration/check-in`,
        headers: { authorization: `Bearer ${memberAccessToken}` }
      }),
    before: { myRegistrationStatus: "confirmed", myCheckInMethod: null },
    after: { myRegistrationStatus: "checked_in", myCheckInMethod: "member_self" }
  },
  {
    action: "qr_check_in",
    prepare: async (context) => {
      await registerOne(context);
      const response = await context.app.inject({
        method: "POST",
        url: `/v1/admin/life-posts/${context.postId}/check-in-code`,
        headers: { authorization: `Bearer ${context.adminAccessToken}` },
        payload: { rotate: false }
      });
      return expectResponseData(
        response,
        eventCheckInCodeSchema,
        "audit atomicity check-in code"
      ).qrPayload;
    },
    send: ({ app, memberAccessToken }, code) =>
      app.inject({
        method: "POST",
        url: "/v1/member/life/check-in-code",
        headers: { authorization: `Bearer ${memberAccessToken}` },
        payload: { code }
      }),
    before: { myRegistrationStatus: "confirmed", myCheckInMethod: null },
    after: { myRegistrationStatus: "checked_in", myCheckInMethod: "onsite_qr" }
  }
];

describe("event registration audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(auditedIntents)(
    "rolls $action back with its failed audit and audits the retry once",
    async ({ action, prepare, send, before, after }) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const { accessToken } = await login(app);
      const member = await loginMember(app, {
        email: `${action}-audit-failure@example.com`,
        displayName: "Audit Failure Member"
      });
      const published = await publishEvent(app, accessToken, {
        title: `Audit Failure ${action}`,
        registrationCapacity: 10,
        registrationMaxPartySize: 2,
        startsAt: new Date().toISOString()
      });
      const context: IntentContext = {
        app,
        postId: published.id,
        memberAccessToken: member.accessToken,
        adminAccessToken: accessToken
      };
      const code = await prepare(context);

      const auditWrite = vi
        .spyOn(InMemoryAuditRepository.prototype, "record")
        .mockRejectedValueOnce(new Error("audit store unavailable"));
      const failed = await send(context, code);
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error).toMatchObject({ retryable: true });
      auditWrite.mockRestore();
      expect(await registrationSummary(context)).toMatchObject(before);

      const retried = await send(context, code);
      expect(retried.statusCode).toBe(200);
      expect(await registrationSummary(context)).toMatchObject(after);
      expect(
        await registrationRows(app, accessToken, published.id)
      ).toHaveLength(1);
      expect(await auditRows(app, accessToken, action)).toHaveLength(1);

      await harness.close();
    }
  );
});
