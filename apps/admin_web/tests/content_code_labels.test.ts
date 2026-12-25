import { renderComponent } from "./support/render_vue";

import {
  bibleKnowledgeEntityTypeSchema,
  bibleKnowledgeStatusSchema,
  bibleTranslationIdSchema,
  bibleVerseNoteAuthorTypeSchema,
  bibleVerseNoteStatusSchema,
  adminAiTaskSchema,
  mediaAssetSchema,
  mediaCleanupReasonSchema,
  mediaCleanupStatusSchema,
  mediaUsageSlotSchema,
  mediaUsageSourceSchema,
  memberAiTaskSchema,
  sermonDiscussionAudienceTypeSchema,
  sermonDiscussionGuideStatusSchema,
  sermonDiscussionQuestionTypeSchema,
  sermonDiscussionResponseStatusSchema,
  type BibleKnowledgeEntity
} from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import { aiMessages } from "../src/core/i18n/ai_messages";
import { bibleContentMessages } from "../src/core/i18n/bible_content_messages";
import { codeLabel, codeLabelItems } from "../src/core/i18n/code_labels";
import { useI18n } from "../src/core/i18n/i18n";
import { discussionGuideMessages } from "../src/core/i18n/discussion_guide_messages";
import { mediaMessages } from "../src/core/i18n/media_messages";
import { createBibleKnowledgeFilterForm } from "../src/features/bible-knowledge/bible_knowledge_workspace_models";
import { bibleKnowledgeLabel } from "../src/features/bible-knowledge/bible_knowledge_presenters";
import { bibleNoteLabel } from "../src/features/bible-notes/bible_note_presenters";
import { aiLabel } from "../src/features/ai/ai_management_presenters";
import { mediaLabel } from "../src/features/media/media_presenters";
import { discussionGuideLabel } from "../src/features/sermon-discussion-guides/sermon_discussion_guide_presenters";

const locales = ["en", "es", "zh-Hans", "zh-Hant"] as const;

const files = [bibleContentMessages, mediaMessages, aiMessages, discussionGuideMessages];

describe("code labels", () => {
  test("a code with a name shows the name; one without shows as written", () => {
    const t = (key: string) =>
      ({ "x.status.done": "Done", "common.all": "All" })[key] ?? key;
    expect(codeLabel(t, "x.status", "done")).toBe("Done");
    expect(codeLabel(t, "x.status", "new_value")).toBe("new_value");
    expect(codeLabelItems(t, "x.status", ["", "done"])).toEqual([
      { title: "All", value: "" },
      { title: "Done", value: "done" }
    ]);
  });

  test("every Bible, media, AI usage and discussion guide code has a name in every locale", () => {
    for (const locale of locales) {
      const t = (key: string) =>
        files.map((file) => file[locale][key]).find(Boolean) ?? key;
      const named = [
        ...bibleKnowledgeEntityTypeSchema.options.map((v) => [v, bibleKnowledgeLabel(t, "type", v)]),
        ...bibleKnowledgeStatusSchema.options.map((v) => [v, bibleKnowledgeLabel(t, "status", v)]),
        ...bibleTranslationIdSchema.options.map((v) => [v, bibleKnowledgeLabel(t, "translation", v)]),
        ...bibleVerseNoteAuthorTypeSchema.options.map((v) => [v, bibleNoteLabel(t, "authorType", v)]),
        ...bibleVerseNoteStatusSchema.options.map((v) => [v, bibleNoteLabel(t, "status", v)]),
        ...mediaCleanupStatusSchema.options.map((v) => [v, mediaLabel(t, "cleanupStatus", v)]),
        ...mediaCleanupReasonSchema.options.map((v) => [v, mediaLabel(t, "cleanupReason", v)]),
        ...mediaAssetSchema.shape.visibility.options.map((v) => [v, mediaLabel(t, "visibility", v)]),
        ...mediaAssetSchema.shape.consentStatus.options.map((v) => [v, mediaLabel(t, "consentStatus", v)]),
        ...mediaUsageSourceSchema.options.map((v) => [v, mediaLabel(t, "usageSource", v)]),
        ...mediaUsageSlotSchema.options.map((v) => [v, mediaLabel(t, "usageSlot", v)]),
        ...[...adminAiTaskSchema.options, ...memberAiTaskSchema.options].map((v) => [v, aiLabel(t, "task", v)]),
        ...["succeeded", "failed"].map((v) => [v, aiLabel(t, "usageStatus", v)]),
        ...sermonDiscussionGuideStatusSchema.options.map((v) => [v, discussionGuideLabel(t, "status", v)]),
        ...sermonDiscussionAudienceTypeSchema.options.map((v) => [v, discussionGuideLabel(t, "audience", v)]),
        ...sermonDiscussionQuestionTypeSchema.options.map((v) => [v, discussionGuideLabel(t, "questionType", v)]),
        ...sermonDiscussionResponseStatusSchema.options.map((v) => [v, discussionGuideLabel(t, "responseStatus", v)]),
        ...["member", "external"].map((v) => [v, discussionGuideLabel(t, "userType", v)])
      ];
      for (const [code, label] of named) {
        expect({ locale, code, named: label !== code }).toEqual({ locale, code, named: true });
      }
    }
  });

  test("every locale has the same keys", () => {
    for (const file of files) {
      const keys = Object.keys(file.en).sort();
      for (const locale of ["es", "zh-Hans", "zh-Hant"] as const) {
        expect(Object.keys(file[locale]).sort()).toEqual(keys);
      }
    }
  });
});

const BibleKnowledgeEntityListCard = (
  await import("../src/features/bible-knowledge/components/BibleKnowledgeEntityListCard.vue")
).default;

const jesus = {
  id: "jesus-of-nazareth",
  type: "person",
  locale: "en",
  translationId: "web",
  name: "Jesus",
  category: "Messiah and Son of God",
  summary: "",
  description: "",
  sections: [],
  aliases: ["Christ"],
  verseAliases: {},
  status: "processing"
} satisfies BibleKnowledgeEntity;

describe("Bible knowledge list", () => {
  test("names the type, status and translation instead of their codes", async () => {
    useI18n().setLocale("en");
    const html = await renderComponent(BibleKnowledgeEntityListCard, {
      props: {
        modelValue: createBibleKnowledgeFilterForm(),
        entities: [jesus],
        pages: { more: false, loading: false, load: () => {} },
        isPending: false,
        isFetching: false,
        errorMessage: "",
        refreshErrorMessage: "",
        filterState: {
          activeCount: { value: 0 },
          hasActiveFilters: { value: false },
          clear: () => {}
        }
      }
    });

    expect(html).toContain("Person");
    expect(html).toContain("Processing");
    expect(html).toContain("English (WEB)");
    expect(html).not.toMatch(/>\s*(person|processing|web)\s*</);
    // The stable id is the editor's field, not a line under every name.
    expect(html).not.toContain("jesus-of-nazareth");
  });
});
