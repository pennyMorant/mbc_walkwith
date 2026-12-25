import { randomUUID } from "node:crypto";
import {
  eventCheckInCodeCheckInResponseSchema,
  eventCheckInCodeSchema,
  lifePostSchema,
  publicLifePostListResponseSchema,
  publicLifePostSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryEventRegistrationRepository } from "../src/modules/life/in_memory_event_registration.repository.js";
import { LifePostService } from "../src/modules/life/life-post.service.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

/**
 * The App keeps the post a member's action answers with in place of the one
 * it shows, so every member answer comes in the request's content locale,
 * as the post's read does: never the source text after a tap. The service
 * translates each post with the revision it read; no route reads the post
 * again (`LifePostService.getById`, the admin view) to find its revision.
 */
describe("member Life answers", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("come in the request's content locale", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    try {
      const { accessToken } = await login(app);
      const member = await loginMember(app, {
        email: "localized-answers-member@example.com",
        displayName: "Localized Answers Member"
      });
      const { postId } = await publishTranslatedEvent(app, accessToken);
      const headers = {
        authorization: `Bearer ${member.accessToken}`,
        "accept-language": "es-MX"
      };
      const adminReads = vi.spyOn(LifePostService.prototype, "getById");
      const answers: Array<[string, unknown]> = [];
      const send = async (
        name: string,
        method: "GET" | "POST" | "PATCH",
        url: string,
        payload?: object
      ) => {
        const response = await app.inject({
          method,
          url,
          headers,
          ...(payload ? { payload } : {})
        });
        expect(response.statusCode, name).toBe(200);
        answers.push([name, response.json().data]);
      };

      await send("detail", "GET", `/v1/member/life/posts/${postId}`);
      await send("public detail", "GET", `/v1/life/posts/${postId}`);
      await send("read", "POST", `/v1/member/life/posts/${postId}/read`);
      await send("register", "POST", `/v1/member/life/posts/${postId}/register`, {
        partySize: 1
      });
      await send("update", "PATCH", `/v1/member/life/posts/${postId}/registration`, {
        partySize: 2
      });
      await send(
        "cancel",
        "POST",
        `/v1/member/life/posts/${postId}/registration/cancel`
      );
      await send("register again", "POST", `/v1/member/life/posts/${postId}/register`, {
        partySize: 1
      });
      await send(
        "self check-in",
        "POST",
        `/v1/member/life/posts/${postId}/registration/check-in`
      );

      for (const [name, data] of answers) {
        const post = publicLifePostSchema.parse(data);
        expect({ name, title: post.title }).toEqual({
          name,
          title: "Comida de la iglesia"
        });
      }

      const code = expectResponseData(
        await app.inject({
          method: "POST",
          url: `/v1/admin/life-posts/${postId}/check-in-code`,
          headers: { authorization: `Bearer ${accessToken}` },
          payload: { rotate: false }
        }),
        eventCheckInCodeSchema,
        "check-in code"
      );
      const scan = expectResponseData(
        await app.inject({
          method: "POST",
          url: "/v1/member/life/check-in-code",
          headers,
          payload: { code: code.qrPayload }
        }),
        eventCheckInCodeCheckInResponseSchema,
        "QR check-in"
      );
      expect(scan.post.title).toBe("Comida de la iglesia");
      const list = await app.inject({
        method: "GET",
        url: "/v1/member/life/posts",
        headers
      });
      expect(
        publicLifePostListResponseSchema
          .parse(list.json().data)
          .items.find((post) => post.id === postId)?.title
      ).toBe("Comida de la iglesia");
      expect(adminReads).not.toHaveBeenCalled();
    } finally {
      await harness.close();
    }
  });

  // The answer shows the post the intent was checked against. An admin edit
  // committed right after it is a newer revision, which has no translation
  // yet: the answer keeps the translation of the revision it shows.
  it("are translated with the revision the answer was built from", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    try {
      const { accessToken } = await login(app);
      const member = await loginMember(app, {
        email: "answer-revision-member@example.com",
        displayName: "Answer Revision Member"
      });
      const { postId, revision } = await publishTranslatedEvent(
        app,
        accessToken
      );
      const lock =
        InMemoryEventRegistrationRepository.prototype.withEventRegistrationLock;
      vi.spyOn(
        InMemoryEventRegistrationRepository.prototype,
        "withEventRegistrationLock"
      ).mockImplementationOnce(async function (
        this: InMemoryEventRegistrationRepository,
        ...args: Parameters<typeof lock>
      ) {
        const committed = await lock.apply(this, args);
        const edited = await app.inject({
          method: "PATCH",
          url: `/v1/admin/life-posts/${postId}`,
          headers: {
            authorization: `Bearer ${accessToken}`,
            "x-life-post-revision": String(revision)
          },
          payload: { title: "Church Lunch on the Lawn" }
        });
        expect(edited.statusCode).toBe(200);
        return committed;
      } as typeof lock);

      const answer = await app.inject({
        method: "POST",
        url: `/v1/member/life/posts/${postId}/register`,
        headers: {
          authorization: `Bearer ${member.accessToken}`,
          "accept-language": "es-MX"
        },
        payload: { partySize: 1 }
      });
      expect(
        expectResponseData(answer, publicLifePostSchema, "register answer")
          .title
      ).toBe("Comida de la iglesia");
    } finally {
      await harness.close();
    }
  });
});

/**
 * The Sunday hero reads the week's bulletin from its own route, so it comes
 * in the request's content locale like every other Life read: a field the
 * translation leaves out, and a language the App does not translate, show
 * the source text.
 */
describe("latest Life bulletin", () => {
  it.each([
    { reader: "guest", url: "/v1/life/bulletin/latest", asMember: false },
    { reader: "member", url: "/v1/member/life/bulletin/latest", asMember: true }
  ])(
    "comes to a $reader in the request's content locale",
    async ({ reader, url, asMember }) => {
      const harness = await buildTestApp();
      const { app } = harness;
      try {
        const { accessToken } = await login(app);
        const member = await loginMember(app, {
          email: `localized-bulletin-${reader}@example.com`,
          displayName: "Localized Bulletin Member"
        });
        const admin = { authorization: `Bearer ${accessToken}` };
        const created = expectResponseData(
          await app.inject({
            method: "POST",
            url: "/v1/admin/life-posts",
            headers: admin,
            payload: {
              clientRequestId: randomUUID(),
              type: "weekly_bulletin",
              title: "Sunday Bulletin",
              body: "Order of service.",
              iconName: "bulletin",
              startsAt: "2031-03-02T17:00:00.000Z",
              visibility: "private"
            }
          }),
          lifePostSchema,
          "bulletin create"
        );
        const published = expectResponseData(
          await app.inject({
            method: "POST",
            url: `/v1/admin/life-posts/${created.id}/publish`,
            headers: {
              ...admin,
              "x-life-post-revision": String(created.revision)
            },
            payload: { visibility: "public" }
          }),
          lifePostSchema,
          "bulletin publish"
        );
        // Only the title is translated.
        const translated = await app.inject({
          method: "PUT",
          url: `/v1/admin/content-localizations/life_post/${created.id}/es`,
          headers: admin,
          payload: {
            sourceVersion: published.revision,
            fields: { title: "Boletín del domingo" }
          }
        });
        expect(translated.statusCode).toBe(200);

        const latest = async (language: string) => {
          const response = await app.inject({
            method: "GET",
            url: `${url}?from=2031-03-02T00:00:00.000Z&to=2031-03-09T00:00:00.000Z`,
            headers: {
              "accept-language": language,
              ...(asMember
                ? { authorization: `Bearer ${member.accessToken}` }
                : {})
            }
          });
          const bulletin = expectResponseData(
            response,
            publicLifePostSchema,
            `${reader} bulletin in ${language}`
          );
          return { id: bulletin.id, title: bulletin.title, body: bulletin.body };
        };

        expect(await latest("es-MX")).toEqual({
          id: created.id,
          title: "Boletín del domingo",
          body: "Order of service."
        });
        expect(await latest("ko-KR")).toEqual({
          id: created.id,
          title: "Sunday Bulletin",
          body: "Order of service."
        });
      } finally {
        await harness.close();
      }
    }
  );
});

async function publishTranslatedEvent(app: TestApp, accessToken: string) {
  const admin = { authorization: `Bearer ${accessToken}` };
  const created = expectResponseData(
    await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: admin,
      payload: {
        clientRequestId: randomUUID(),
        type: "fellowship",
        title: "Church Lunch",
        body: "Join us after service.",
        iconName: "event",
        startsAt: new Date().toISOString(),
        visibility: "private",
        registrationEnabled: true,
        registrationCapacity: 10,
        registrationMaxPartySize: 3
      }
    }),
    lifePostSchema,
    "event create"
  );
  const published = expectResponseData(
    await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${created.id}/publish`,
      headers: { ...admin, "x-life-post-revision": String(created.revision) },
      payload: { visibility: "public" }
    }),
    lifePostSchema,
    "event publish"
  );
  const translated = await app.inject({
    method: "PUT",
    url: `/v1/admin/content-localizations/life_post/${created.id}/es`,
    headers: admin,
    payload: {
      sourceVersion: published.revision,
      fields: {
        title: "Comida de la iglesia",
        body: "Acompáñenos después del servicio."
      }
    }
  });
  expect(translated.statusCode).toBe(200);
  return { postId: created.id, revision: published.revision };
}
