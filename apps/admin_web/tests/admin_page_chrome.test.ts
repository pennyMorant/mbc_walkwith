import { describe, expect, test } from "bun:test";

const srcRoot = new URL("../src", import.meta.url).pathname;
const read = (path: string) =>
  Bun.file(new URL(`../src/${path}`, import.meta.url)).text();

async function sourcesMatching(pattern: string) {
  const paths = [...new Bun.Glob(pattern).scanSync({ cwd: srcRoot, absolute: true })];
  return Promise.all(
    paths.map(async (path) => ({ path, source: await Bun.file(path).text() }))
  );
}

function headerActions(source: string) {
  return source.match(/<AdminPageHeader[\s\S]*?<\/AdminPageHeader>/)?.[0] ?? "";
}

describe("admin page chrome", () => {
  test("buttons read in sentence case in every language", async () => {
    const styles = await read("styles/vuetify.css");
    // Buttons in the page and in menus and dialogs, which Vuetify moves out
    // of the app element into the overlay container.
    const rule = styles.match(/:is\(\.v-application, \.v-overlay-container\) \.v-btn \{[^}]*\}/)?.[0] ?? "";

    expect(rule).toContain("text-transform: none");
    expect(rule).toContain("letter-spacing: 0");
    for (const { source } of await sourcesMatching("**/*.{vue,css}")) {
      expect(source).not.toContain("text-uppercase");
      expect(source).not.toContain("text-transform: uppercase");
    }
  });

  test("the top bar does not repeat the page title on wide screens", async () => {
    const shell = await read("layouts/AdminShell.vue");
    const title = shell.match(/<v-app-bar-title[\s\S]*?<\/v-app-bar-title>/)?.[0] ?? "";

    expect(title).toContain('v-if="mobile"');
    expect(title).toContain("barTitleVisible");
    expect(shell).toContain("mobile.value && !pageHeaderInView.value");
  });

  test("a hidden top-bar title is not painted behind the page's own title", async () => {
    const shell = await read("layouts/AdminShell.vue");
    const rule = (selector: string) => {
      const start = shell.indexOf(`${selector} {`);
      return shell.slice(start, shell.indexOf("}", start));
    };

    expect(rule(".admin-app-bar__title")).toContain("visibility: hidden");
    expect(rule(".admin-app-bar__title")).toContain("visibility 0s linear 150ms");
    expect(rule(".admin-app-bar__title--visible")).toContain("visibility: visible");
  });

  test("page headers report whether their title is on screen", async () => {
    const [header, dashboardPage, visibility] = await Promise.all([
      read("core/ui/AdminPageHeader.vue"),
      read("features/dashboard/pages/DashboardPage.vue"),
      read("core/ui/use_page_header_visibility.ts")
    ]);

    expect(header).toContain("usePageHeaderVisibility(titleElement)");
    expect(header).toContain('<h1 ref="titleElement"');
    // The dashboard's greeting is a page header like every other page's.
    expect(dashboardPage).toContain('<AdminPageHeader :title="greeting"');
    expect(visibility).toContain("rootMargin: `-${density.toolbarHeight}px");
    expect(visibility).toContain("setPageHeaderInView(true)");
  });

  test("a page header has at most one filled action and a secondary refresh", async () => {
    const refresh = await read("core/ui/AdminRefreshButton.vue");
    expect(refresh).toContain('variant="outlined"');
    expect(refresh).not.toContain('color="primary"');

    for (const { path, source } of await sourcesMatching("features/**/pages/*.vue")) {
      const header = headerActions(source);
      const buttons = header.match(/<v-btn[\s\S]*?>/g) ?? [];
      const filled = buttons.filter(
        (button) => !/variant="/.test(button) || /variant="(flat|elevated)"/.test(button)
      );
      expect({ path, filled: filled.length <= 1 }).toEqual({ path, filled: true });
      const exports = buttons.filter((button) => button.includes("mdi-download"));
      for (const button of exports) {
        expect({ path, secondary: /variant="(tonal|text|outlined)"/.test(button) })
          .toEqual({ path, secondary: true });
      }
    }
  });
});
