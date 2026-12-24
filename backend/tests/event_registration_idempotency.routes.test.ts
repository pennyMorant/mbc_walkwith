import {
  auditLogListResponseSchema,
  eventCheckInCodeCheckInResponseSchema,
  eventCheckInCodeSchema,
  eventRegistrationListResponseSchema,
  lifePostSchema,
  publicLifePostSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];
type InjectResponse = Awaited<ReturnType<typeof register>>;

/**
 * Registering and cancelling are idempotent: a repeated intent (a retry
 * after a lost answer, a second tap) returns the member's current state.
 */
describe("event registration idempotency routes", () => {
  it("returns the member's registration when they register again after the deadline", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const member = await loginMember(app, {
      email: "repeat-register-member@example.com",
      displayName: "Repeat Register Member"
    });
    const latecomer = await loginMember(app, {
      email: "late-register-member@example.com",
      displayName: "Late Register Member"
    });
    const published = await publishEvent(app, accessToken, {
      title: "Repeat Registration Event",
      registrationCapacity: 10,
      registrationMaxPartySize: 3,
      registrationDeadline: "2030-07-01T00:00:00.000Z"
    });

    const first = await register(app, published.id, member.accessToken, 2);
    expect(first.statusCode).toBe(200);
    expect(
      expectResponseData(first, publicLifePostSchema, "first registration")
        .registrationSummary
    ).toMatchObject({ myRegistrationStatus: "confirmed", myPartySize: 2 });

    const closeResponse = await app.inject({
      method: "PATCH",
      url: `/v1/admin/life-posts/${published.id}`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-life-post-revision": String(published.revision)
      },
      payload: {
        registrationDeadline: "2000-01-01T00:00:00.000Z",
        registrationMaxPartySize: 1
      }
    });
    expect(closeResponse.statusCode).toBe(200);

    const repeated = await register(app, published.id, member.accessToken, 2);
    expect(repeated.statusCode).toBe(200);
    expect(
      expectResponseData(repeated, publicLifePostSchema, "repeated registration")
        .registrationSummary
    ).toMatchObject({
      registeredCount: 2,
      myRegistrationStatus: "confirmed",
      myPartySize: 2
    });

    const late = await register(app, published.id, latecomer.accessToken, 1);
    expect(late.statusCode).toBe(409);
    expect(late.json().error).toMatchObject({
      code: "event_not_open",
      nextAction: "refresh"
    });

    await harness.close();
  });

  it("refuses a repeat with a different party size or note and keeps the registration", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const member = await loginMember(app, {
      email: "changed-repeat-member@example.com",
      displayName: "Changed Repeat Member"
    });
    const published = await publishEvent(app, accessToken, {
      title: "Changed Repeat Event",
      registrationCapacity: 10,
      registrationMaxPartySize: 4
    });

    const first = await register(app, published.id, member.accessToken, 2, {
      note: "Vegetarian meal"
    });
    expect(first.statusCode).toBe(200);

    for (const [attempt, partySize, note] of [
      ["a larger party", 3, "Vegetarian meal"],
      ["a new note", 2, "Arriving late"],
      ["no note", 2, undefined]
    ] as const) {
      const response = await register(
        app,
        published.id,
        member.accessToken,
        partySize,
        { note }
      );
      expect(response.statusCode, attempt).toBe(409);
      expect(response.json().error, attempt).toMatchObject({
        code: "registration_already_exists",
        category: "state_conflict",
        nextAction: "refresh"
      });
    }

    const identical = await register(app, published.id, member.accessToken, 2, {
      note: "  Vegetarian meal  "
    });
    expect(identical.statusCode).toBe(200);
    expect(
      expectResponseData(identical, publicLifePostSchema, "identical repeat")
        .registrationSummary
    ).toMatchObject({
      registeredCount: 2,
      myRegistrationStatus: "confirmed",
      myPartySize: 2,
      myNote: "Vegetarian meal"
    });

    await harness.close();
  });

  it("answers a repeated cancel with the current state", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const member = await loginMember(app, {
      email: "repeat-cancel-member@example.com",
      displayName: "Repeat Cancel Member"
    });
    const published = await publishEvent(app, accessToken, {
      title: "Repeat Cancel Event",
      registrationCapacity: 10,
      registrationMaxPartySize: 2
    });
    const registered = await register(app, published.id, member.accessToken, 2);
    expect(registered.statusCode).toBe(200);

    for (const attempt of ["first cancel", "repeated cancel"]) {
      const response = await app.inject({
        method: "POST",
        url: `/v1/member/life/posts/${published.id}/registration/cancel`,
        headers: { authorization: `Bearer ${member.accessToken}` }
      });
      expect(response.statusCode, attempt).toBe(200);
      expect(
        expectResponseData(response, publicLifePostSchema, attempt)
          .registrationSummary
      ).toMatchObject({
        registeredCount: 0,
        myRegistrationStatus: null,
        myPartySize: null
      });
    }

    expect(await auditRows(app, accessToken, "member_cancel")).toHaveLength(1);

    await harness.close();
  });

  it("audits a repeated registration and check-in once", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const member = await loginMember(app, {
      email: "repeat-audit-member@example.com",
      displayName: "Repeat Audit Member"
    });
    const published = await publishEvent(app, accessToken, {
      title: "Repeat Audit Event",
      registrationCapacity: 10,
      registrationMaxPartySize: 2,
      startsAt: new Date().toISOString()
    });

    for (const attempt of ["first registration", "repeated registration"]) {
      const response = await register(app, published.id, member.accessToken, 1);
      expect(response.statusCode, attempt).toBe(200);
    }

    const codeResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${published.id}/check-in-code`,
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { rotate: false }
    });
    const code = expectResponseData(
      codeResponse,
      eventCheckInCodeSchema,
      "repeat audit check-in code"
    );
    for (const attempt of ["first scan", "repeated scan"]) {
      const response = await app.inject({
        method: "POST",
        url: "/v1/member/life/check-in-code",
        headers: { authorization: `Bearer ${member.accessToken}` },
        payload: { code: code.qrPayload }
      });
      expect(
        expectResponseData(
          response,
          eventCheckInCodeCheckInResponseSchema,
          attempt
        ).registration
      ).toMatchObject({ status: "checked_in", checkInMethod: "onsite_qr" });
    }
    const selfCheckIn = await app.inject({
      method: "POST",
      url: `/v1/member/life/posts/${published.id}/registration/check-in`,
      headers: { authorization: `Bearer ${member.accessToken}` }
    });
    expect(selfCheckIn.statusCode).toBe(200);

    expect(await auditRows(app, accessToken, "member_register")).toHaveLength(
      1
    );
    expect(await auditRows(app, accessToken, "qr_check_in")).toHaveLength(1);
    expect(await auditRows(app, accessToken, "member_check_in")).toHaveLength(
      0
    );

    await harness.close();
  });
});

/**
 * A rescan after a lost answer can use a code the leader has rotated since,
 * or one that has expired: the member is checked in, so the answer is that
 * check-in. The retired code still checks in nobody new.
 */
const retiredCodes = [
  {
    retired: "rotated",
    expiresAt: () => undefined,
    retire: async ({ app, postId, adminAccessToken }: IntentContext) => {
      const response = await app.inject({
        method: "POST",
        url: `/v1/admin/life-posts/${postId}/check-in-code`,
        headers: { authorization: `Bearer ${adminAccessToken}` },
        payload: { rotate: true }
      });
      expect(response.statusCode).toBe(200);
    },
    refusal: "event_check_in_code_disabled"
  },
  {
    retired: "expired",
    expiresAt: () => new Date(Date.now() + 60_000).toISOString(),
    retire: async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(Date.now() + 120_000);
    },
    refusal: "event_check_in_code_expired"
  }
];

describe("event check-in with a retired code", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(retiredCodes)(
    "answers a checked-in member's rescan of a $retired code with the check-in",
    async ({ retired, expiresAt, retire, refusal }) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const { accessToken } = await login(app);
      const member = await loginMember(app, {
        email: `rescan-${retired}-member@example.com`,
        displayName: "Rescan Member"
      });
      const neighbour = await loginMember(app, {
        email: `rescan-${retired}-neighbour@example.com`,
        displayName: "Rescan Neighbour"
      });
      const published = await publishEvent(app, accessToken, {
        title: `Rescan ${retired} Event`,
        registrationCapacity: 10,
        registrationMaxPartySize: 2,
        startsAt: new Date().toISOString()
      });
      for (const { accessToken: memberAccessToken } of [member, neighbour]) {
        const response = await register(app, published.id, memberAccessToken, 1);
        expect(response.statusCode).toBe(200);
      }
      const codeResponse = await app.inject({
        method: "POST",
        url: `/v1/admin/life-posts/${published.id}/check-in-code`,
        headers: { authorization: `Bearer ${accessToken}` },
        payload: { rotate: false, expiresAt: expiresAt() }
      });
      const code = expectResponseData(
        codeResponse,
        eventCheckInCodeSchema,
        `${retired} check-in code`
      ).qrPayload;
      const checkedIn = expectResponseData(
        await scan(app, member.accessToken, code),
        eventCheckInCodeCheckInResponseSchema,
        "first scan"
      ).registration;
      expect(checkedIn).toMatchObject({
        status: "checked_in",
        checkInMethod: "onsite_qr"
      });

      await retire({
        app,
        postId: published.id,
        memberAccessToken: member.accessToken,
        adminAccessToken: accessToken
      });
      const rescan = expectResponseData(
        await scan(app, member.accessToken, code),
        eventCheckInCodeCheckInResponseSchema,
        `rescan of the ${retired} code`
      );
      expect(rescan.registration).toEqual(checkedIn);
      expect(rescan.post.registrationSummary).toMatchObject({
        registeredCount: 2,
        myRegistrationStatus: "checked_in",
        myCheckedInAt: checkedIn.checkedInAt,
        myCheckInMethod: "onsite_qr"
      });

      const newcomer = await scan(app, neighbour.accessToken, code);
      expect(newcomer.statusCode).toBe(409);
      expect(newcomer.json().error).toMatchObject({
        code: refusal,
        nextAction: "ask_leader"
      });
      expect(await auditRows(app, accessToken, "qr_check_in")).toHaveLength(1);

      await harness.close();
    }
  );
});

type IntentContext = {
  app: TestApp;
  postId: string;
  memberAccessToken: string;
  adminAccessToken: string;
};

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

async function registerOne({ app, postId, memberAccessToken }: IntentContext) {
  const response = await register(app, postId, memberAccessToken, 1);
  expect(response.statusCode).toBe(200);
  return null;
}

async function registrationSummary({
  app,
  postId,
  memberAccessToken
}: IntentContext) {
  const response = await app.inject({
    method: "GET",
    url: `/v1/member/life/posts/${postId}`,
    headers: { authorization: `Bearer ${memberAccessToken}` }
  });
  return expectResponseData(response, publicLifePostSchema, "member event")
    .registrationSummary;
}

async function registrationRows(
  app: TestApp,
  accessToken: string,
  postId: string
) {
  const response = await app.inject({
    method: "GET",
    url: `/v1/admin/life-posts/${postId}/registrations`,
    headers: { authorization: `Bearer ${accessToken}` }
  });
  return expectResponseData(
    response,
    eventRegistrationListResponseSchema,
    "event registrations"
  ).items;
}

async function auditRows(app: TestApp, accessToken: string, action: string) {
  const response = await app.inject({
    method: "GET",
    url: `/v1/admin/audit-logs?action=life_post.registration.${action}&resourceType=event_registration&limit=20`,
    headers: { authorization: `Bearer ${accessToken}` }
  });
  return expectResponseData(
    response,
    auditLogListResponseSchema,
    `${action} audit`
  ).items;
}

async function publishEvent(
  app: TestApp,
  accessToken: string,
  settings: {
    title: string;
    registrationCapacity: number;
    registrationMaxPartySize: number;
    registrationDeadline?: string;
    startsAt?: string;
  }
) {
  const createResponse = await app.inject({
    method: "POST",
    url: "/v1/admin/life-posts",
    headers: { authorization: `Bearer ${accessToken}` },
    payload: {
      type: "fellowship",
      body: "Registration stays idempotent.",
      iconName: "event",
      startsAt: "2030-08-01T18:00:00.000Z",
      visibility: "private",
      registrationEnabled: true,
      ...settings
    }
  });
  expect(createResponse.statusCode).toBe(200);
  const created = expectResponseData(
    createResponse,
    lifePostSchema,
    `${settings.title} create`
  );
  const publishResponse = await app.inject({
    method: "POST",
    url: `/v1/admin/life-posts/${created.id}/publish`,
    headers: {
      authorization: `Bearer ${accessToken}`,
      "x-life-post-revision": String(created.revision)
    },
    payload: { visibility: "members" }
  });
  expect(publishResponse.statusCode).toBe(200);
  return expectResponseData(
    publishResponse,
    lifePostSchema,
    `${settings.title} publish`
  );
}

function register(
  app: TestApp,
  postId: string,
  memberAccessToken: string,
  partySize: number,
  { note }: { note?: string } = {}
) {
  return app.inject({
    method: "POST",
    url: `/v1/member/life/posts/${postId}/register`,
    headers: { authorization: `Bearer ${memberAccessToken}` },
    payload: note === undefined ? { partySize } : { partySize, note }
  });
}

function scan(app: TestApp, memberAccessToken: string, code: string) {
  return app.inject({
    method: "POST",
    url: "/v1/member/life/check-in-code",
    headers: { authorization: `Bearer ${memberAccessToken}` },
    payload: { code }
  });
}
