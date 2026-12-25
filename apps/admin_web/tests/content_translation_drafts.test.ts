import { usePageHarness } from "./support/page_harness";
import { renderComponent } from "./support/render_vue";

import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { describe, expect, test } from "bun:test";
import { createPinia } from "pinia";
import type { Component } from "vue";

import {
  withoutSavedDraft,
  withTranslationDraft,
  type TranslationDrafts
} from "../src/features/content-localization/translation_drafts";
import { useLifePostsPageController } from "../src/features/life-posts/composables/use_life_posts_page_controller";
import { useSermonDiscussionGuidesPage } from "../src/features/sermon-discussion-guides/composables/use_sermon_discussion_guides_page";
import { useSermonsPageController } from "../src/features/sermons/composables/use_sermons_page_controller";

const api = usePageHarness();
const load = async (path: string) =>
  ((await import(`../src/features/${path}`)) as { default: Component }).default;
const times = { createdAt: "2026-05-01T00:00:00.000Z", updatedAt: "2026-05-01T00:00:00.000Z" };

test("a typed translation is a draft until it is typed back or saved", () => {
  const typed = withTranslationDraft({}, "en", "title", "Picnic", "野餐");
  expect(typed).toEqual({ en: { title: "Picnic" } });
  expect(withTranslationDraft(typed, "en", "title", "野餐", "野餐")).toEqual({});
  expect(withoutSavedDraft(typed, "en", { title: "Picnic" })).toEqual({});
  const later = withTranslationDraft(typed, "en", "title", "Church picnic", "野餐");
  expect(withoutSavedDraft(later, "en", { title: "Picnic" })).toEqual(later);
});

test("the card shows the typed translation over the text it was filled with", async () => {
  const html = await renderComponent(
    await load("content-localization/components/ContentLocalizationCard.vue"),
    {
      props: {
        resourceType: "sermon", resourceId: "a", revision: 1, canEdit: true,
        canUseAi: true, fields: { title: "恩典", summary: "摘要" },
        drafts: { en: { title: "Typed English title" } }
      },
      plugins: [createPinia(), { install: (app) => app.use(VueQueryPlugin, { queryClient: new QueryClient() }) }]
    }
  );
  expect(html).toContain("Typed English title");
  expect(html).toContain("摘要");
  expect(html).not.toContain("恩典");
});

const sermon = (id: string) => ({
  id, revision: 1, title: id, sourceLocale: "zh-Hans", speaker: "Pastor",
  sermonDate: "2026-05-03", series: null, topics: [], primaryReference: null,
  summary: null, transcript: null, reviewMarkdown: null, outline: [],
  references: [], status: "draft", audio: { status: "missing" }, ...times
});
const post = (id: string) => ({
  id, revision: 1, sourceLocale: "zh-Hans", type: "sunday", title: id, body: "",
  meta: "", iconName: "church", startsAt: null, endsAt: null, visibility: "public",
  imageMediaId: null, imageUrl: null, sort: 0, ctaLabel: null, ctaUrl: null,
  registrationEnabled: false, registrationCapacity: null, registrationDeadline: null,
  registrationAllowCancellation: true, registrationMaxPartySize: 1, status: "draft",
  publishedAt: null, ...times
});
const guide = (id: string) => ({
  id, revision: 1, sermonId: "s", sourceLocale: "zh-Hans", title: id, summary: "",
  status: "draft", audienceType: "public", audienceId: null, questions: [],
  actionSteps: [], prayerPrompts: [], generatedMetadata: {}, ...times
});

describe("a typed translation is an unsaved change of its page", () => {
  type Page = {
    editor: { isDirty: { value: boolean }; confirmOpen: { value: boolean }; confirmDiscard: () => void };
    translationDrafts: { value: TranslationDrafts };
  };
  /** Types a translation on record a, then opens record b. */
  function expectGuarded(page: Page, open: (id: string) => void, close: () => void) {
    open("a");
    expect(page.editor.isDirty.value).toBe(false);
    page.translationDrafts.value = { en: { title: "Typed" } };
    expect(page.editor.isDirty.value).toBe(true);
    close();
    expect(page.editor.confirmOpen.value).toBe(true);
    page.editor.confirmDiscard();
    open("b");
    expect(page.translationDrafts.value).toEqual({});
    expect(page.editor.isDirty.value).toBe(false);
  }

  test("sermons", () => {
    const page = api.runController(useSermonsPageController);
    expectGuarded(page, (id) => page.openSermon(sermon(id) as never), () => (page.detailDrawer.value = false));
  });

  test("life posts", () => {
    const page = api.runController(useLifePostsPageController);
    expectGuarded(page, (id) => page.openPost(post(id) as never), () => (page.drawer.value = false));
  });

  test("discussion guides, and saving the guide keeps it", async () => {
    api.on("PATCH /sermon-discussion-guides/b", ({ body }) => ({
      ...guide("b"), ...(body as object), revision: 2
    }));
    const page = api.runController(useSermonDiscussionGuidesPage);
    expectGuarded(page, (id) => page.selectGuide(guide(id) as never), page.newGuide);
    page.translationDrafts.value = { en: { title: "Typed" } };
    page.guideForm.title = "Saved";
    page.saveGuide();
    await api.settle(40);
    expect(page.selectedGuide.value?.title).toBe("Saved");
    expect(page.translationDrafts.value).toEqual({ en: { title: "Typed" } });
    expect(page.editor.isDirty.value).toBe(true);
  });

  test.each([
    "sermons/pages/SermonsPage.vue",
    "life-posts/pages/LifePostsPage.vue",
    "sermon-discussion-guides/pages/SermonDiscussionGuidesPage.vue"
  ])("%s gives every record a card of its own, with the page's drafts", async (path) => {
    const source = await Bun.file(new URL(`../src/features/${path}`, import.meta.url)).text();
    const card = source.slice(source.indexOf("<ContentLocalizationCard")).split("/>")[0]!;
    expect(card).toMatch(/:key="selected(Sermon|Post|Guide)\.id"/);
    expect(card).toContain('v-model:drafts="translationDrafts"');
  });
});
