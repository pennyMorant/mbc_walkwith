import { existsSync, readdirSync, readFileSync } from "node:fs";

import { describe, expect, test } from "bun:test";

import { createLandingDocumentMetadata } from "../src/core/document_metadata";
import { stepGalleryIndex } from "../src/core/gallery_navigation";
import { splitMissionPhrases } from "../src/core/mission_phrases";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const listed = (dir: string, extension: string) =>
  readdirSync(new URL(`../${dir}`, import.meta.url))
    .filter((file) => file.endsWith(extension))
    .map((file) => ({ file, source: read(`${dir}/${file}`) }));

const app = read("src/App.vue");
const nav = read("src/components/LandingNav.vue");
const hero = read("src/components/HeroSection.vue");
const visitBar = read("src/components/HeroVisitDetails.vue");
const appSection = read("src/components/AppInvitationSection.vue");
const footer = read("src/components/ContactFooter.vue");
const languageMenu = read("src/components/LandingLanguageMenu.vue");
const gallery = read("src/components/GallerySection.vue");
const mediaImage = read("src/components/LandingMediaImage.vue");
const loadState = read("src/components/LandingLoadState.vue");
const loadBackdrop = read("src/components/LandingLoadBackdrop.vue");
const reveal = read("src/core/scroll_reveal.ts");
const indexHtml = read("index.html");
const components = listed("src/components", ".vue");
const stylesheets = listed("src/styles", ".css");
const styles = stylesheets.map((sheet) => sheet.source).join("\n");
const styleOf = (file: string) => stylesheets.find((sheet) => sheet.file === file)?.source ?? "";
const componentStyles = components
  .map(({ source }) => source.match(/<style[\s\S]*?<\/style>/g)?.join("\n") ?? "")
  .join("\n");
const sectionComponents = components.filter(({ file }) =>
  /Section\.vue$/.test(file) && file !== "HeroSection.vue"
);

describe("page frame", () => {
  test("puts the language menu in the fixed top bar, not a Vuetify app bar", () => {
    expect(app).toContain("<LandingNav");
    expect(app).toContain("<template #language>");
    expect(app).toContain('@change="setLocale"');
    expect(nav).toContain('<slot name="language" />');
    expect(languageMenu).toContain("mdi-translate");
    expect(nav + languageMenu).not.toContain("v-app-bar");
    expect(styleOf("nav.css")).toMatch(/\.landing-nav \{\n  position: fixed;/);
    expect(styleOf("base.css")).toContain("--landing-nav-height: 64px;");
  });

  test("keeps the phone menu, with 'I'm new' outside it", () => {
    expect(nav).toContain('aria-controls="landing-nav-menu"');
    expect(nav).toContain(':aria-expanded="menuOpen"');
    expect(nav).toContain('event.key === "Escape"');
    expect(nav.indexOf('class="landing-nav__primary"')).toBeLessThan(
      nav.indexOf('id="landing-nav-menu"')
    );
    expect(styleOf("nav.css")).toContain("@media (max-width: 767px)");
    // It waits for the first screen's own button on upright phones only: on
    // its side a phone does not reach that button.
    expect(styleOf("nav.css")).toMatch(
      /\(orientation: portrait\) \{\n  \.landing-nav:not\(\.landing-nav--page\) \.landing-nav__primary/
    );
  });

  test("measures its surface again when new content moves the first screen", () => {
    expect(nav).toMatch(/watch\(\(\) => props\.identity, remeasure, \{ flush: "post" \}\)/);
  });

  test("provides a localized keyboard path to the main content and visible focus", () => {
    expect(app).toContain('class="landing-skip-link"');
    expect(app).toContain('href="#main-content"');
    expect(app).toContain('id="main-content"');
    expect(app).toContain('tabindex="-1"');
    expect(styleOf("base.css")).toContain(".landing-skip-link:focus");
    expect(styleOf("base.css")).toContain(
      ":focus-visible {\n  outline: 2px solid var(--landing-focus);\n  outline-offset: 2px;"
    );
  });

  test("declares the dark first screen and the light page to the browser", () => {
    expect(indexHtml).toContain('<meta name="color-scheme" content="dark light" />');
    expect(styleOf("hero.css")).toContain("color-scheme: dark;");
    expect(styleOf("footer.css")).toContain("color-scheme: dark;");
    expect(styleOf("base.css")).toContain("color-scheme: light;");
  });

  test("lays the page on one 1120 column with the design-system margins", () => {
    expect(styleOf("base.css")).toContain("--landing-column: 1120px;");
    expect(styleOf("base.css")).toContain(
      "width: min(var(--landing-column), 100% - 2 * var(--landing-gutter));"
    );
    expect(styleOf("base.css")).toContain("--landing-gutter: 32px;");
    expect(styleOf("base.css")).toContain("--landing-gutter: 20px;");
  });
});

describe("first screen", () => {
  test("uses stable action identity and one primary action", () => {
    expect(hero).toContain(':key="action.id"');
    expect(hero).not.toContain(':key="action.href"');
    expect(hero.match(/variant="flat"/g)).toHaveLength(1);
    expect(hero).toContain('v-if="serviceTimes"');
  });

  test("shows the logo once, in the top bar, with no ornament over it", () => {
    const logos = components.flatMap(({ source }) => source.match(/identity\.logoUrl/g) ?? []);
    expect(logos).toHaveLength(1);
    expect(nav).toContain("identity.logoUrl");
    expect(hero).not.toContain("hero-cross");
    expect(hero).toContain('v-if="kicker"');
  });

  test("hides each visit item whose fact is unset, and the bar when none is", () => {
    expect(hero).toContain('v-if="showVisit"');
    expect(hero).toContain("hasVisitDetails(props.visit)");
    expect(visitBar).toContain('v-if="visit.times.length"');
    expect(visitBar).toContain('v-if="visit.address || visit.directions"');
    expect(visitBar).toContain('v-if="visit.contacts.length"');
    // The bar shows the facts as returned; it builds no tel:, mailto: or map links.
    expect(visitBar).not.toMatch(/tel:|mailto:|maps\./);
  });

  test("keeps the three mission directions separate in every supported language", () => {
    expect(splitMissionPhrases("Make disciples, send workers, lead people to Christ")).toEqual([
      "Make disciples",
      "Send workers",
      "Lead people to Christ"
    ]);
    expect(splitMissionPhrases("Formar discípulos, enviar obreros y guiar personas a Cristo")).toEqual([
      "Formar discípulos",
      "Enviar obreros",
      "Guiar personas a Cristo"
    ]);
    expect(splitMissionPhrases("造就门徒，差派工人，领人归主")).toEqual([
      "造就门徒",
      "差派工人",
      "领人归主"
    ]);
  });
});

describe("cream page and footer", () => {
  test("has no uppercase eyebrow over the headings", () => {
    expect(styles + componentStyles).not.toContain("text-transform: uppercase");
    expect(styles).not.toContain(".eyebrow");
    for (const { source } of components) {
      expect(source).not.toContain('class="eyebrow"');
    }
    expect(styleOf("buttons.css")).toMatch(/\.v-btn \{\n  letter-spacing: 0;\n  text-transform: none;/);
  });

  test("shows the App as words and store links, with no imitation screens", () => {
    expect(appSection).not.toMatch(/previewItems|previewTitle|phone-/);
    expect(styles).not.toContain("phone-");
    expect(app).toContain("plan.sections.has('app')");
  });

  test("makes the footer the contact destination, repeating the facts", () => {
    expect(footer).toContain('id="contact"');
    expect(footer).toContain("visit.times");
    expect(footer).toContain("visit.address");
    expect(footer).toContain("visit.directions");
    expect(footer).toContain("props.visit.contacts");
    expect(footer).toContain("localeOptions");
  });
});

describe("motion", () => {
  test("opens on the content, with no intro to wait through", () => {
    expect(app).toContain('import { MotionConfig } from "motion-v"');
    expect(app).toContain('<MotionConfig reduced-motion="user">');
    expect(app).not.toContain("OpeningIntro");
    expect(app).not.toContain("sessionStorage");
  });

  test("never hides section content until it is scrolled to", () => {
    for (const { file, source } of sectionComponents) {
      expect({ file, hidden: /whileInView|:initial=/.test(source) }).toEqual({ file, hidden: false });
    }
    // The reveal plays only while scrolling, for content entering from below,
    // and not under reduced motion; nothing is hidden up front.
    expect(reveal).toContain("enteringFromBelow");
    expect(reveal).toContain("performance.now() - lastScrollAt");
    expect(reveal).toContain("prefers-reduced-motion: reduce");
    expect(styles).not.toMatch(/\[data-reveal\]|\.reveal\s*\{/);
    expect(styleOf("motion.css")).toContain("@media (prefers-reduced-motion: reduce)");
    expect(styleOf("motion.css")).toContain("@media print");
  });

  test("animates only transform and opacity", () => {
    expect(styles + componentStyles).not.toMatch(/transition:\s*all|transition-property:\s*all/);
    const animated = (styles + componentStyles).match(/transition(?:-property)?:[^;]+;/g) ?? [];
    for (const rule of animated) {
      const properties = rule
        .replace(/transition(?:-property)?:/, "")
        .split(",")
        .map((part) => part.trim().split(/\s+/)[0]);
      for (const property of properties) {
        expect(["transform", "opacity", "none"]).toContain(property!.replace(";", ""));
      }
    }
  });
});

describe("tokens and media", () => {
  test("takes every colour from the tokens", () => {
    const hex = /#[0-9a-f]{3,8}\b/i;
    const literal = /\b(?:rgba?|hsla?)\(/;
    for (const sheet of stylesheets) {
      expect({ file: sheet.file, hex: hex.test(sheet.source), literal: literal.test(sheet.source) }).toEqual({
        file: sheet.file,
        hex: false,
        literal: false
      });
    }
    expect(hex.test(componentStyles)).toBe(false);
    expect(literal.test(componentStyles)).toBe(false);
    expect(literal.test(read("src/plugins/vuetify.ts"))).toBe(false);
  });

  test("sets type from the public scale, nothing under 13 px", () => {
    const sizes = (styles + componentStyles).match(/font-size:\s*[^;]+;/g) ?? [];
    for (const size of sizes) {
      const px = /(\d+)px/.exec(size);
      if (px) expect(Number(px[1])).toBeGreaterThanOrEqual(13);
      else expect(size).toMatch(/var\(--mbc-public-/);
    }
  });

  test("splits the styles by part", () => {
    expect(existsSync(new URL("../src/styles.css", import.meta.url))).toBe(false);
    const index = styleOf("index.css");
    for (const part of ["base", "nav", "hero", "visit", "sections", "gallery", "footer", "motion"]) {
      expect(index).toContain(`@import "./${part}.css";`);
    }
  });

  test("gives every image its size, so the page does not shift", () => {
    for (const { file, source } of components) {
      for (const tag of source.match(/<img[\s\S]*?\/>/g) ?? []) {
        expect({ file, sized: /:?width=/.test(tag) && /:?height=/.test(tag) }).toEqual({ file, sized: true });
      }
      for (const tag of source.match(/<LandingMediaImage[\s\S]*?\/>/g) ?? []) {
        expect({ file, sized: /:width=/.test(tag) && /:height=/.test(tag) }).toEqual({ file, sized: true });
      }
    }
  });

  test("uses a shared visual fallback without changing media ownership", () => {
    expect(mediaImage).toContain('@error="failed = true"');
    expect(mediaImage).not.toContain("fetch(");
    expect(mediaImage).not.toContain("@/core/api/");
  });

  test("keeps components within the line limit", () => {
    for (const { file, source } of components) {
      expect({ file, lines: source.split("\n").length <= 300 }).toEqual({ file, lines: true });
    }
  });
});

describe("loading and language refresh", () => {
  test("preserves loaded content while a locale refresh stays recoverable", () => {
    expect(app).toContain(':is-loading="isLoading"');
    expect(app).toContain("hasError ? t('refreshError') : ''");
    expect(app).toContain('@retry="retry"');
    expect(languageMenu).toContain("landing-language-error");
  });

  test("keeps the language choice while the first request is pending or failed", () => {
    expect(app.indexOf('class="landing-load-language"')).toBeGreaterThan(
      app.indexOf('<main v-else class="landing-main">')
    );
    expect(loadState).toContain(':aria-busy="isLoading"');
    expect(loadState).toContain(":role=\"isLoading ? 'status' : 'alert'\"");
  });

  test("rings keyboard focus in the light colour on every forest surface", () => {
    const [, selectors] =
      styleOf("base.css").match(/([^{}]+)\{\s*--landing-focus: var\(--mbc-forest-text\)/) ?? [];
    for (const surface of [".hero", ".site-footer", ".landing-load-state", ".landing-load-language"]) {
      expect(selectors).toContain(`${surface},`);
    }
  });

  test("uses a presentation-only loading outline without fake content", () => {
    expect(loadState).toContain("LandingLoadBackdrop");
    expect(loadBackdrop).toContain('aria-hidden="true"');
    expect(loadBackdrop).not.toContain("fetch(");
    expect(loadBackdrop).not.toContain("href=");
    expect(loadState).toContain("prefers-reduced-motion: reduce");
  });
});

describe("share metadata and gallery", () => {
  test("builds locale-aware share and search metadata from landing content", () => {
    const metadata = createLandingDocumentMetadata(
      {
        hero: { imageUrl: "/hero.jpg" },
        identity: {
          englishName: "Example Church",
          logoUrl: "/logo.png",
          mission: "Formar discípulos, enviar obreros y guiar personas a Cristo",
          name: "Iglesia de Ejemplo"
        },
        locale: "es",
        updatedAt: "2026-10-21T00:00:00.000Z"
      },
      "https://example.org/?intro=1#mission"
    );

    expect(metadata.canonicalUrl).toBe("https://example.org/");
    expect(metadata.description).toBe(
      "Iglesia de Ejemplo. Formar discípulos, enviar obreros y guiar personas a Cristo."
    );
    expect(metadata.openGraphLocale).toBe("es_US");
    expect(metadata.iconUrl).toContain("https://example.org/logo.png?v=");
    expect(metadata.shareImageUrl).toContain("https://example.org/hero.jpg?v=");
    expect(metadata.structuredData).toMatchObject({
      "@type": "Church",
      name: "Iglesia de Ejemplo",
      url: "https://example.org/"
    });
  });

  test("uses the public logo when no hero share image is configured", () => {
    const metadata = createLandingDocumentMetadata(
      {
        hero: { imageUrl: "" },
        identity: {
          englishName: "Example Church",
          logoUrl: "/logo.png",
          mission: "造就门徒，差派工人，领人归主。",
          name: "示例教会"
        },
        locale: "zh-Hans",
        updatedAt: "2026-10-21T00:00:00.000Z"
      },
      "https://example.org/"
    );

    expect(metadata.description).toBe("示例教会，造就门徒，差派工人，领人归主。");
    expect(metadata.shareImageUrl).toBe(metadata.iconUrl);
  });

  test("provides cyclic keyboard-friendly gallery navigation", () => {
    expect(stepGalleryIndex(0, 3, -1)).toBe(2);
    expect(stepGalleryIndex(2, 3, 1)).toBe(0);
    expect(stepGalleryIndex(0, 0, 1)).toBe(-1);
    expect(gallery).toContain('event.key === "ArrowLeft"');
    expect(gallery).toContain('event.key === "ArrowRight"');
    expect(gallery).toMatch(/<v-dialog[^>]*:aria-label="gallery\.title/);
  });
});
