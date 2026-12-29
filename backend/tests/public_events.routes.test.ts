import {
  lifePostSchema,
  publicEventListResponseSchema,
  publicEventSchema
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { markdownText } from "../src/shared/text/markdown_text.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

type Harness = Awaited<ReturnType<typeof buildTestApp>>;

async function publishEvent(
  { app }: Harness,
  accessToken: string,
  post: Record<string, unknown> = {},
  visibility: "public" | "members" = "public"
) {
  const authorization = `Bearer ${accessToken}`;
  const created = expectResponseData(
    await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: { authorization },
      payload: {
        clientRequestId: randomUUID(),
        sourceLocale: "en",
        type: "event",
        title: 'Lunch <b>& "games"</b>',
        body: "## Welcome\n\nCome to **eat** with [us](https://example.com).",
        startsAt: "2099-06-20T20:30:00.000Z",
        endsAt: "2099-06-20T22:00:00.000Z",
        location: "  Fellowship Hall ",
        ...post
      }
    }),
    lifePostSchema,
    "event"
  );
  const response = await app.inject({
    method: "POST",
    url: `/v1/admin/life-posts/${created.id}/publish`,
    headers: {
      authorization,
      "x-life-post-revision": String(created.revision)
    },
    payload: { visibility }
  });
  expect(response.statusCode).toBe(200);
  return created.id;
}

describe("public event routes", () => {
  it("serves an event's page to anyone, with nothing about who registered", async () => {
    const harness = await buildTestApp();
    const { accessToken } = await login(harness.app);
    const id = await publishEvent(harness, accessToken, {
      registrationEnabled: true,
      registrationDeadline: "2099-06-18T20:30:00.000Z"
    });

    const response = await harness.app.inject(`/v1/public/events/${id}?locale=en`);
    const event = expectResponseData(response, publicEventSchema, "event");
    expect(event).toMatchObject({
      location: "Fellowship Hall",
      summary: "Welcome Come to eat with us.",
      registrationEnabled: true,
      registrationDeadline: "2099-06-18T20:30:00.000Z"
    });
    expect(event.body).toContain("**eat**");
    expect(response.json().data).not.toHaveProperty("registrationSummary");
    expect(response.json().data).not.toHaveProperty("revision");
    await harness.close();
  });

  it("lists what is coming; a past event keeps its page", async () => {
    const harness = await buildTestApp();
    const { accessToken } = await login(harness.app);
    const later = await publishEvent(harness, accessToken, {
      startsAt: "2099-08-01T20:30:00.000Z",
      endsAt: null
    });
    const sooner = await publishEvent(harness, accessToken);
    const past = await publishEvent(harness, accessToken, {
      startsAt: "2020-06-20T20:30:00.000Z",
      endsAt: "2020-06-20T22:00:00.000Z"
    });

    const list = expectResponseData(
      await harness.app.inject("/v1/public/events?locale=en"),
      publicEventListResponseSchema,
      "events"
    );
    expect(list.items.map(({ id }) => id)).toEqual([sooner, later]);
    expect((await harness.app.inject(`/v1/public/events/${past}`)).statusCode).toBe(200);
    await harness.close();
  });

  it("shows neither members' events, drafts nor other posts", async () => {
    const harness = await buildTestApp();
    const { accessToken } = await login(harness.app);
    const members = await publishEvent(harness, accessToken, {}, "members");
    const notice = await publishEvent(harness, accessToken, { type: "announcement" });

    for (const id of [members, notice, randomUUID(), "none"]) {
      expect((await harness.app.inject(`/v1/public/events/${id}`)).statusCode, id).toBe(404);
      const tags = await harness.app.inject(`/v1/public/events/${id}/share-tags`);
      expect([tags.statusCode, tags.body], id).toEqual([200, ""]);
    }
    await harness.close();
  });

  it("gives message apps the event's escaped title, time, place and address", async () => {
    const harness = await buildTestApp();
    const { accessToken } = await login(harness.app);
    const id = await publishEvent(harness, accessToken);

    const response = await harness.app.inject(`/v1/public/events/${id}/share-tags`);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.body).toContain(
      '<meta property="og:title" content="Lunch &lt;b&gt;&amp; &quot;games&quot;&lt;/b&gt;" />'
    );
    expect(response.body).not.toContain("<b>");
    expect(response.body).toMatch(/og:description" content="[^"]*June 20, 2099[^"]*Fellowship Hall/);
    expect(response.body).toMatch(new RegExp(`og:url" content="https?://[^"]+/events/${id}"`));
    expect(response.body).toContain("&lt;/b&gt; · Example Church</title>");
    // It has no picture; the website adds its own.
    expect(response.body).not.toContain("og:image");
    await harness.close();
  });
});

describe("markdownText", () => {
  it("keeps the words and drops the marks", () => {
    expect(markdownText("# Title\n- one\n- *two*\n> `three` 2 * 3 * 4")).toBe(
      "Title\none\ntwo\nthree 2 * 3 * 4"
    );
  });
});
