import { FailedAnswer, usePageHarness } from "./support/page_harness";

import {
  type EventRecap,
  eventRecapSchema,
  lifePostSchema
} from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";
import { ref } from "vue";

import { useEventRecapEditor } from "../src/features/event-recaps/composables/use_event_recap_editor";

const api = usePageHarness();
const id = (number: number) =>
  `0b6f3f8e-4d0a-4c55-9a8e-${String(number).padStart(12, "0")}`;
const post = lifePostSchema.parse({
  id: "event",
  revision: 1,
  type: "event",
  title: "Synthetic event",
  body: "",
  sort: 0,
  updatedAt: "2026-12-20T00:00:00.000Z"
});
const recapOf = (values: Partial<EventRecap> = {}) =>
  eventRecapSchema.parse({
    id: id(999),
    lifePostId: "event",
    revision: 1,
    textVersion: 1,
    sourceLocale: "en",
    body: "Text.",
    videoUrl: null,
    albumUrl: null,
    coverMediaId: null,
    photos: [],
    status: "draft",
    publishedAt: null,
    updatedAt: "2026-12-20T00:00:00.000Z",
    ...values
  });
const photo = (number: number) => ({
  mediaId: id(number),
  caption: "",
  url: "https://media.example.com/a.jpg",
  previewUrl: "https://media.example.com/a-small.jpg"
});
const picture = (name: string) => new File([name], name, { type: "image/png" });

/** The editor over a backend that keeps one recap, as the real one does. */
function open(start: EventRecap | null = null) {
  let stored = start;
  const answer = (changes: Partial<EventRecap>) => {
    stored = recapOf({
      ...stored,
      ...changes,
      revision: (stored?.revision ?? 0) + 1
    });
    return { recap: stored };
  };
  let uploads = 0;
  const failing = new Set<string>();
  api.on("POST /life-posts/images", () => {
    uploads += 1;
    if (failing.has(String(uploads))) throw new FailedAnswer(503, "down");
    return {
      mediaId: id(uploads),
      imageUrl: "https://media.example.com/a.jpg",
      previewUrl: "https://media.example.com/a-small.jpg"
    };
  });
  api.on("PUT /life-posts/event/recap", ({ body }) => {
    const { photos, body: text } = body as EventRecap;
    return answer({
      body: text,
      photos: photos.map((item) => ({ ...photo(1), ...item }))
    });
  });
  api.on("POST /life-posts/event/recap/publish", () =>
    answer({ status: "published", publishedAt: "2026-12-21T00:00:00.000Z" })
  );
  api.on("POST /life-posts/event/recap/unpublish", () =>
    answer({ status: "draft", publishedAt: null })
  );
  const editor = api.runController(() =>
    useEventRecapEditor({ open: ref(true), post, recap: start, t: (key) => key })
  );
  return { editor, failing };
}

const requests = () =>
  api.sent
    .filter(({ path }) => path.includes("/recap"))
    .map(({ method, path }) => `${method} ${path.split("/").at(-1)}`);

describe("the event recap editor", () => {
  test("uploads many photos, and tries only the failed one again", async () => {
    const { editor, failing } = open();
    failing.add("2");
    const { photos } = editor;
    photos.add(["a.png", "b.png", "c.png", "d.png"].map(picture));
    expect(photos.uploading.value).toBe(4);
    await api.settle(40);
    expect(photos.photos.value.map(({ state }) => state)).toEqual([
      "ready",
      "failed",
      "ready",
      "ready"
    ]);
    editor.form.body = "Text.";
    editor.save();
    await api.settle();
    // The failed photo is still there to try, and still unsaved.
    expect(photos.photos.value.at(-1)).toMatchObject({
      name: "b.png",
      state: "failed"
    });
    expect(editor.guard.isDirty.value).toBe(true);
    photos.retry(photos.photos.value.at(-1)!.key);
    await api.settle(30);
    expect(photos.uploaded.value).toHaveLength(4);
    const uploads = api.sent.filter(({ path }) => path.endsWith("/images"));
    expect(uploads).toHaveLength(5);
    expect(uploads[4]!.url.searchParams.get("clientRequestId")).toBe(
      uploads[1]!.url.searchParams.get("clientRequestId")
    );
  });

  test("takes at most 60 photos and says so", async () => {
    const { editor } = open(
      recapOf({ photos: Array.from({ length: 59 }, (_, i) => photo(100 + i)) })
    );
    editor.photos.add([picture("a.png"), picture("b.png")]);
    expect(editor.photos.photos.value).toHaveLength(60);
    expect(editor.photos.notice.value).toBe("eventRecap.tooManyPhotos");
    await api.settle(20);
  });

  test("reorders, chooses the cover and removes it", () => {
    const { editor } = open(recapOf({ photos: [photo(1), photo(2), photo(3)] }));
    const { photos } = editor;
    photos.move(id(3), 0);
    photos.setCover(id(2));
    expect(photos.uploaded.value.map(({ mediaId }) => mediaId)).toEqual([
      id(3),
      id(1),
      id(2)
    ]);
    expect(photos.cover.value).toBe(id(2));
    photos.remove(id(2));
    expect(photos.cover.value).toBeNull();
    expect(editor.guard.isDirty.value).toBe(true);
  });

  test("shows the cover the website uses when a photo is restricted", () => {
    const restricted = { ...photo(1), url: null, previewUrl: null };
    const { editor } = open(
      recapOf({ photos: [restricted, photo(2), photo(3)] })
    );
    expect(editor.photos.shownCoverKey.value).toBe(id(2));
    editor.photos.setCover(id(3));
    expect(editor.photos.shownCoverKey.value).toBe(id(3));
  });

  test("publishing saves the edits first, once consent is given", async () => {
    const { editor } = open();
    editor.requestPublish();
    expect(editor.check.errors.value.body).toEqual(["eventRecap.bodyRequired"]);
    expect(editor.confirming.value).toBeNull();
    editor.form.body = "Text.";
    editor.photos.add([picture("a.png")]);
    editor.requestPublish();
    // Not while a photo is on its way.
    expect(editor.confirming.value).toBeNull();
    await api.settle(20);
    editor.requestPublish();
    expect(editor.confirming.value).toBe("publish");
    expect(requests()).toEqual([]);
    editor.consentConfirmed.value = true;
    editor.confirm();
    await api.settle(30);
    expect(requests()).toEqual(["PUT recap", "POST publish"]);
    expect(api.sent.at(-1)!.body).toEqual({
      expectedRevision: 1,
      photoConsentConfirmed: true
    });
    expect(editor.isPublished.value).toBe(true);
    expect(editor.confirming.value).toBeNull();
    expect(editor.guard.isDirty.value).toBe(false);
  });

  test("a published recap asks again only for new photos", async () => {
    const { editor } = open(
      recapOf({
        status: "published",
        publishedAt: "2026-12-21T00:00:00.000Z",
        photos: [photo(1)]
      })
    );
    editor.form.body = "Other text.";
    editor.save();
    await api.settle();
    expect(requests()).toEqual(["PUT recap"]);
    editor.photos.add([picture("a.png"), picture("b.png")]);
    await api.settle(30);
    editor.save();
    expect(editor.confirming.value).toBe("save");
    // Taking it off the website leaves what is being edited.
    editor.confirming.value = null;
    editor.form.body = "Unsaved.";
    editor.unpublish();
    await api.settle();
    expect(editor.isPublished.value).toBe(false);
    expect(editor.form.body).toBe("Unsaved.");
    expect(editor.guard.isDirty.value).toBe(true);
  });

  test("another admin's change is not overwritten", async () => {
    const { editor } = open(recapOf());
    api.on("PUT /life-posts/event/recap", () => {
      throw new FailedAnswer(409, "event_recap_state_changed");
    });
    api.on("GET /life-posts/event/recap", () => ({
      recap: recapOf({ revision: 5, body: "Theirs." })
    }));
    editor.form.body = "Mine.";
    editor.save();
    await api.settle();
    expect(editor.conflict.value).toBe(true);
    expect(editor.form.body).toBe("Mine.");
    editor.reload();
    expect(editor.guard.confirmOpen.value).toBe(true);
    editor.guard.confirmDiscard();
    await api.settle();
    expect(editor.form.body).toBe("Theirs.");
    expect(editor.conflict.value).toBe(false);
  });

  test("refuses links it cannot show", () => {
    const { editor } = open(recapOf());
    editor.form.videoUrl = "https://example.com/video";
    editor.form.albumUrl = "http://photos.example.com";
    editor.save();
    expect(editor.check.errors.value).toMatchObject({
      videoUrl: ["eventRecap.videoInvalid"],
      albumUrl: ["eventRecap.albumInvalid"]
    });
    expect(requests()).toEqual([]);
  });
});
