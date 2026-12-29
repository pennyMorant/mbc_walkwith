import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  deletedResponseSchema,
  publicSermonSchema,
  sermonSchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { buildApp } from "../src/app.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, testConfig } from "./route_test_harness.js";

const onePixelPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);

describe("sermon media routes", () => {
  it("shows a sermon's cover from the media library until it is removed", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const headers = { authorization: `Bearer ${accessToken}` };
    const upload = await app.inject({
      method: "POST",
      url: `/v1/admin/media/images?consentStatus=approved&clientRequestId=${randomUUID()}`,
      headers: { ...headers, "content-type": "image/png", "x-file-name": "cover.png" },
      payload: onePixelPng
    });
    expect(upload.statusCode).toBe(200);
    const cover = upload.json().data as { id: string; url: string };
    const draft = {
      title: "Sermon with a cover",
      speaker: "Pastor Audio",
      sermonDate: "2026-06-07"
    };
    const created = expectResponseData(
      await app.inject({
        method: "POST",
        url: "/v1/admin/sermons/local-drafts",
        headers,
        payload: { ...draft, clientRequestId: randomUUID(), coverMediaId: cover.id }
      }),
      sermonSchema,
      "sermon with a cover"
    );
    expect(created).toMatchObject({ coverMediaId: cover.id, thumbnailUrl: cover.url });

    const usages = await app.inject({
      method: "GET",
      url: `/v1/admin/media/${cover.id}/usages`,
      headers
    });
    expect(usages.json().data.items).toEqual([
      { source: "sermon", sourceId: created.id, sourceLabel: draft.title, slot: "sermon_cover" }
    ]);

    const unknown = await app.inject({
      method: "PATCH",
      url: `/v1/admin/sermons/${created.id}`,
      headers: { ...headers, "x-sermon-revision": String(created.revision) },
      payload: { coverMediaId: randomUUID() }
    });
    expect(unknown.statusCode).toBeGreaterThanOrEqual(400);

    const removed = expectResponseData(
      await app.inject({
        method: "PATCH",
        url: `/v1/admin/sermons/${created.id}`,
        headers: { ...headers, "x-sermon-revision": String(created.revision) },
        payload: { coverMediaId: null }
      }),
      sermonSchema,
      "sermon without its cover"
    );
    expect(removed).toMatchObject({ coverMediaId: null, thumbnailUrl: null });
    await harness.close();
  });

  it("publishes church-recorded sermons with uploaded manuscript and audio", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/admin/sermons/local-drafts",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        clientRequestId: randomUUID(),
        title: "Church Recorded Sermon",
        speaker: "Pastor Audio",
        sermonDate: "2026-06-07",
        series: "Church Archive",
        primaryReference: "John 15:5",
        summary: "A church-recorded sermon draft."
      }
    });
    expect(createResponse.statusCode).toBe(200);
    const draft = expectResponseData(
      createResponse,
      sermonSchema,
      "admin sermon media draft"
    );
    const sermonId = draft.id;

    const manuscriptResponse = await app.inject({
      method: "PATCH",
      url: `/v1/admin/sermons/${sermonId}`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-sermon-revision": String(draft.revision)
      },
      payload: {
        transcript: {
          text: "Prepared manuscript uploaded by church staff.",
          source: "church-recorded-sermon.md",
          updatedAt: null
        },
        reviewMarkdown:
          "# Church Recorded Sermon\n\nReviewed manuscript notes.",
        references: [
          {
            reference: "John 15:5",
            verseId: "jhn.15.5",
            note: "Main sermon text",
            startSeconds: 45
          }
        ]
      }
    });
    expect(manuscriptResponse.statusCode).toBe(200);
    const manuscript = expectResponseData(
      manuscriptResponse,
      sermonSchema,
      "admin sermon manuscript"
    );
    expect(manuscript.transcript?.text).toContain("Prepared manuscript");
    expect(manuscript.transcript?.source).toBe(
      "church-recorded-sermon.md"
    );
    expect(manuscript.reviewMarkdown).toContain(
      "Reviewed manuscript notes"
    );

    const uploadResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/sermons/${sermonId}/audio`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "audio/mpeg",
        "x-file-name": encodeURIComponent("church-recorded-sermon.mp3"),
        "x-sermon-revision": String(manuscript.revision)
      },
      payload: Buffer.from("church recorded audio bytes")
    });
    expect(uploadResponse.statusCode).toBe(200);
    const uploaded = expectResponseData(
      uploadResponse,
      sermonSchema,
      "admin sermon media audio upload"
    );
    expect(uploaded.audio?.status).toBe("ready");
    expect(uploaded.audio?.fileName).toBe("church-recorded-sermon.mp3");

    const publishResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/sermons/${sermonId}/publish`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-sermon-revision": String(uploaded.revision)
      }
    });
    expect(publishResponse.statusCode).toBe(200);
    const published = expectResponseData(
      publishResponse,
      sermonSchema,
      "admin sermon media publish"
    );
    expect(published.status).toBe("published");

    const publicResponse = await app.inject({
      method: "GET",
      url: `/v1/sermons/${sermonId}`
    });
    expect(publicResponse.statusCode).toBe(200);
    const publicSermon = expectResponseData(
      publicResponse,
      publicSermonSchema,
      "public sermon media detail"
    );
    expect(publicSermon.audio?.status).toBe("ready");
    expect(publicSermon.transcript?.text).toContain("Prepared manuscript");
    expect(publicResponse.json().data).not.toHaveProperty("reviewMarkdown");
    expect(publicResponse.json().data).not.toHaveProperty("revision");

    const audioResponse = await app.inject({
      method: "GET",
      url: `/v1/sermons/${sermonId}/audio`,
      headers: {
        range: "bytes=0-5"
      }
    });
    expect(audioResponse.statusCode).toBe(206);
    expect(audioResponse.body).toBe("church");
    await harness.close();
  });

  it("uploads and streams sermon audio through sermon APIs", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const uploadResponse = await app.inject({
      method: "POST",
      url: "/v1/admin/sermons/sermon-romans-hope/audio",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "audio/mpeg",
        "x-file-name": encodeURIComponent("romans-hope.mp3"),
        "x-sermon-revision": "0"
      },
      payload: Buffer.from("demo audio bytes")
    });

    expect(uploadResponse.statusCode).toBe(200);
    const uploaded = expectResponseData(
      uploadResponse,
      sermonSchema,
      "admin sermon audio upload"
    );
    expect(uploaded.audio?.status).toBe("ready");
    expect(uploaded.audio?.fileName).toBe("romans-hope.mp3");

    const streamResponse = await app.inject({
      method: "GET",
      url: "/v1/sermons/sermon-romans-hope/audio",
      headers: {
        range: "bytes=0-3"
      }
    });
    expect(streamResponse.statusCode).toBe(206);
    expect(streamResponse.headers["content-range"]).toBe("bytes 0-3/16");
    expect(streamResponse.body).toBe("demo");

    const suffixRangeResponse = await app.inject({
      method: "GET",
      url: "/v1/sermons/sermon-romans-hope/audio",
      headers: {
        range: "bytes=-5"
      }
    });
    expect(suffixRangeResponse.statusCode).toBe(206);
    expect(suffixRangeResponse.headers["content-range"]).toBe("bytes 11-15/16");
    expect(suffixRangeResponse.body).toBe("bytes");

    const invalidRangeResponse = await app.inject({
      method: "GET",
      url: "/v1/sermons/sermon-romans-hope/audio",
      headers: {
        range: "bytes=10-3"
      }
    });
    expect(invalidRangeResponse.statusCode).toBe(200);
    expect(invalidRangeResponse.headers["content-range"]).toBeUndefined();
    expect(invalidRangeResponse.body).toBe("demo audio bytes");

    const lockedDeleteResponse = await app.inject({
      method: "DELETE",
      url: "/v1/admin/sermons/sermon-romans-hope/audio",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-sermon-revision": String(uploaded.revision)
      }
    });
    expect(lockedDeleteResponse.statusCode).toBe(409);
    expect(lockedDeleteResponse.json().error).toMatchObject({
      code: "sermon_published_asset_locked",
      category: "state_conflict",
      evidence: { sermonId: "sermon-romans-hope", asset: "audio" },
      nextAction: "return_draft"
    });

    const returnDraftResponse = await app.inject({
      method: "POST",
      url: "/v1/admin/sermons/sermon-romans-hope/return-draft",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-sermon-revision": String(uploaded.revision)
      }
    });
    expect(returnDraftResponse.statusCode).toBe(200);
    const returnedDraft = expectResponseData(
      returnDraftResponse,
      sermonSchema,
      "admin sermon return draft before audio delete"
    );

    const deleteAudioResponse = await app.inject({
      method: "DELETE",
      url: "/v1/admin/sermons/sermon-romans-hope/audio",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-sermon-revision": String(returnedDraft.revision)
      }
    });
    expect(deleteAudioResponse.statusCode).toBe(200);
    const deletedAudio = expectResponseData(
      deleteAudioResponse,
      sermonSchema,
      "admin sermon audio delete"
    );
    expect(deletedAudio.audio?.status).toBe("missing");

    const missingResponse = await app.inject({
      method: "GET",
      url: "/v1/sermons/sermon-romans-hope/audio"
    });
    expect(missingResponse.statusCode).toBe(404);
    expect(missingResponse.json().error).toMatchObject({
      code: "sermon_not_found",
      category: "not_found",
      sourceLayer: "feature",
      recoverable: true,
      retryable: false,
      nextAction: "refresh"
    });
    await harness.close();
  });

  it("answers an audio upload the store cannot write with a retryable 503", async () => {
    const mediaUploadDir = await mkdtemp(join(tmpdir(), "mbc-routes-media-"));
    // A file where the audio folder should be makes every write fail.
    await writeFile(join(mediaUploadDir, "sermon-audio"), "not a folder");
    const app = await buildApp({ ...testConfig, mediaUploadDir });
    try {
      const { accessToken } = await login(app);
      const response = await app.inject({
        method: "POST",
        url: "/v1/admin/sermons/sermon-romans-hope/audio",
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "audio/mpeg",
          "x-file-name": "romans-hope.mp3",
          "x-sermon-revision": "0"
        },
        payload: Buffer.from("demo audio bytes")
      });

      expect(response.statusCode).toBe(503);
      expect(response.json().error).toMatchObject({
        code: "upload_failed",
        category: "external_dependency_failed",
        retryable: true,
        nextAction: "retry",
        evidence: { sermonId: "sermon-romans-hope" },
        details: {}
      });
      expect(response.body).not.toContain(mediaUploadDir);
    } finally {
      await app.close();
      await rm(mediaUploadDir, { recursive: true, force: true });
    }
  });

  it("publishes a sermon that has only its audio, with the length read from the file", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const draft = await createLocalSermon(app, accessToken, {
      title: "Heard First"
    });
    const change = (revision: number) => ({
      authorization: `Bearer ${accessToken}`,
      "x-sermon-revision": String(revision)
    });
    const uploaded = expectResponseData(
      await app.inject({
        method: "POST",
        url: `/v1/admin/sermons/${draft.id}/audio`,
        headers: {
          ...change(draft.revision),
          "content-type": "audio/wav",
          "x-file-name": "sunday.wav"
        },
        payload: silentWav(3)
      }),
      sermonSchema,
      "sermon audio upload"
    );
    expect(uploaded.durationSeconds).toBe(3);

    const published = expectResponseData(
      await app.inject({
        method: "POST",
        url: `/v1/admin/sermons/${draft.id}/publish`,
        headers: change(uploaded.revision)
      }),
      sermonSchema,
      "sermon published with audio only"
    );
    expect(published).toMatchObject({ status: "published", transcript: null });
    await harness.close();
  });

  it("imports reviewed local sermon packages instead of server transcription jobs", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const draft = await createLocalSermon(app, accessToken, {
      title: "Locally Processed Sermon"
    });
    const sermonId = draft.id;

    const uploadResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/sermons/${sermonId}/audio`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "audio/mpeg",
        "x-file-name": encodeURIComponent("locally-processed.mp3"),
        "x-sermon-revision": String(draft.revision)
      },
      payload: Buffer.from("demo audio bytes")
    });
    expect(uploadResponse.statusCode).toBe(200);
    const uploaded = expectResponseData(
      uploadResponse,
      sermonSchema,
      "admin local sermon audio upload"
    );

    const localPackageResponse = await app.inject({
      method: "PATCH",
      url: `/v1/admin/sermons/${sermonId}`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-sermon-revision": String(uploaded.revision)
      },
      payload: {
        transcript: {
          text: "Reviewed local transcript body.",
          source: "local-sermon-studio",
          updatedAt: null
        },
        references: [
          {
            reference: "John 15:5",
            verseId: "jhn.15.5",
            note: "Reviewed local reference",
            startSeconds: 45
          }
        ],
        reviewMarkdown: "# Locally Processed Sermon\n\nReviewed package.",
        status: "needs_review"
      }
    });
    expect(localPackageResponse.statusCode).toBe(200);
    const localPackage = expectResponseData(
      localPackageResponse,
      sermonSchema,
      "admin local sermon package"
    );
    expect(localPackage.status).toBe("needs_review");

    const sermonResponse = await app.inject({
      method: "GET",
      url: `/v1/admin/sermons/${sermonId}`,
      headers: {
        authorization: `Bearer ${accessToken}`
      }
    });
    expect(sermonResponse.statusCode).toBe(200);
    const sermon = expectResponseData(
      sermonResponse,
      sermonSchema,
      "admin local sermon detail"
    );
    expect(sermon.status).toBe("needs_review");
    expect(sermon.transcript?.text).toContain("Reviewed local transcript");
    expect(sermon.references).toHaveLength(1);
    await harness.close();
  });

  it("archives and deletes sermons through admin API", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const draft = await createLocalSermon(app, accessToken, {
      title: "Remove Me"
    });
    const sermonId = draft.id;

    const archiveResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/sermons/${sermonId}/archive`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-sermon-revision": String(draft.revision)
      }
    });
    expect(archiveResponse.statusCode).toBe(200);
    const archived = expectResponseData(
      archiveResponse,
      sermonSchema,
      "admin sermon archive"
    );
    expect(archived.status).toBe("archived");

    const deleteResponse = await app.inject({
      method: "DELETE",
      url: `/v1/admin/sermons/${sermonId}`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-sermon-revision": String(archived.revision)
      }
    });
    expect(deleteResponse.statusCode).toBe(200);
    const deleted = expectResponseData(
      deleteResponse,
      deletedResponseSchema,
      "admin sermon delete"
    );
    expect(deleted.deleted).toBe(true);
    await harness.close();
  });

  it("moves sermons through review workflow actions", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const initialDraft = await createLocalSermon(app, accessToken, {
      title: "Review Me"
    });
    const sermonId = initialDraft.id;

    const reviewResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/sermons/${sermonId}/submit-review`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-sermon-revision": String(initialDraft.revision)
      }
    });
    expect(reviewResponse.statusCode).toBe(200);
    const review = expectResponseData(
      reviewResponse,
      sermonSchema,
      "admin sermon submit review"
    );
    expect(review.status).toBe("needs_review");

    const draftResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/sermons/${sermonId}/return-draft`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-sermon-revision": String(review.revision)
      }
    });
    expect(draftResponse.statusCode).toBe(200);
    const draft = expectResponseData(
      draftResponse,
      sermonSchema,
      "admin sermon return draft"
    );
    expect(draft.status).toBe("draft");
    await harness.close();
  });
});

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

async function createLocalSermon(
  app: TestApp,
  accessToken: string,
  payload: Record<string, unknown>
) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/admin/sermons/local-drafts",
    headers: {
      authorization: `Bearer ${accessToken}`
    },
    payload: {
      clientRequestId: randomUUID(),
      speaker: "Pastor",
      sermonDate: "2026-05-10",
      ...payload
    }
  });
  expect(response.statusCode).toBe(200);
  return expectResponseData(response, sermonSchema, "admin sermon draft");
}

/** 8 kHz, 16-bit mono silence. */
function silentWav(seconds: number) {
  const data = Buffer.alloc(seconds * 16_000);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(8_000, 24);
  header.writeUInt32LE(16_000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}
