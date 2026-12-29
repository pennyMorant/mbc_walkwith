import { describe, expect, test } from "bun:test";

const registrationCard = await Bun.file(
  new URL(
    "../src/features/life-posts/components/LifeEventRegistrationsCard.vue",
    import.meta.url
  )
).text();

describe("admin event registration localization", () => {
  test("uses the shared responsive filter layout", () => {
    expect(registrationCard).toContain("<AdminFilterBar");
    expect(registrationCard).toContain("<AdminFilterSelect");
    expect(registrationCard).not.toContain("registration-status-filter");
  });
});
