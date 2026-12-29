import { describe, expect, test } from "bun:test";

import { adminTokenCss, contrastRatio, webPalette } from "../src";
import type { WebColorRole, WebPalette } from "../src";

/** Text and the backgrounds it sits on meet WCAG AA (docs/web_design_system.md §8). */
const text = 4.5;
const boundary = 3;

function expectPairs(
  label: string,
  palette: Readonly<Record<string, string>>,
  foregrounds: readonly string[],
  backgrounds: readonly string[],
  minimum: number
) {
  for (const foreground of foregrounds) {
    for (const background of backgrounds) {
      const ratio = contrastRatio(palette[foreground]!, palette[background]!);
      expect(
        { pair: `${label}: ${foreground} on ${background}`, passes: ratio >= minimum },
        `${ratio.toFixed(2)} < ${minimum}`
      ).toEqual({ pair: `${label}: ${foreground} on ${background}`, passes: true });
    }
  }
}

const surfaces: WebColorRole[] = ["background", "surface", "surface-subtle", "surface-hover"];
const statuses = ["success", "warning", "danger", "info"] as const;

describe("admin palette", () => {
  for (const mode of ["light", "dark"] as const) {
    const palette: WebPalette = webPalette[mode];

    test(`${mode}: text roles and the accent read on every surface`, () => {
      expectPairs(mode, palette, ["text", "text-2", "text-3", "accent"], surfaces, text);
      expectPairs(mode, palette, ["text", "accent"], ["accent-soft"], text);
    });

    test(`${mode}: labels on the accent`, () => {
      expectPairs(mode, palette, ["on-accent"], ["accent", "accent-hover"], text);
    });

    test(`${mode}: statuses on their soft colour and on surfaces`, () => {
      for (const status of statuses) {
        expectPairs(mode, palette, [status], [`${status}-soft`, "surface", "background"], text);
        expectPairs(mode, palette, ["text"], [`${status}-soft`], text);
      }
    });

    test(`${mode}: input borders stand out from their surface`, () => {
      expectPairs(mode, palette, ["line-strong"], ["surface", "background"], boundary);
    });
  }

  test("light and dark define the same roles", () => {
    expect(Object.keys(webPalette.dark).sort()).toEqual(Object.keys(webPalette.light).sort());
  });
});

describe("css custom properties", () => {
  test("every admin role is a property in both themes", () => {
    const css = adminTokenCss();
    const [light, dark] = css.split("\n");
    for (const role of Object.keys(webPalette.light)) {
      expect(light).toContain(`--mbc-${role}: `);
      expect(dark).toContain(`--mbc-${role}: `);
    }
    expect(light).toContain("--mbc-size-caption: 13px;");
  });

  test("colours are #rrggbb", () => {
    for (const palette of [webPalette.light, webPalette.dark]) {
      for (const value of Object.values(palette)) {
        expect(value).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });
});
