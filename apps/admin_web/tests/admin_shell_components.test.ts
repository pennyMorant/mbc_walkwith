import { describe, expect, test } from "bun:test";

const read = (path: string) => Bun.file(new URL(`../src/${path}`, import.meta.url)).text();

describe("admin shell copy", () => {
  test("every admin locale has the same shell words", async () => {
    const { shellMessages } = await import("../src/core/i18n/shell_messages");
    const english = Object.keys(shellMessages.en).sort();
    for (const locale of ["es", "zh-Hans", "zh-Hant"] as const) {
      expect(Object.keys(shellMessages[locale]).sort()).toEqual(english);
      for (const key of english) {
        expect(shellMessages[locale][key]?.trim()).toBeTruthy();
      }
    }
    expect(shellMessages.en["shell.account"]).toContain("{name}");
  });

  test("the language menus name each language in itself", async () => {
    for (const path of ["layouts/AdminAccountMenu.vue", "features/auth/components/AuthPageFrame.vue"]) {
      const source = await read(path);
      expect(source).toContain('v-for="option in supportedLocales"');
      expect(source).toContain(':lang="option.value"');
    }
  });
});

describe("admin navigation", () => {
  test("items are links, the open page is marked, and folded groups are remembered", async () => {
    const navigation = await read("layouts/AdminNavigation.vue");

    expect(navigation).toContain("<router-link");
    expect(navigation).toContain("aria-current");
    expect(navigation).toContain('const storageKey = "mbc_admin_nav_folded"');
    expect(navigation).toContain("holdsActive");
    expect(navigation).toContain(":aria-expanded");
    // Until someone chooses, only System is folded.
    expect(navigation).toContain('const foldedAtFirst = ["system"]');
    // The open page's group cannot fold, so pressing it saves nothing.
    expect(navigation).toContain("if (holdsActive(group)) return;");
  });
});

describe("admin compact controls", () => {
  test("a filter select reads its name before the choice and marks a set filter", async () => {
    const select = await read("core/ui/AdminFilterSelect.vue");

    expect(select).toContain('t("filters.prefix")');
    expect(select).toContain(":prefix=\"prefix\"");
    expect(select).toContain(":aria-label=\"label\"");
    expect(select).toContain("admin-filter-select--set");
    expect(select).toContain("VAutocomplete");
  });

  test("the input of a focused picker keeps its width, so typed text shows", async () => {
    const select = await read("core/ui/AdminFilterSelect.vue");
    const zeroWidth = [...select.matchAll(/([^{}]+)\{\s*width: 0;/g)].flatMap((rule) =>
      rule[1]!.replace(/\/\*[\s\S]*?\*\//g, "").split(",").map((part) => part.trim())
    );

    expect(zeroWidth.length).toBeGreaterThan(0);
    for (const selector of zeroWidth) {
      expect(selector).toMatch(/\.v-select\b|\.v-field:not\(\.v-field--focused\)/);
    }
  });

  test("a status badge takes a tone, not a colour", async () => {
    const badge = await read("core/ui/AdminStatusBadge.vue");

    expect(badge).toContain('"accent" | "danger" | "info" | "neutral" | "success" | "warning"');
    expect(badge).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });

  test("a section is titled space, not another card", async () => {
    const section = await read("core/ui/AdminSection.vue");

    expect(section).not.toContain("<v-card");
    expect(section).toContain("var(--mbc-space-2xl)");
  });
});
