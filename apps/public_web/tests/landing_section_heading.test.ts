import { readFileSync } from "node:fs";

import { describe, expect, test } from "bun:test";

const component = readFileSync(
  new URL("../src/components/LandingSectionHeading.vue", import.meta.url),
  "utf8"
);

const consumers = [
  "ServiceInfoSection.vue",
  "MissionSection.vue",
  "AppInvitationSection.vue",
  "ScheduleSection.vue",
  "UpcomingEventsSection.vue",
  "PeopleSection.vue",
  "GallerySection.vue",
  "ChurchEntranceSection.vue"
].map((file) =>
  readFileSync(new URL(`../src/components/${file}`, import.meta.url), "utf8")
);

describe("landing section heading", () => {
  test("owns the label, title and introduction of every section", () => {
    expect(component).toContain('class="section-label"');
    expect(component).toContain('<h2 class="section-title">{{ title }}</h2>');
    expect(component).toContain('class="section-intro"');
    // A section without a label shows none, rather than an empty line.
    expect(component).toContain('v-if="eyebrow.trim()"');
  });

  test("is reused by every cream section", () => {
    for (const source of consumers) {
      expect(source).toContain("LandingSectionHeading");
      expect(source).not.toContain('class="eyebrow"');
      expect(source).not.toContain('class="section-label"');
    }
  });
});
