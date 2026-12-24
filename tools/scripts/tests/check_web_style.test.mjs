import { afterEach, describe, expect, test } from "bun:test";

import { checkWebStyle } from "../check_web_style.mjs";
import { removeTemporaryTrees, temporaryTree } from "./fixture_tree.mjs";

afterEach(removeTemporaryTrees);

const page = "apps/admin_web/src/features/sample/pages/SamplePage.vue";
const css = "apps/public_web/src/styles/sample.css";

function check(files) {
  return checkWebStyle({ root: temporaryTree("web-style", files) });
}

const vue = ({ template = "<div />", style = "", script = "" }) =>
  `<script setup lang="ts">\n${script}\n</script>\n\n<template>\n${template}\n</template>\n\n<style scoped>\n${style}\n</style>\n`;

describe("check_web_style", () => {
  test("passes on the admin and public Web", () => {
    const { errors, fileCount } = checkWebStyle();
    expect(errors).toEqual([]);
    expect(fileCount).toBeGreaterThan(100);
  });

  test("passes on token colours, the scale and sentence case", () => {
    const { errors } = check({
      [page]: vue({
        template: '<v-card><v-card-text class="text-caption">Hello</v-card-text></v-card>\n<a href="#admin-main">Skip</a>',
        style: ".x { color: var(--mbc-text-2); font-size: var(--mbc-size-caption); font-weight: 600; }\n.y { font-size: 13px; }",
        script: 'const accent = "#2f6f4f";'
      }),
      [css]: ".z { border: 1px solid var(--mbc-line); font-size: 0.8125rem; }\n/* #ffffff in a comment */"
    });
    expect(errors).toEqual([]);
  });

  test("fails on a hex colour in a style or a template, with its line", () => {
    const { errors } = check({
      [page]: vue({ template: '<v-icon color="#b42318" />', style: ".x {\n  color: #1c1c1a;\n}" }),
      [css]: ".z { background: #fff; }"
    });
    expect(errors).toEqual([
      `${page}:6: colour #b42318 outside the tokens; use a --mbc-* custom property`,
      `${page}:11: colour #1c1c1a outside the tokens; use a --mbc-* custom property`,
      `${css}:1: colour #fff outside the tokens; use a --mbc-* custom property`
    ]);
  });

  test("fails on text under 13 px and on heavy weights", () => {
    const { errors } = check({
      [css]: ".a { font-size: 12px; }\n.b { font-size: 0.75rem; }\n.c { font-weight: 700; }\n.d { font-weight: bold; }"
    });
    expect(errors).toEqual([
      `${css}:1: font-size 12px is under 13 px; use --mbc-size-caption or larger`,
      `${css}:2: font-size 0.75rem is under 13 px; use --mbc-size-caption or larger`,
      `${css}:3: font-weight 700; text is 400, 500 or 600`,
      `${css}:4: font-weight bold; text is 400, 500 or 600`
    ]);
  });

  test("fails on copy set in capitals", () => {
    const { errors } = check({
      [page]: vue({ template: '<div class="text-uppercase">Next</div>', style: ".x { text-transform: uppercase; }" })
    });
    expect(errors).toEqual([
      `${page}:10: text-transform: uppercase sets copy in capitals; write it in sentence case`,
      `${page}:6: text-uppercase sets copy in capitals; write it in sentence case`
    ]);
  });

  test("fails on a v-card inside another v-card, but not on its parts or a sibling", () => {
    const { errors } = check({
      [page]: vue({
        template: [
          "<v-card>",
          "  <v-card-title>One</v-card-title>",
          "  <v-card class=\"inner\" />",
          "  <v-card>",
          "    <v-card-text>Two</v-card-text>",
          "  </v-card>",
          "</v-card>",
          "<v-card>Three</v-card>"
        ].join("\n")
      })
    });
    expect(errors).toEqual([
      `${page}:8: v-card inside another v-card; group the inner part with surface-subtle or a section`,
      `${page}:9: v-card inside another v-card; group the inner part with surface-subtle or a section`
    ]);
  });

  test("fails on a retired --admin-* property but keeps the table measures", () => {
    const { errors } = check({
      [css]: ".a { border-color: var(--admin-border-subtle); }\n.b { height: var(--admin-table-row-height); }"
    });
    expect(errors).toEqual([`${css}:1: --admin-border-subtle is retired; use the --mbc-* token`]);
  });
});
