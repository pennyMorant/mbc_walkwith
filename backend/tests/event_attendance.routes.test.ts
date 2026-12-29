import { randomUUID } from "node:crypto";
import {
  eventCheckInCodeCheckInResponseSchema,
  eventCheckInCodeSchema,
  eventRegistrationListResponseSchema,
  lifePostSchema,
  publicLifePostSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryEventRegistrationRepository } from "../src/modules/life/in_memory_event_registration.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

describe("event attendance routes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks member and QR check-in before the event window", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const member = await loginMember(app, {
      email: "early-check-in@example.com",
      displayName: "Early Check In"
    });
    const startsAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const endsAt = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        clientRequestId: randomUUID(),
        type: "fellowship",
        title: "Future Fellowship",
        body: "Check in when the fellowship begins.",
        iconName: "event",
        startsAt,
        endsAt,
        visibility: "private",
        registrationEnabled: true,
        registrationCapacity: 10,
        registrationDeadline: new Date(
          Date.now() + 4 * 60 * 60 * 1000
        ).toISOString()
      }
    });
    expect(createResponse.statusCode).toBe(200);
    const post = expectResponseData(
      createResponse,
      lifePostSchema,
      "future event create"
    );

    const publishResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${post.id}/publish`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-life-post-revision": String(post.revision)
      },
      payload: { visibility: "members" }
    });
    expect(publishResponse.statusCode).toBe(200);

    const registerResponse = await app.inject({
      method: "POST",
      url: `/v1/member/life/posts/${post.id}/register`,
      headers: { authorization: `Bearer ${member.accessToken}` },
      payload: { partySize: 1 }
    });
    expect(registerResponse.statusCode).toBe(200);

    const directCheckInResponse = await app.inject({
      method: "POST",
      url: `/v1/member/life/posts/${post.id}/registration/check-in`,
      headers: { authorization: `Bearer ${member.accessToken}` }
    });
    expect(directCheckInResponse.statusCode).toBe(409);
    expect(directCheckInResponse.json().error).toMatchObject({
      code: "check_in_not_allowed",
      evidence: { lifePostId: post.id, reason: "before_window" }
    });

    const codeResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${post.id}/check-in-code`,
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { rotate: false }
    });
    expect(codeResponse.statusCode).toBe(200);
    const code = expectResponseData(
      codeResponse,
      eventCheckInCodeSchema,
      "future event check-in code"
    );

    const qrCheckInResponse = await app.inject({
      method: "POST",
      url: "/v1/member/life/check-in-code",
      headers: { authorization: `Bearer ${member.accessToken}` },
      payload: { code: code.qrPayload }
    });
    expect(qrCheckInResponse.statusCode).toBe(409);
    expect(qrCheckInResponse.json().error).toMatchObject({
      code: "check_in_not_allowed",
      evidence: { lifePostId: post.id, reason: "before_window" }
    });

    await harness.close();
  });

  // The answer shows the check-in this request committed: an admin undo
  // committed right after it is the next state, not this answer's (the App
  // rejects a check-in answer that does not show the member checked in).
  it("answers a check-in with the check-in it committed, even when an admin undoes it at once", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const member = await loginMember(app, {
      email: "undone-check-in@example.com",
      displayName: "Undone Check In"
    });
    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        clientRequestId: randomUUID(),
        type: "fellowship",
        title: "Undone Check-In Fellowship",
        body: "An admin undoes each check-in as soon as it lands.",
        iconName: "event",
        startsAt: new Date().toISOString(),
        visibility: "private",
        registrationEnabled: true,
        registrationCapacity: 10
      }
    });
    const post = expectResponseData(
      createResponse,
      lifePostSchema,
      "undone check-in event create"
    );
    const publishResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${post.id}/publish`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-life-post-revision": String(post.revision)
      },
      payload: { visibility: "members" }
    });
    expect(publishResponse.statusCode).toBe(200);
    const registerResponse = await app.inject({
      method: "POST",
      url: `/v1/member/life/posts/${post.id}/register`,
      headers: { authorization: `Bearer ${member.accessToken}` },
      payload: { partySize: 1 }
    });
    expect(registerResponse.statusCode).toBe(200);
    const listResponse = await app.inject({
      method: "GET",
      url: `/v1/admin/life-posts/${post.id}/registrations`,
      headers: { authorization: `Bearer ${accessToken}` }
    });
    const [registration] = expectResponseData(
      listResponse,
      eventRegistrationListResponseSchema,
      "undone check-in registrations"
    ).items;
    const codeResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${post.id}/check-in-code`,
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { rotate: false }
    });
    const code = expectResponseData(
      codeResponse,
      eventCheckInCodeSchema,
      "undone check-in code"
    );

    const lock = InMemoryEventRegistrationRepository.prototype
      .withEventRegistrationLock;
    const undoRightAfterCommit = () =>
      vi
        .spyOn(
          InMemoryEventRegistrationRepository.prototype,
          "withEventRegistrationLock"
        )
        .mockImplementationOnce(async function (
          this: InMemoryEventRegistrationRepository,
          ...args: Parameters<typeof lock>
        ) {
          const committed = await lock.apply(this, args);
          const undo = await app.inject({
            method: "PATCH",
            url: `/v1/admin/life-posts/${post.id}/registrations/${registration!.id}`,
            headers: { authorization: `Bearer ${accessToken}` },
            payload: { status: "confirmed" }
          });
          expect(undo.statusCode).toBe(200);
          return committed;
        } as typeof lock);

    undoRightAfterCommit();
    const scan = await app.inject({
      method: "POST",
      url: "/v1/member/life/check-in-code",
      headers: { authorization: `Bearer ${member.accessToken}` },
      payload: { code: code.qrPayload }
    });
    const scanAnswer = expectResponseData(
      scan,
      eventCheckInCodeCheckInResponseSchema,
      "undone QR check-in"
    );
    expect(scanAnswer.registration).toMatchObject({
      id: registration!.id,
      status: "checked_in",
      checkInMethod: "onsite_qr"
    });
    expect(scanAnswer.post.registrationSummary).toMatchObject({
      registeredCount: 1,
      myRegistrationStatus: "checked_in",
      myCheckInMethod: "onsite_qr"
    });

    undoRightAfterCommit();
    const selfCheckIn = await app.inject({
      method: "POST",
      url: `/v1/member/life/posts/${post.id}/registration/check-in`,
      headers: { authorization: `Bearer ${member.accessToken}` }
    });
    expect(
      expectResponseData(selfCheckIn, publicLifePostSchema, "undone self check-in")
        .registrationSummary
    ).toMatchObject({
      registeredCount: 1,
      myRegistrationStatus: "checked_in",
      myCheckInMethod: "member_self"
    });

    const current = await app.inject({
      method: "GET",
      url: `/v1/member/life/posts/${post.id}`,
      headers: { authorization: `Bearer ${member.accessToken}` }
    });
    expect(
      expectResponseData(current, publicLifePostSchema, "after the undo")
        .registrationSummary
    ).toMatchObject({ myRegistrationStatus: "confirmed", myCheckInMethod: null });

    await harness.close();
  });
});
