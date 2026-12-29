import {
  adminLoginResponseSchema,
  eventRecapResponseSchema,
  lifeImageUploadResponseSchema,
  lifePostSchema,
  mediaAssetUsageListResponseSchema,
  publicEventRecapListResponseSchema,
  publicEventSchema,
  youtubeVideoId
} from "@mbc/api-contracts";
import { eq, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";

import { createManagedDb } from "../src/shared/db/client.js";
import { adminUsers } from "../src/shared/db/schema/admin.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { publicPosts } from "../src/shared/db/schema/life.js";
import {
  mediaAssets,
  mediaObjectCleanupTasks
} from "../src/shared/db/schema/media.js";
import { expectResponseData } from "./contract_assertions.js";
import { auditRowsFor } from "./client_request_test_helpers.js";
import { buildTestApp, login, testConfig } from "./route_test_harness.js";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);
/** Takes out what a test wrote: only this file has recaps. */
async function cleanUpDatabase() {
  const { db, close } = createManagedDb(databaseUrl!);
  await db.delete(publicPosts).where(eq(publicPosts.title, title));
  const photos = await db
    .delete(mediaAssets)
    .where(eq(mediaAssets.originalFileName, photoName))
    .returning({ id: mediaAssets.id });
  await db.delete(mediaObjectCleanupTasks).where(
    inArray(
      mediaObjectCleanupTasks.mediaAssetId,
      photos.map((photo) => photo.id)
    )
  );
  await db.delete(auditLogs).where(eq(auditLogs.resourceType, "event_recap"));
  await db
    .delete(adminUsers)
    .where(inArray(adminUsers.email, [editorEmail, testConfig.devAdminEmail]));
  await close();
}

const title = "Synthetic harvest lunch";
const photoName = "synthetic-recap-photo.png";
const editorEmail = "recap-editor@example.com";
const video = "https://youtu.be/abcdefghijk?t=3";

const databaseUrl = process.env.TEST_DATABASE_URL;

// The same requests, answered from memory and from Postgres.
describe.each(databaseUrl ? ["memory", "Postgres"] : ["memory"])("event recaps in %s", (store) => {
  const closers: (() => Promise<unknown>)[] = [];
  afterEach(async () => {
    for (const close of closers.splice(0)) await close();
  });

  async function setup() {
    const inPostgres = store === "Postgres";
    const { app, close } = await buildTestApp(
      inPostgres
        ? { useMockData: false, databaseUrl, adminAuthRateLimitPerIp: 1_000_000 }
        : {}
    );
    closers.push(close);
    if (inPostgres) closers.unshift(cleanUpDatabase);
    const { accessToken } = await login(app);
    const call = (
      method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
      url: string,
      payload?: object,
      { token = accessToken, headers = {} } = {}
    ) =>
      app.inject({
        method,
        url,
        headers: { authorization: `Bearer ${token}`, ...headers },
        ...(payload ? { payload } : {})
      });
    const recapUrl = (postId: string) => `/v1/admin/life-posts/${postId}/recap`;
    return {
      app,
      accessToken,
      call,
      recapUrl,
      async event(
        post: Record<string, unknown> = {},
        visibility: "public" | "members" = "public"
      ) {
        const created = expectResponseData(
          await call("POST", "/v1/admin/life-posts", {
            clientRequestId: randomUUID(),
            sourceLocale: "en",
            type: "event",
            title,
            body: "Come and eat.",
            startsAt: "2024-06-20T20:30:00.000Z",
            ...post
          }),
          lifePostSchema,
          "event"
        );
        const published = await call(
          "POST",
          `/v1/admin/life-posts/${created.id}/publish`,
          { visibility },
          { headers: { "x-life-post-revision": String(created.revision) } }
        );
        expect(published.statusCode).toBe(200);
        return created.id;
      },
      async photo() {
        const response = await app.inject({
          method: "POST",
          url: `/v1/admin/life-posts/images?previewBytes=${png.length}&clientRequestId=${randomUUID()}`,
          headers: {
            authorization: `Bearer ${accessToken}`,
            "content-type": "image/png",
            "x-file-name": photoName
          },
          payload: Buffer.concat([png, png])
        });
        return expectResponseData(response, lifeImageUploadResponseSchema, "photo")
          .mediaId;
      },
      save: (postId: string, recap: object, token?: string) =>
        call(
          "PUT",
          recapUrl(postId),
          { expectedRevision: 0, sourceLocale: "en", ...recap },
          token ? { token } : {}
        ),
      publish: (postId: string, body: object) =>
        call("POST", `${recapUrl(postId)}/publish`, body),
      page: async (postId: string, locale = "en") =>
        expectResponseData(
          await app.inject(`/v1/public/events/${postId}?locale=${locale}`),
          publicEventSchema,
          "event page"
        ),
      list: async (query = "") =>
        expectResponseData(
          await app.inject(`/v1/public/event-recaps?locale=en${query}`),
          publicEventRecapListResponseSchema,
          "recaps"
        ),
      async editor() {
        await call("POST", "/v1/admin/users", {
          email: editorEmail,
          name: "Recap editor",
          role: "content_editor",
          password: "EditorPass123!"
        });
        return expectResponseData(
          await app.inject({
            method: "POST",
            url: "/v1/admin/auth/login",
            payload: {
              email: editorEmail,
              password: "EditorPass123!"
            }
          }),
          adminLoginResponseSchema,
          "editor login"
        ).accessToken;
      }
    };
  }

  const recapOf = (response: Parameters<typeof expectResponseData>[0]) =>
    expectResponseData(response, eventRecapResponseSchema, "recap").recap!;

  it("shows nothing until published, then the whole recap on the event's page", async () => {
    const t = await setup();
    const postId = await t.event();
    expect(
      expectResponseData(
        await t.call("GET", t.recapUrl(postId)),
        eventRecapResponseSchema,
        "no recap"
      ).recap
    ).toBeNull();
    const [first, second] = [await t.photo(), await t.photo()];
    const saved = recapOf(
      await t.save(postId, {
        body: "We **ate** together.",
        videoUrl: video,
        albumUrl: "https://photos.example.com/album",
        photos: [{ mediaId: first, caption: " Lunch " }, { mediaId: second }],
        coverMediaId: second
      })
    );
    expect(saved).toMatchObject({ revision: 1, status: "draft" });
    expect((await t.page(postId)).recap).toBeNull();
    expect((await t.list()).items).toEqual([]);

    const unconfirmed = await t.publish(postId, { expectedRevision: 1 });
    expect(unconfirmed.json().error.code).toBe(
      "event_recap_photo_consent_required"
    );
    const published = recapOf(
      await t.publish(postId, {
        expectedRevision: 1,
        photoConsentConfirmed: true
      })
    );
    expect(published).toMatchObject({ revision: 2, status: "published" });

    const { recap } = await t.page(postId);
    expect(recap).toMatchObject({
      body: "We **ate** together.",
      summary: "We ate together.",
      youtubeVideoId: "abcdefghijk",
      albumUrl: "https://photos.example.com/album"
    });
    expect(recap!.photos.map(({ id, caption }) => [id, caption])).toEqual([
      [first, "Lunch"],
      [second, ""]
    ]);
    expect(recap!.photos[0]!.previewUrl).toContain("size=preview");
    expect(recap!.coverUrl).toBe(recap!.photos[1]!.url);
    expect(await t.list()).toMatchObject({
      items: [
        {
          id: postId,
          title: title,
          summary: "We ate together.",
          happenedAt: "2024-06-20T20:30:00.000Z",
          photoCount: 2,
          imageUrl: recap!.photos[1]!.previewUrl
        }
      ],
      nextCursor: null
    });
    const tags = await t.app.inject(`/v1/public/events/${postId}/share-tags`);
    expect(tags.body).toContain(`content="We ate together."`);
    expect(tags.body).toContain(second);

    const withdrawn = await t.call("POST", `${t.recapUrl(postId)}/unpublish`, {
      expectedRevision: 2
    });
    expect(recapOf(withdrawn)).toMatchObject({ status: "draft", photos: [{}, {}] });
    expect((await t.page(postId)).recap).toBeNull();
    for (const action of ["save", "publish", "unpublish"]) {
      expect(
        await auditRowsFor(t.app, t.accessToken, `event_recap.${action}`, "event_recap")
      ).toHaveLength(1);
    }
  });

  it("never shows a restricted photo, and tells the library where it is used", async () => {
    const t = await setup();
    const postId = await t.event();
    const [first, second] = [await t.photo(), await t.photo()];
    const photos = [{ mediaId: first }, { mediaId: second }];
    await t.save(postId, { body: "Text.", photos, coverMediaId: first });
    await t.publish(postId, { expectedRevision: 1, photoConsentConfirmed: true });
    expect(
      expectResponseData(
        await t.call("GET", `/v1/admin/media/${first}/usages`),
        mediaAssetUsageListResponseSchema,
        "usages"
      ).items
    ).toEqual([
      {
        source: "life_post",
        sourceId: postId,
        sourceLabel: title,
        slot: "event_recap_photo"
      }
    ]);

    await t.call("PATCH", `/v1/admin/media/${first}`, {
      consentStatus: "restricted"
    });
    const { recap } = await t.page(postId);
    expect(recap!.photos.map((photo) => photo.id)).toEqual([second]);
    expect(recap!.coverUrl).toBe(recap!.photos[0]!.url);
    expect((await t.list()).items[0]).toMatchObject({ photoCount: 1 });

    // The editor still sees it is there, and can save around it.
    const edited = recapOf(
      await t.save(postId, { expectedRevision: 2, body: "New text.", photos })
    );
    expect(edited.photos[0]).toMatchObject({ mediaId: first, url: null });
    // Another recap cannot take it.
    const other = await t.save(await t.event(), { photos: [{ mediaId: first }] });
    expect(other.statusCode).toBe(409);
  });

  it("keeps to those who may publish what the website shows", async () => {
    const t = await setup();
    const postId = await t.event();
    const editor = await t.editor();
    expect((await t.save(postId, { body: "Draft." }, editor)).statusCode).toBe(200);
    const denied = await t.call(
      "POST",
      `${t.recapUrl(postId)}/publish`,
      { expectedRevision: 1 },
      { token: editor }
    );
    expect(denied.statusCode).toBe(403);
    // Without photos there is nobody to ask.
    expect((await t.publish(postId, { expectedRevision: 1 })).statusCode).toBe(200);
    const edit = { expectedRevision: 2, body: "Changed." };
    expect((await t.save(postId, edit, editor)).json().error.code).toBe(
      "event_recap_publish_permission_denied"
    );
    expect(
      (await t.save(postId, { ...edit, body: " " })).json().error.code
    ).toBe("event_recap_text_missing");
    const photos = [{ mediaId: await t.photo() }];
    expect((await t.save(postId, { ...edit, photos })).json().error.code).toBe(
      "event_recap_photo_consent_required"
    );
    const added = await t.save(postId, {
      ...edit,
      photos,
      photoConsentConfirmed: true
    });
    expect(recapOf(added)).toMatchObject({ revision: 3, status: "published" });
    expect((await t.save(postId, edit)).json().error.code).toBe(
      "event_recap_state_changed"
    );
  });

  it("belongs to events, and shows those of public events that have started", async () => {
    const t = await setup();
    const publishedRecap = async (...event: Parameters<typeof t.event>) => {
      const postId = await t.event(...event);
      await t.save(postId, { body: "Text." });
      expect((await t.publish(postId, { expectedRevision: 1 })).statusCode).toBe(200);
      return postId;
    };
    const older = await publishedRecap({ startsAt: "2023-05-01T18:00:00.000Z" });
    const newer = await publishedRecap();
    const undated = await publishedRecap({ startsAt: null });
    const members = await publishedRecap({}, "members");
    await publishedRecap({ startsAt: "2099-01-01T18:00:00.000Z" });

    const first = await t.list("&limit=2");
    expect(first.items.map((item) => item.id)).toEqual([undated, newer]);
    const second = await t.list(`&limit=2&cursor=${first.nextCursor}`);
    expect(second.items.map((item) => item.id)).toEqual([older]);
    expect(second.nextCursor).toBeNull();
    expect(
      (await t.app.inject(`/v1/public/events/${members}`)).statusCode
    ).toBe(404);

    const notice = await t.event({ type: "announcement" });
    expect((await t.save(notice, { body: "Text." })).json().error.code).toBe(
      "event_recap_not_an_event"
    );
    expect((await t.save(randomUUID(), { body: "Text." })).statusCode).toBe(404);
  });

  it("translates the text, until the text changes", async () => {
    const t = await setup();
    const postId = await t.event();
    const recap = recapOf(await t.save(postId, { body: "Text." }));
    const translate = (sourceVersion: number) =>
      t.call("PUT", `/v1/admin/content-localizations/event_recap/${recap.id}/es`, {
        sourceVersion,
        fields: { body: "Texto." }
      });
    expect((await translate(recap.textVersion)).statusCode).toBe(200);
    const photos = [{ mediaId: await t.photo() }];
    await t.save(postId, { expectedRevision: 1, body: "Text.", photos });
    await t.publish(postId, { expectedRevision: 2, photoConsentConfirmed: true });
    expect((await t.page(postId, "es")).recap!.body).toBe("Texto.");
    expect((await t.page(postId, "en")).recap!.body).toBe("Text.");

    await t.save(postId, { expectedRevision: 3, body: "Other text.", photos });
    expect((await t.page(postId, "es")).recap!.body).toBe("Other text.");
    expect((await translate(recap.textVersion)).statusCode).toBe(409);
  });

  it("applies one of two saves made at once, and goes with its event", async () => {
    const t = await setup();
    const postId = await t.event();
    const results = await Promise.all([
      t.save(postId, { body: "One." }),
      t.save(postId, { body: "Two." })
    ]);
    expect(results.map((result) => result.statusCode).sort()).toEqual([200, 409]);
    const post = expectResponseData(
      await t.call("GET", `/v1/admin/life-posts/${postId}`),
      lifePostSchema,
      "event"
    );
    const deleted = await t.call(
      "DELETE",
      `/v1/admin/life-posts/${postId}`,
      undefined,
      { headers: { "x-life-post-revision": String(post.revision) } }
    );
    expect(deleted.statusCode).toBe(200);
    expect((await t.call("GET", t.recapUrl(postId))).statusCode).toBe(404);
  });

  it("refuses links and photos it cannot show", async () => {
    const t = await setup();
    const postId = await t.event();
    const mediaId = await t.photo();
    const unknown = await t.save(postId, { photos: [{ mediaId: randomUUID() }] });
    expect(unknown.statusCode).toBe(409);
    for (const recap of [
      { videoUrl: "https://example.com/watch?v=abcdefghijk" },
      { albumUrl: "http://photos.example.com" },
      { albumUrl: "javascript:alert(1)" },
      { photos: [{ mediaId }, { mediaId }] },
      { coverMediaId: mediaId },
      { photos: Array.from({ length: 61 }, () => ({ mediaId: randomUUID() })) }
    ]) {
      const response = await t.save(postId, recap);
      expect(response.statusCode, JSON.stringify(recap).slice(0, 80)).toBe(400);
    }
  });
});

it("reads the video of every kind of YouTube link", () => {
  const id = "abc-_efghij";
  const site = "https://www.youtube.com";
  const bareSite = "https://youtube.com";
  for (const link of [
    `${site}/watch?v=${id}&t=10s`,
    `https://m.youtube.com/watch?feature=share&v=${id}`,
    `https://youtu.be/${id}?si=x`,
    `${bareSite}/live/${id}`,
    `${site}/shorts/${id}`,
    `${site}/embed/${id}`
  ]) {
    expect(youtubeVideoId(link), link).toBe(id);
  }
  for (const link of [
    "",
    "youtube",
    `https://youtube.com.example.com/watch?v=${id}`,
    `${site}/watch?v=short`,
    `${site}/playlist?list=${id}`,
    `ftp://youtu.be/${id}`
  ]) {
    expect(youtubeVideoId(link), link).toBeNull();
  }
});
