import { describe, expect, test } from "bun:test";
import { reactive } from "vue";

import { formMessages } from "../src/core/i18n/form_messages";
import { useFormCheck } from "../src/core/ui/use_form_check";

function lessonCheck() {
  const form = reactive({ title: "", startsAt: "" });
  const check = useFormCheck(() => ({
    title: form.title.trim() ? null : "Fill this in.",
    startsAt: form.startsAt ? null : "Choose one."
  }));
  return { form, ...check };
}

describe("checking a form when Save is pressed", () => {
  test("shows nothing until the first press", () => {
    const { ready, errors } = lessonCheck();

    expect(ready.value).toBe(false);
    expect(errors.value).toEqual({ title: [], startsAt: [] });
  });

  test("a press on an unready form stops the save and names each field", () => {
    const { check, errors } = lessonCheck();

    expect(check()).toBe(false);
    expect(errors.value).toEqual({
      title: ["Fill this in."],
      startsAt: ["Choose one."]
    });
  });

  test("messages follow the fields as they are corrected", () => {
    const { form, check, errors } = lessonCheck();
    check();

    form.title = "Gospel and grace";

    expect(errors.value).toEqual({ title: [], startsAt: ["Choose one."] });
  });

  test("a ready form saves and clears the messages", () => {
    const { form, check, errors } = lessonCheck();
    check();
    form.title = "Gospel and grace";
    form.startsAt = "2026-06-07T10:00";

    expect(check()).toBe(true);
    form.title = "";
    expect(errors.value.title).toEqual([]);
  });

  test("reset hides the messages when a form is opened afresh", () => {
    const { check, reset, errors } = lessonCheck();
    check();

    reset();

    expect(errors.value).toEqual({ title: [], startsAt: [] });
  });

  test("every locale has the shared field messages", () => {
    for (const messages of Object.values(formMessages)) {
      expect(Object.keys(messages).sort()).toEqual(["form.choose", "form.required"]);
      expect(Object.values(messages).every((text) => text.length > 0)).toBe(true);
    }
  });
});
