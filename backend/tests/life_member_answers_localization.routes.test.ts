import {
  eventCheckInCodeCheckInResponseSchema,
  eventCheckInCodeSchema,
  lifePostSchema,
  publicLifePostSchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

/**
 * The App keeps the post a member's action answers with in place of the one
 * it shows, so every member answer comes in the request's content locale,
 * as the post's read does: never the source text after a tap.
 */
describe("member Life answers", () => {
  it("come in the request's content locale", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    try {
      const { accessToken } = await login(app);
      const member = await loginMember(app, {
        email: "localized-answers-member@example.com",
        displayName: "Localized Answers Member"
      });
      const postId = await publishTranslatedEvent(app, accessToken);
      const headers = {
        authorization: `Bearer ${member.accessToken}`,
        "accept-language": "es-MX"
      };
      const answers: Array<[string, unknown]> = [];
      const send = async (
        name: string,
        method: "POST" | "PATCH",
        url: string,
        payload?: object
      ) => {
        const response = await app.inject({ method, url, headers, payload });
        expect(response.statusCode, name).toBe(200);
        answers.push([name, response.json().data]);
      };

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
    } finally {
      await harness.close();
    }
  });
});

async function publishTranslatedEvent(app: TestApp, accessToken: string) {
  const admin = { authorization: `Bearer ${accessToken}` };
  const created = expectResponseData(
    await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: admin,
      payload: {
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
  return created.id;
}
