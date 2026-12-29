import { usePageHarness } from "./support/page_harness";

import { describe, expect, test } from "bun:test";

import { verseIdOfReference } from "../src/core/i18n/bible_books";
import { withMainVerse } from "../src/features/sermons/composables/use_sermon_editor_forms";
import { useSermonsPageController } from "../src/features/sermons/composables/use_sermons_page_controller";
import {
  formatSermonLength,
  sortSermonFiles
} from "../src/features/sermons/sermon_files";

const api = usePageHarness();
const times = { createdAt: "2026-05-03T00:00:00.000Z", updatedAt: "2026-05-03T00:00:00.000Z" };
const sermon = {
  id: "s1", revision: 1, title: "Grace", sourceLocale: "en", speaker: "Pastor",
  sermonDate: "2026-05-03", series: null, topics: [], primaryReference: "Romans 8:28-30",
  summary: null, transcript: null, reviewMarkdown: null, outline: [], references: [],
  status: "draft", audio: { status: "missing" }, ...times
};
const audio = () => new File(["sound"], "grace.mp3", { type: "audio/mpeg" });

// The page scrolls to what is missing; there is no page here.
Object.assign(document, { getElementById: () => null });

describe("from files to a published sermon", () => {
  test("a new sermon's audio is uploaded once its draft is there", async () => {
    api.on("POST /sermons/local-drafts", () => sermon);
    api.on("POST /sermons/s1/audio", () => ({ ...sermon, revision: 2, audio: { status: "ready" } }));
    const page = api.runController(useSermonsPageController);
    page.openCreateSermon();
    Object.assign(page.manualSermonForm, { title: "Grace", speaker: "Pastor", sermonDate: "2026-05-03" });
    page.manualAudioFile.value = audio();
    page.createManualSermon();
    await api.settle(20);

    expect(page.detailDrawer.value).toBe(true);
    expect(page.selectedSermon.value?.audio.status).toBe("ready");
    expect(page.manualAudioFile.value).toBeNull();
    expect(page.missing.value).toEqual([]);
  });

  test("a new sermon's cover is uploaded first and named by its draft", async () => {
    let draft: Record<string, unknown> = {};
    const mediaId = "7f0f6c1e-9d0f-4b8e-8f64-0f5a2f0f7a11";
    api.on("POST /media/images", () => ({
      id: mediaId, kind: "image", visibility: "public", consentStatus: "approved",
      url: "https://media.example.com/cover.jpg", previewUrl: null, originalFileName: "cover.jpg",
      mimeType: "image/jpeg", sizeBytes: 3, width: null, height: null, focalX: 50, focalY: 50,
      altText: "", caption: "", copyrightSource: null, ...times
    }));
    api.on("POST /sermons/local-drafts", ({ body }) => {
      draft = body as typeof draft;
      return { ...sermon, coverMediaId: mediaId };
    });
    const page = api.runController(useSermonsPageController);
    page.openCreateSermon();
    Object.assign(page.manualSermonForm, { title: "Grace", speaker: "Pastor", sermonDate: "2026-05-03" });
    page.manualCoverFile.value = new File(["jpg"], "cover.jpg", { type: "image/jpeg" });
    page.createManualSermon();
    await api.settle(20);

    expect(draft.coverMediaId).toBe(mediaId);
    expect(page.editForm.coverMediaId).toBe(mediaId);
    expect(page.manualCoverFile.value).toBeNull();
  });

  test("a sermon without audio is saved but not published", async () => {
    const page = api.runController(useSermonsPageController);
    page.openSermon(sermon as never);
    expect(page.missing.value.map((item) => item.part)).toEqual(["audio"]);

    page.publishCurrentSermon();
    await api.settle();
    expect(api.sent.some((request) => request.method === "PATCH")).toBe(false);
  });

  test("publishing saves the form and sends the main Scripture as a verse", async () => {
    let sent: Record<string, unknown> = {};
    api.on("PATCH /sermons/s1", ({ body }) => {
      sent = body as typeof sent;
      return { ...sermon, ...sent, revision: 2, audio: { status: "ready" } };
    });
    const page = api.runController(useSermonsPageController);
    page.openSermon({ ...sermon, audio: { status: "ready" } } as never);
    page.editForm.title = "Grace and peace";
    page.publishCurrentSermon();
    await api.settle();

    expect(sent).toMatchObject({
      status: "published",
      title: "Grace and peace",
      references: [{ reference: "Romans 8:28-30", verseId: "rom.8.28" }]
    });
    expect(page.selectedSermon.value?.status).toBe("published");
  });

  test("a draft missing its speaker is not saved, and says so at the field", async () => {
    const page = api.runController(useSermonsPageController);
    page.openSermon(sermon as never);
    page.editForm.speaker = " ";
    page.saveCurrentSermon();
    await api.settle();
    expect(page.detailsErrors.value.speaker).toHaveLength(1);
    expect(api.sent.some((request) => request.method === "PATCH")).toBe(false);
  });
});

describe("the main Scripture", () => {
  test("is read as people write it in every language", () => {
    expect(verseIdOfReference("启示录 22:18-21")).toBe("rev.22.18");
    expect(verseIdOfReference("啟示錄22：18")).toBe("rev.22.18");
    expect(verseIdOfReference("1 Corintios 13:4")).toBe("1co.13.4");
    expect(verseIdOfReference("romans 8:28")).toBe("rom.8.28");
    for (const other of ["", "Romans", "Grace 1:1", "Jude 9:1"]) {
      expect(verseIdOfReference(other)).toBeNull();
    }
  });

  test("replaces only the verse it wrote before", () => {
    const own = { reference: "Psalm 1:1", verseId: "psa.1.1", note: "Read first", startSeconds: 5 };
    const before = withMainVerse([own], "John 3:16", "");
    expect(before.map((item) => item.verseId)).toEqual(["jhn.3.16", "psa.1.1"]);
    expect(withMainVerse(before, "Romans 8:28", "John 3:16").map((item) => item.verseId)).toEqual([
      "rom.8.28",
      "psa.1.1"
    ]);
    expect(withMainVerse(before, "", "John 3:16")).toEqual([own]);
    // Words that name no verse change nothing.
    expect(withMainVerse(before, "The Gospels", "John 3:16")).toEqual(before);
  });
});

test("dropped files are told apart, also when the browser gives no type", () => {
  const text = new File(["words"], "sermon.md");
  const cover = new File(["x"], "poster.png", { type: "image/png" });
  const other = new File(["x"], "slides.pdf");
  const sound = new File(["x"], "sermon.m4a");
  expect(sortSermonFiles([other, cover, text, sound])).toEqual({
    audio: sound,
    text,
    cover,
    others: [other]
  });
  expect(formatSermonLength(2930)).toBe("48:50");
  expect(formatSermonLength(3725)).toBe("1:02:05");
});
