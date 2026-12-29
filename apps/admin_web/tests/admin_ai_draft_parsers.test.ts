import { describe, expect, test } from "bun:test";

import { notificationDraftFromMarkdown } from "../src/features/life-posts/composables/use_life_post_ai_drafts";

describe("admin AI draft parsers", () => {
  test("parses stable and Markdown-section notification formats", () => {
    expect(
      notificationDraftFromMarkdown(
        "Title: Sunday Service\nBody: Join us at 10 AM."
      )
    ).toEqual({
      title: "Sunday Service",
      body: "Join us at 10 AM."
    });
    expect(
      notificationDraftFromMarkdown(
        "## Title\nSunday Service\n## Body\nJoin us for worship."
      )
    ).toEqual({
      title: "Sunday Service",
      body: "Join us for worship."
    });
  });
});
