import { renderComponent } from "./support/render_vue";

import {
  sermonAudioCleanupReasonSchema,
  sermonAudioCleanupStatusSchema,
  sermonAudioStatusSchema,
  sermonStatusSchema,
  type Sermon
} from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import { sermonMessages } from "../src/core/i18n/sermon_messages";
import {
  sermonAudioFormat,
  sermonAudioLine,
  sermonCleanupSermonName,
  sermonCleanupStatusFilterItems,
  sermonLabel,
  sermonStatusFilterItems,
  sermonTranscriptSourceLine
} from "../src/features/sermons/sermon_presenters";

const locales = ["en", "es", "zh-Hans", "zh-Hant"] as const;
const english = (key: string) => sermonMessages.en[key] ?? key;
const chinese = (key: string) => sermonMessages["zh-Hans"][key] ?? key;

const codes = {
  status: sermonStatusSchema.options,
  audio: sermonAudioStatusSchema.options,
  cleanupStatus: sermonAudioCleanupStatusSchema.options,
  cleanupReason: sermonAudioCleanupReasonSchema.options,
  transcriptSource: ["manual", "seed"]
} as const;

describe("sermon labels", () => {
  test("every code the sermon API returns has a name in every locale", () => {
    for (const locale of locales) {
      const t = (key: string) => sermonMessages[locale][key] ?? key;
      for (const [group, values] of Object.entries(codes)) {
        for (const value of values) {
          const label = sermonLabel(t, group as keyof typeof codes, value);
          expect({ locale, group, value, named: label !== value }).toEqual({
            locale,
            group,
            value,
            named: true
          });
        }
      }
    }
  });

  test("every locale has the same sermon copy, written for that language", () => {
    const keys = Object.keys(sermonMessages.en).sort();
    for (const locale of ["es", "zh-Hans", "zh-Hant"] as const) {
      expect(Object.keys(sermonMessages[locale]).sort()).toEqual(keys);
      for (const key of keys) {
        expect(sermonMessages[locale][key]?.trim()).toBeTruthy();
      }
    }
    // The Chinese copy is not the English left in place.
    for (const key of keys) {
      expect({ key, same: sermonMessages["zh-Hans"][key] === sermonMessages.en[key] })
        .toEqual({ key, same: false });
    }
  });

  test("audio and statuses read as words, a typed transcript source as written", () => {
    expect(sermonLabel(chinese, "audio", "missing")).toBe("未上传");
    expect(sermonLabel(english, "status", "needs_review")).toBe("Needs review");
    expect(sermonTranscriptSourceLine(chinese, "seed")).toBe("文稿来源：示例数据");
    expect(sermonTranscriptSourceLine(english, "manual")).toBe(
      "Transcript source: Typed in by hand"
    );
    expect(sermonTranscriptSourceLine(english, "easter-notes.md")).toBe(
      "Transcript source: easter-notes.md"
    );
    expect(sermonTranscriptSourceLine(english, "  ")).toBe("");
    expect(sermonAudioLine(chinese, "ready")).toBe("音频：已上传");
  });

  test("filters list every status by name with All first", () => {
    const t = (key: string) =>
      key === "common.all" ? "All" : english(key);
    expect(sermonStatusFilterItems(t)).toEqual([
      { title: "All", value: "" },
      { title: "Draft", value: "draft" },
      { title: "Processing", value: "processing" },
      { title: "Needs review", value: "needs_review" },
      { title: "Published", value: "published" },
      { title: "Archived", value: "archived" },
      { title: "Failed", value: "failed" }
    ]);
    expect(sermonCleanupStatusFilterItems(t).map((item) => item.title)).toEqual([
      "All",
      "Failed",
      "Waiting",
      "Done"
    ]);
  });

  test("a cleanup task names its sermon, never its id", () => {
    const titles = new Map([["sermon-romans-hope", "Hope in Suffering"]]);
    const task = { sermonId: "sermon-romans-hope", reason: "audio_replaced" as const };

    expect(sermonCleanupSermonName(task, titles, english)).toBe("Hope in Suffering");
    expect(
      sermonCleanupSermonName({ ...task, sermonId: "sermon-gone", reason: "sermon_deleted" }, titles, english)
    ).toBe("A deleted sermon");
    expect(
      sermonCleanupSermonName({ ...task, sermonId: "sermon-old" }, titles, chinese)
    ).toBe("较早的讲道");
  });

  test("audio files show their format, not a MIME type", () => {
    expect(sermonAudioFormat("audio/mpeg")).toBe("MP3");
    expect(sermonAudioFormat("audio/x-m4a")).toBe("M4A");
    expect(sermonAudioFormat("audio/x-wav")).toBe("WAV");
    expect(sermonAudioFormat("audio/ogg")).toBe("audio/ogg");
    expect(sermonAudioFormat(null)).toBeNull();
  });
});

const SermonLibraryCard = (
  await import("../src/features/sermons/components/SermonLibraryCard.vue")
).default;

const sermon = {
  id: "sermon-1",
  revision: 0,
  sourceLocale: "en",
  title: "Hope in Suffering",
  speaker: "Pastor Example",
  sermonDate: "2026-05-03",
  series: null,
  topics: [],
  primaryReference: "Romans 8:18-30",
  summary: null,
  durationSeconds: 0,
  thumbnailUrl: null,
  audio: { url: null, fileName: null, mimeType: null, sizeBytes: 0, status: "missing", uploadedAt: null },
  status: "published",
  publishedAt: null,
  outline: [],
  references: [],
  transcript: null,
  reviewMarkdown: null,
  processingMetadata: null,
  createdAt: "2026-05-03T18:00:00.000Z",
  updatedAt: "2026-05-03T18:00:00.000Z"
} satisfies Sermon;

function renderLibrary(width: number) {
  return renderComponent(SermonLibraryCard, {
    width,
    props: {
      filters: { query: "", status: "", speaker: "", series: "", topic: "" },
      sermons: [sermon],
      pending: false,
      fetching: false,
      error: null,
      hasMore: false,
      topicOptions: ["Hope"],
      topicsLoading: false,
      filterState: {
        activeCount: { value: 0 },
        hasActiveFilters: { value: false },
        clear: () => {}
      }
    }
  });
}

describe("sermon library", () => {
  test("shows words for the audio and status and the date in the admin's language", async () => {
    const html = await renderLibrary(1280);

    expect(html).toContain("Not uploaded");
    expect(html).toContain("Published");
    expect(html).toContain("May 3, 2026");
    expect(html).not.toContain(">missing<");
    expect(html).not.toContain("2026-05-03");
  });

  test("the topic filter offers All topics instead of an empty chosen value", async () => {
    const html = await renderLibrary(1280);

    // A filter select that reads "Topic: All topics", picked by name.
    expect(html).toContain("Topic:");
    expect(html).toContain('v-autocomplete__selection-text">All topics');
    expect(html).not.toContain("v-combobox__selection");
  });
});
