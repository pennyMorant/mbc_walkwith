import { eventCheckInCodeSchema } from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import {
  actionAuditRows,
  type InjectResponse,
  type IntentContext,
  publishEvent,
  register,
  registerOne,
  registrationRows,
  registrationSummary,
  scan
} from "./event_registration_route_helpers.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

const walkInRequestId = randomUUID();

type AuditedIntent = {
  intent: string;
  action: string;
  resourceType?: string;
  // Returns what send needs: a check-in code or a registration id.
  prepare: (context: IntentContext) => Promise<string | null>;
  send: (
    context: IntentContext,
    prepared: string | null
  ) => Promise<InjectResponse>;
  // Defaults to the member's registration summary.
  state?: (context: IntentContext, prepared: string | null) => Promise<unknown>;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  // Registration rows once the retry succeeded; defaults to 1.
  rows?: number;
  // The retry's audit row among the action's rows; defaults to all of them.
  audited?: (row: { afterJson?: unknown }) => boolean;
};

/**
 * A member intent or an admin change and its audit row commit together. When
 * the audit write fails, the change rolls back too, so the retry makes the
 * change again and audits it, instead of finding it done and auditing
 * nothing, or making it a second time.
 */
const auditedIntents: AuditedIntent[] = [
  {
    intent: "member_register",
    action: "life_post.registration.member_register",
    prepare: async () => null,
    send: ({ app, postId, memberAccessToken }) =>
      register(app, postId, memberAccessToken, 2),
    before: { registeredCount: 0, myRegistrationStatus: null },
    after: { registeredCount: 2, myRegistrationStatus: "confirmed" }
  },
  {
    intent: "member_update",
    action: "life_post.registration.member_update",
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
    intent: "member_cancel",
    action: "life_post.registration.member_cancel",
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
    intent: "member_check_in",
    action: "life_post.registration.member_check_in",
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
    intent: "qr_check_in",
    action: "life_post.registration.qr_check_in",
    prepare: async (context) => {
      await registerOne(context);
      return checkInCode(context, false);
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
  },
  {
    intent: "admin_create",
    action: "life_post.registration.create",
    prepare: async () => null,
    send: ({ app, postId, adminAccessToken }) =>
      app.inject({
        method: "POST",
        url: `/v1/admin/life-posts/${postId}/registrations`,
        headers: { authorization: `Bearer ${adminAccessToken}` },
        // The retry is the same submission, with the same id.
        payload: {
          clientRequestId: walkInRequestId,
          attendeeName: "Walk-in Guest",
          partySize: 2
        }
      }),
    before: { registeredCount: 0 },
    after: { registeredCount: 2, myRegistrationStatus: null }
  },
  {
    intent: "admin_update",
    action: "life_post.registration.update",
    prepare: async (context) => {
      await registerOne(context);
      const [registration] = await registrationRows(
        context.app,
        context.adminAccessToken,
        context.postId
      );
      return registration!.id;
    },
    send: ({ app, postId, adminAccessToken }, registrationId) =>
      app.inject({
        method: "PATCH",
        url: `/v1/admin/life-posts/${postId}/registrations/${registrationId}`,
        headers: { authorization: `Bearer ${adminAccessToken}` },
        payload: { status: "checked_in" }
      }),
    before: { myRegistrationStatus: "confirmed", myCheckInMethod: null },
    after: {
      myRegistrationStatus: "checked_in",
      myCheckInMethod: "admin_manual"
    }
  },
  {
    intent: "admin_rotate",
    action: "life_post.check_in_code.create_or_rotate",
    resourceType: "life_post",
    prepare: (context) => checkInCode(context, false),
    send: ({ app, postId, adminAccessToken }) =>
      app.inject({
        method: "POST",
        url: `/v1/admin/life-posts/${postId}/check-in-code`,
        headers: { authorization: `Bearer ${adminAccessToken}` },
        payload: { rotate: true }
      }),
    // A member without a registration scanning the first code learns
    // whether it is still the event's code, without changing anything.
    state: async ({ app, memberAccessToken }, code) => ({
      firstCode: (await scan(app, memberAccessToken, code!)).json().error.code
    }),
    before: { firstCode: "registration_not_found" },
    after: { firstCode: "event_check_in_code_disabled" },
    rows: 0,
    // The first code was audited when it was created.
    audited: (row) =>
      (row.afterJson as { rotated?: boolean } | null)?.rotated === true
  }
];

describe("event registration audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(auditedIntents)(
    "rolls $intent back with its failed audit and audits the retry once",
    async (audited) => {
      const { intent, action, prepare, send, before, after } = audited;
      const harness = await buildTestApp();
      const { app } = harness;
      const { accessToken } = await login(app);
      const member = await loginMember(app, {
        email: `${intent}-audit-failure@example.com`,
        displayName: "Audit Failure Member"
      });
      const published = await publishEvent(app, accessToken, {
        title: `Audit Failure ${intent}`,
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
      const prepared = await prepare(context);
      const state = () =>
        audited.state
          ? audited.state(context, prepared)
          : registrationSummary(context);

      const auditWrite = vi
        .spyOn(InMemoryAuditRepository.prototype, "record")
        .mockRejectedValueOnce(new Error("audit store unavailable"));
      const failed = await send(context, prepared);
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error).toMatchObject({ retryable: true });
      auditWrite.mockRestore();
      expect(await state()).toMatchObject(before);

      const retried = await send(context, prepared);
      expect(retried.statusCode).toBe(200);
      expect(await state()).toMatchObject(after);
      expect(
        await registrationRows(app, accessToken, published.id)
      ).toHaveLength(audited.rows ?? 1);
      const rows = await actionAuditRows(
        app,
        accessToken,
        action,
        audited.resourceType ?? "event_registration"
      );
      expect(rows.filter(audited.audited ?? (() => true))).toHaveLength(1);

      await harness.close();
    }
  );
});

async function checkInCode(
  { app, postId, adminAccessToken }: IntentContext,
  rotate: boolean
) {
  const response = await app.inject({
    method: "POST",
    url: `/v1/admin/life-posts/${postId}/check-in-code`,
    headers: { authorization: `Bearer ${adminAccessToken}` },
    payload: { rotate }
  });
  return expectResponseData(
    response,
    eventCheckInCodeSchema,
    "audit atomicity check-in code"
  ).qrPayload;
}
