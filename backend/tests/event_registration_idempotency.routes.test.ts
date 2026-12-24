import {
  eventCheckInCodeCheckInResponseSchema,
  eventCheckInCodeSchema,
  publicLifePostSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import {
  auditRows,
  type IntentContext,
  publishEvent,
  register,
  registrationRows,
  scan
} from "./event_registration_route_helpers.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

/**
 * Registering, updating and cancelling are idempotent: a repeated intent (a
 * retry after a lost answer, a second tap) returns the member's current
 * state.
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
      registrationDeadline: new Date(Date.now() + 30 * 86_400_000).toISOString()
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

  it("answers an update that changes nothing without writing or auditing it", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const member = await loginMember(app, {
      email: "repeat-update-member@example.com",
      displayName: "Repeat Update Member"
    });
    const published = await publishEvent(app, accessToken, {
      title: "Repeat Update Event",
      registrationCapacity: 10,
      registrationMaxPartySize: 3
    });
    const registered = await register(app, published.id, member.accessToken, 1, {
      note: "Vegetarian meal"
    });
    expect(registered.statusCode).toBe(200);
    const update = (note: string) =>
      app.inject({
        method: "PATCH",
        url: `/v1/member/life/posts/${published.id}/registration`,
        headers: { authorization: `Bearer ${member.accessToken}` },
        payload: { partySize: 2, note }
      });

    expect((await update("Vegetarian meal")).statusCode).toBe(200);
    const [updated] = await registrationRows(app, accessToken, published.id);

    for (const note of ["Vegetarian meal", "  Vegetarian meal  "]) {
      const repeated = await update(note);
      expect(repeated.statusCode).toBe(200);
      expect(
        expectResponseData(repeated, publicLifePostSchema, "repeated update")
          .registrationSummary
      ).toMatchObject({
        registeredCount: 2,
        myPartySize: 2,
        myNote: "Vegetarian meal"
      });
    }

    expect(await registrationRows(app, accessToken, published.id)).toEqual([
      updated
    ]);
    expect(await auditRows(app, accessToken, "member_update")).toHaveLength(1);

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
 * An update retried after a lost answer can arrive once the event no longer
 * takes changes. The same party size and note is that update again and
 * returns the registration, as a repeated registration does; any other
 * change is still refused.
 */
const closedEvents = [
  {
    slug: "deadline",
    closed: "the deadline passed",
    deadline: () => new Date(Date.now() + 60_000).toISOString(),
    close: async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(Date.now() + 120_000);
    },
    refusal: { statusCode: 409, code: "event_not_open" }
  },
  {
    slug: "maximum",
    closed: "the maximum party size was lowered",
    deadline: () => undefined,
    close: (context: IntentContext & { revision: number }) =>
      changeEvent(context, { registrationMaxPartySize: 1 }),
    refusal: { statusCode: 400, code: "event_party_size_invalid" }
  },
  {
    slug: "capacity",
    closed: "the event filled up",
    deadline: () => undefined,
    close: (context: IntentContext & { revision: number }) =>
      changeEvent(context, { registrationCapacity: 1 }),
    refusal: { statusCode: 409, code: "event_capacity_full" }
  }
];

async function changeEvent(
  { app, postId, adminAccessToken, revision }: IntentContext & {
    revision: number;
  },
  payload: Record<string, number>
) {
  const response = await app.inject({
    method: "PATCH",
    url: `/v1/admin/life-posts/${postId}`,
    headers: {
      authorization: `Bearer ${adminAccessToken}`,
      "x-life-post-revision": String(revision)
    },
    payload
  });
  expect(response.statusCode).toBe(200);
}

describe("event registration update retried once the event closed", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(closedEvents)(
    "returns an unchanged update after $closed and still refuses a change",
    async ({ slug, closed, deadline, close, refusal }) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const { accessToken } = await login(app);
      const member = await loginMember(app, {
        email: `late-update-${slug}-member@example.com`,
        displayName: "Late Update Member"
      });
      const registrationDeadline = deadline();
      const published = await publishEvent(app, accessToken, {
        title: "Late Update Event",
        registrationCapacity: 10,
        registrationMaxPartySize: 3,
        ...(registrationDeadline ? { registrationDeadline } : {})
      });
      const registered = await register(app, published.id, member.accessToken, 1);
      expect(registered.statusCode).toBe(200);
      const update = (note: string) =>
        app.inject({
          method: "PATCH",
          url: `/v1/member/life/posts/${published.id}/registration`,
          headers: { authorization: `Bearer ${member.accessToken}` },
          payload: { partySize: 2, note }
        });
      expect((await update("Vegetarian meal")).statusCode).toBe(200);
      const [updated] = await registrationRows(app, accessToken, published.id);

      await close({
        app,
        postId: published.id,
        memberAccessToken: member.accessToken,
        adminAccessToken: accessToken,
        revision: published.revision
      });
      const retried = await update("  Vegetarian meal  ");
      expect(retried.statusCode, closed).toBe(200);
      expect(
        expectResponseData(retried, publicLifePostSchema, "retried update")
          .registrationSummary
      ).toMatchObject({
        myRegistrationStatus: "confirmed",
        myPartySize: 2,
        myNote: "Vegetarian meal"
      });

      const changed = await update("Arriving late");
      expect(changed.statusCode, closed).toBe(refusal.statusCode);
      expect(changed.json().error, closed).toMatchObject({
        code: refusal.code,
        nextAction: "refresh"
      });
      expect(await registrationRows(app, accessToken, published.id)).toEqual([
        updated
      ]);
      expect(await auditRows(app, accessToken, "member_update")).toHaveLength(1);

      await harness.close();
    }
  );
});

// Cancelling is not bound by the deadline (only by the post allowing it), so
// a member can still free their spots once registration has closed.
describe("event registration cancel after the deadline", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("cancels a registration once the deadline has passed", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const member = await loginMember(app, {
      email: "late-cancel-member@example.com",
      displayName: "Late Cancel Member"
    });
    const published = await publishEvent(app, accessToken, {
      title: "Late Cancel Event",
      registrationCapacity: 10,
      registrationMaxPartySize: 3,
      registrationDeadline: new Date(Date.now() + 60_000).toISOString()
    });
    const registered = await register(app, published.id, member.accessToken, 2);
    expect(registered.statusCode).toBe(200);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 120_000);
    const cancelled = await app.inject({
      method: "POST",
      url: `/v1/member/life/posts/${published.id}/registration/cancel`,
      headers: { authorization: `Bearer ${member.accessToken}` }
    });
    expect(cancelled.statusCode).toBe(200);
    expect(
      expectResponseData(cancelled, publicLifePostSchema, "late cancel")
        .registrationSummary
    ).toMatchObject({
      registeredCount: 0,
      myRegistrationStatus: null,
      myPartySize: null
    });
    expect(await auditRows(app, accessToken, "member_cancel")).toHaveLength(1);

    const again = await register(app, published.id, member.accessToken, 2);
    expect(again.statusCode).toBe(409);
    expect(again.json().error).toMatchObject({ code: "event_not_open" });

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
