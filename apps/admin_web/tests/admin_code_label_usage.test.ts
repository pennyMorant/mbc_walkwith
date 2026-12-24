import { Glob } from "bun";
import { describe, expect, test } from "bun:test";

// Features whose codes read through their presenters (`codeLabel`), never
// through the shared one-word keys (`t(request.status)`, `optionItems([...])`)
// where the last feature to set "pending" decides what every page shows.
const namedFeatures = [
  "members",
  "users",
  "groups",
  "prayer",
  "care",
  "newcomers",
  "notifications",
  "jobs",
  "audit",
  "discipleship",
  "reading-plans",
  "serving",
  "courses"
];

const root = new URL("../src/features/", import.meta.url).pathname;

async function featureFiles(feature: string) {
  const files: Array<[string, string]> = [];
  for await (const path of new Glob(`${feature}/**/*.{vue,ts}`).scan(root)) {
    files.push([path, await Bun.file(`${root}${path}`).text()]);
  }
  return files;
}

describe("feature code names", () => {
  test.each(namedFeatures)("%s names its codes through its presenters", async (feature) => {
    const files = await featureFiles(feature);
    expect(files.length).toBeGreaterThan(0);
    for (const [path, source] of files) {
      // `t(check.label)` translates backend copy, not a code.
      expect(source, path).not.toMatch(/\bt\([a-zA-Z]+\.(?!label\))[a-zA-Z.]+\)/);
      expect(source, path).not.toContain("optionItems(");
    }
  });
});
