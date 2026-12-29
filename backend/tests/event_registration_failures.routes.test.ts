import { lifePostSchema, publicLifePostSchema } from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryEventRegistrationRepository } from "../src/modules/life/in_memory_event_registration.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

describe("event registration failure routes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns event_not_open when event registration is closed", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const member = await loginMember(app, {
      email: "closed-event-member@example.com",
      displayName: "Closed Event Member"
    });

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        clientRequestId: randomUUID(),
        type: "fellowship",
        title: "Closed Registration Event",
        body: "Registration deadline has already passed.",
        iconName: "event",
        startsAt: "2030-08-01T18:00:00.000Z",
        visibility: "private",
        registrationEnabled: true,
        registrationCapacity: 10,
        registrationDeadline: "2000-01-01T00:00:00.000Z"
      }
    });
    expect(createResponse.statusCode).toBe(200);
    const createdPost = expectResponseData(
      createResponse,
      lifePostSchema,
      "closed event create"
    );
    const postId = createdPost.id;

    const publishResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${postId}/publish`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-life-post-revision": String(createdPost.revision)
      },
      payload: {
        visibility: "members"
      }
    });
    expect(publishResponse.statusCode).toBe(200);
    expectResponseData(publishResponse, lifePostSchema, "closed event publish");

    const registerResponse = await app.inject({
      method: "POST",
      url: `/v1/member/life/posts/${postId}/register`,
      headers: {
        authorization: `Bearer ${member.accessToken}`
      },
      payload: {
        partySize: 1
      }
    });

    expect(registerResponse.statusCode).toBe(409);
    expect(registerResponse.json().error).toMatchObject({
      code: "event_not_open",
      category: "state_conflict",
      sourceLayer: "domain",
      recoverable: true,
      retryable: false,
      evidence: { lifePostId: postId },
      nextAction: "refresh"
    });

    await harness.close();
  });

  it("blocks member registration cancellation for hidden events", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const member = await loginMember(app, {
      email: "hidden-event-member@example.com",
      displayName: "Hidden Event Member"
    });

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        clientRequestId: randomUUID(),
        type: "fellowship",
        title: "Hidden Event",
        body: "Visible at first, then hidden.",
        iconName: "event",
        startsAt: "2030-07-01T18:00:00.000Z",
        visibility: "private",
        registrationEnabled: true,
        registrationCapacity: 10
      }
    });
    expect(createResponse.statusCode).toBe(200);
    const createdPost = expectResponseData(
      createResponse,
      lifePostSchema,
      "hidden event create"
    );
    const postId = createdPost.id;

    const publishResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${postId}/publish`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-life-post-revision": String(createdPost.revision)
      },
      payload: {
        visibility: "members"
      }
    });
    expect(publishResponse.statusCode).toBe(200);
    const publishedPost = expectResponseData(
      publishResponse,
      lifePostSchema,
      "hidden event publish"
    );

    const registerResponse = await app.inject({
      method: "POST",
      url: `/v1/member/life/posts/${postId}/register`,
      headers: {
        authorization: `Bearer ${member.accessToken}`
      },
      payload: {
        partySize: 1
      }
    });
    expect(registerResponse.statusCode).toBe(200);
    const registered = expectResponseData(
      registerResponse,
      publicLifePostSchema,
      "hidden event register"
    );
    expect(registered.registrationSummary).toMatchObject({
      myRegistrationStatus: "confirmed"
    });

    const hideResponse = await app.inject({
      method: "PATCH",
      url: `/v1/admin/life-posts/${postId}`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-life-post-revision": String(publishedPost.revision)
      },
      payload: {
        visibility: "private"
      }
    });
    expect(hideResponse.statusCode).toBe(200);
    const hidden = expectResponseData(
      hideResponse,
      lifePostSchema,
      "hidden event private patch"
    );
    expect(hidden).toMatchObject({
      status: "published",
      visibility: "private"
    });

    const cancelResponse = await app.inject({
      method: "POST",
      url: `/v1/member/life/posts/${postId}/registration/cancel`,
      headers: {
        authorization: `Bearer ${member.accessToken}`
      }
    });
    expect(cancelResponse.statusCode).toBe(404);
    expect(cancelResponse.json().error).toMatchObject({
      code: "event_not_found",
      category: "not_found",
      sourceLayer: "feature",
      recoverable: true,
      retryable: false,
      nextAction: "refresh",
      evidence: {
        lifePostId: postId
      }
    });

    await harness.close();
  });

  // The answer shows the change this intent committed. An admin hiding the
  // post right after the commit is the next state, seen on the next read: the
  // answer is never `data: null`, which the App would report as the
  // member's committed change having failed.
  it("answers register, update and cancel with the committed change when the post is hidden right after", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const member = await loginMember(app, {
      email: "hidden-after-commit@example.com",
      displayName: "Hidden After Commit"
    });
    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        clientRequestId: randomUUID(),
        type: "fellowship",
        title: "Hidden After Commit",
        body: "An admin hides the event as each member change lands.",
        iconName: "event",
        startsAt: "2030-07-01T18:00:00.000Z",
        visibility: "private",
        registrationEnabled: true,
        registrationCapacity: 10,
        registrationMaxPartySize: 3
      }
    });
    const created = expectResponseData(
      createResponse,
      lifePostSchema,
      "hidden after commit create"
    );
    const postId = created.id;
    const publishResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${postId}/publish`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-life-post-revision": String(created.revision)
      },
      payload: { visibility: "members" }
    });
    let revision = expectResponseData(
      publishResponse,
      lifePostSchema,
      "hidden after commit publish"
    ).revision;
    const setVisibility = async (visibility: "members" | "private") => {
      const response = await app.inject({
        method: "PATCH",
        url: `/v1/admin/life-posts/${postId}`,
        headers: {
          authorization: `Bearer ${accessToken}`,
          "x-life-post-revision": String(revision)
        },
        payload: { visibility }
      });
      revision = expectResponseData(
        response,
        lifePostSchema,
        `hidden after commit ${visibility}`
      ).revision;
    };
    const lock = InMemoryEventRegistrationRepository.prototype
      .withEventRegistrationLock;
    const hideRightAfterCommit = () =>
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
          await setVisibility("private");
          return committed;
        } as typeof lock);
    const memberHeaders = { authorization: `Bearer ${member.accessToken}` };
    const intents = [
      {
        intent: "register",
        send: () =>
          app.inject({
            method: "POST",
            url: `/v1/member/life/posts/${postId}/register`,
            headers: memberHeaders,
            payload: { partySize: 2 }
          }),
        summary: {
          registeredCount: 2,
          myRegistrationStatus: "confirmed",
          myPartySize: 2
        }
      },
      {
        intent: "update",
        send: () =>
          app.inject({
            method: "PATCH",
            url: `/v1/member/life/posts/${postId}/registration`,
            headers: memberHeaders,
            payload: { partySize: 3 }
          }),
        summary: {
          registeredCount: 3,
          myRegistrationStatus: "confirmed",
          myPartySize: 3
        }
      },
      {
        intent: "cancel",
        send: () =>
          app.inject({
            method: "POST",
            url: `/v1/member/life/posts/${postId}/registration/cancel`,
            headers: memberHeaders
          }),
        summary: {
          registeredCount: 0,
          myRegistrationStatus: null,
          myPartySize: null
        }
      }
    ];

    for (const { intent, send, summary } of intents) {
      hideRightAfterCommit();
      const answer = await send();
      expect(
        expectResponseData(answer, publicLifePostSchema, `${intent} answer`)
          .registrationSummary,
        intent
      ).toMatchObject(summary);
      const next = await app.inject({
        method: "GET",
        url: `/v1/member/life/posts/${postId}`,
        headers: memberHeaders
      });
      expect(next.statusCode, `${intent} next read`).toBe(404);
      await setVisibility("members");
    }

    await harness.close();
  });

  // A member picks a party size from the sizes the post they see allows, so
  // a party over the maximum means that post is out of date: they reload it.
  // An admin typed the size and reviews it.
  it("refuses a party over the maximum with refresh for a member and review_request for an admin", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const member = await loginMember(app, {
      email: "party-size-member@example.com",
      displayName: "Party Size Member"
    });
    const admin = { authorization: `Bearer ${accessToken}` };
    const created = expectResponseData(
      await app.inject({
        method: "POST",
        url: "/v1/admin/life-posts",
        headers: admin,
        payload: {
          clientRequestId: randomUUID(),
          type: "fellowship",
          title: "Party Size Event",
          body: "At most two people per registration.",
          iconName: "event",
          startsAt: "2030-09-01T18:00:00.000Z",
          visibility: "private",
          registrationEnabled: true,
          registrationCapacity: 10,
          registrationMaxPartySize: 2
        }
      }),
      lifePostSchema,
      "party size event create"
    );
    const postId = created.id;
    const published = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${postId}/publish`,
      headers: { ...admin, "x-life-post-revision": String(created.revision) },
      payload: { visibility: "members" }
    });
    expect(published.statusCode).toBe(200);
    const memberHeaders = { authorization: `Bearer ${member.accessToken}` };
    const refusal = (nextAction: string) => ({
      code: "event_party_size_invalid",
      category: "validation_error",
      evidence: { lifePostId: postId, maxPartySize: 2 },
      nextAction
    });

    const register = await app.inject({
      method: "POST",
      url: `/v1/member/life/posts/${postId}/register`,
      headers: memberHeaders,
      payload: { partySize: 3 }
    });
    expect(register.statusCode).toBe(400);
    expect(register.json().error).toMatchObject(refusal("refresh"));

    const registered = await app.inject({
      method: "POST",
      url: `/v1/member/life/posts/${postId}/register`,
      headers: memberHeaders,
      payload: { partySize: 1 }
    });
    expect(registered.statusCode).toBe(200);
    const update = await app.inject({
      method: "PATCH",
      url: `/v1/member/life/posts/${postId}/registration`,
      headers: memberHeaders,
      payload: { partySize: 3 }
    });
    expect(update.statusCode).toBe(400);
    expect(update.json().error).toMatchObject(refusal("refresh"));

    const adminCreate = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${postId}/registrations`,
      headers: admin,
      payload: {
        clientRequestId: randomUUID(),
        attendeeName: "Walk-in Guest",
        partySize: 3
      }
    });
    expect(adminCreate.statusCode).toBe(400);
    expect(adminCreate.json().error).toMatchObject(refusal("review_request"));

    await harness.close();
  });
});
