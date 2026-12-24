import type { LifePost } from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";
import { reactive, ref } from "vue";

import { useLifePostEditorValidation } from "../src/features/life-posts/composables/use_life_post_editor_validation";
import {
  isRegistrationEmailValid,
  isRegistrationPartySizeValid
} from "../src/features/life-posts/life_event_registration_workspace";
import { createLifePostEditorForm } from "../src/features/life-posts/life_post_editor_models";

function editor(post: Partial<LifePost> | null = null) {
  const form = reactive(createLifePostEditorForm());
  const selectedPost = ref(post as LifePost | null);
  const { saveCheck } = useLifePostEditorValidation({
    form,
    selectedPost,
    t: (key) => key
  });
  return { form, saveCheck };
}

describe("life post Save says what is missing", () => {
  test("an empty title is marked only once Save is pressed", () => {
    const { saveCheck } = editor();

    expect(saveCheck.errors.value.title).toEqual([]);
    expect(saveCheck.check()).toBe(false);
    expect(saveCheck.errors.value.title).toEqual(["form.required"]);
  });

  test("times out of order and half an action mark their own fields", () => {
    const { form, saveCheck } = editor();
    form.title = "Fellowship dinner";
    form.startsAt = "2026-08-01T18:00";
    form.endsAt = "2026-08-01T17:00";
    form.ctaUrl = "example.com/register";

    expect(saveCheck.check()).toBe(false);
    expect(saveCheck.errors.value).toEqual({
      title: [],
      status: [],
      endsAt: ["End time must be after start time."],
      ctaLabel: ["form.required"],
      ctaUrl: ["Action URL must start with http or https."]
    });

    form.endsAt = "2026-08-01T20:00";
    form.ctaLabel = "Register";
    form.ctaUrl = "https://example.com/register";
    expect(saveCheck.check()).toBe(true);
  });

  test("Save leaves publishing to Publish", () => {
    const draft = editor({ status: "draft" });
    draft.form.title = "Sunday service";
    draft.form.status = "published";
    expect(draft.saveCheck.check()).toBe(false);
    expect(draft.saveCheck.errors.value.status).toEqual([
      "lifeField.publishWithButton"
    ]);

    const published = editor({ status: "published" });
    published.form.title = "Sunday service";
    published.form.status = "published";
    expect(published.saveCheck.check()).toBe(true);
  });
});

describe("offline registration rules", () => {
  test("a party is a whole number from one to the event's maximum", () => {
    expect(isRegistrationPartySizeValid(1, 4)).toBe(true);
    expect(isRegistrationPartySizeValid(4, 4)).toBe(true);
    expect(isRegistrationPartySizeValid(0, 4)).toBe(false);
    expect(isRegistrationPartySizeValid(5, 4)).toBe(false);
    expect(isRegistrationPartySizeValid(1.5, 4)).toBe(false);
  });

  test("an email may be left out, and one given must be an address", () => {
    expect(isRegistrationEmailValid("  ")).toBe(true);
    expect(isRegistrationEmailValid("guest@example.com")).toBe(true);
    expect(isRegistrationEmailValid("guest@example")).toBe(false);
  });
});
