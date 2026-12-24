import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The admin Web and the public Web take colours, type and shape from
// packages/ui_tokens (docs/web_design_system.md). This check keeps the Vue
// templates and styles of both apps on that source:
//
// - no hex colour outside the tokens: a colour is a --mbc-* custom property
//   (or a Vuetify theme colour, which the tokens fill);
// - no text under 13 px (docs/web_design_system.md §2);
// - no heavy weights: 400, 500 or 600, and 650 for public headings (§2);
// - no upper-case tricks: copy is in sentence case (§7);
// - no v-card inside another v-card in one template (§4);
// - no retired --admin-* custom property, except the table measures the app
//   styles define themselves.
const repositoryRoot = path.resolve(import.meta.dirname, "../..");

export const webSources = ["apps/admin_web/src", "apps/public_web/src"];

// Custom properties the app styles define and read, not retired names.
const ownAdminProperties = /^--admin-table-/;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return walk(fullPath);
    }
    return /\.(vue|css)$/.test(entry.name) ? [fullPath] : [];
  });
}

// Blanks the given ranges (keeping line breaks), so offsets and line numbers
// still point at the original source.
function blank(source, ranges) {
  const out = source.split("");
  for (const [from, to] of ranges) {
    for (let index = from; index < to; index += 1) {
      if (out[index] !== "\n") {
        out[index] = " ";
      }
    }
  }
  return out.join("");
}

function rangesOf(source, pattern) {
  return [...source.matchAll(pattern)].map((match) => [match.index, match.index + match[0].length]);
}

// The parts of a file whose look this check reads: a .vue file without its
// <script> blocks, a .css file whole; comments are blanked in both.
function lookOnly(file, source) {
  const scripts = file.endsWith(".vue") ? rangesOf(source, /<script\b[\s\S]*?<\/script>/g) : [];
  const comments = [
    ...rangesOf(source, /\/\*[\s\S]*?\*\//g),
    ...rangesOf(source, /<!--[\s\S]*?-->/g)
  ];
  return blank(source, [...scripts, ...comments]);
}

function templateOf(file, look) {
  if (!file.endsWith(".vue")) {
    return "";
  }
  const start = look.search(/<template\b/);
  if (start === -1) {
    return "";
  }
  const styles = rangesOf(look, /<style\b[\s\S]*?<\/style>/g);
  return blank(look, [[0, start], ...styles]);
}

function lineOf(source, index) {
  return source.slice(0, index).split("\n").length;
}

function pixels(value, unit) {
  const number = Number(value);
  return unit === "px" ? number : number * 16;
}

export function checkWebStyle({ root = repositoryRoot, sources = webSources } = {}) {
  const errors = [];
  let fileCount = 0;

  for (const source of sources) {
    const dir = path.join(root, source);
    if (!existsSync(dir)) {
      continue;
    }
    for (const file of walk(dir).sort()) {
      fileCount += 1;
      const relative = path.relative(root, file).split(path.sep).join("/");
      const text = readFileSync(file, "utf8");
      const look = lookOnly(file, text);
      const report = (index, message) => errors.push(`${relative}:${lineOf(text, index)}: ${message}`);

      for (const match of look.matchAll(/#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b(?![\w-])/g)) {
        // A URL fragment or a character reference is not a colour.
        const before = look.slice(Math.max(0, match.index - 1), match.index);
        if (/[\w/&-]/.test(before)) {
          continue;
        }
        report(match.index, `colour ${match[0]} outside the tokens; use a --mbc-* custom property`);
      }

      for (const match of look.matchAll(/font-size\s*:\s*([0-9.]+)(px|rem)\b/g)) {
        if (pixels(match[1], match[2]) < 13) {
          report(match.index, `font-size ${match[1]}${match[2]} is under 13 px; use --mbc-size-caption or larger`);
        }
      }

      for (const match of look.matchAll(/font-weight\s*:\s*(700|800|900|bold|bolder)\b/g)) {
        report(match.index, `font-weight ${match[1]}; text is 400, 500 or 600`);
      }

      for (const match of look.matchAll(/text-transform\s*:\s*uppercase/g)) {
        report(match.index, `${match[0]} sets copy in capitals; write it in sentence case`);
      }

      for (const match of look.matchAll(/var\(\s*(--admin-[\w-]+)/g)) {
        if (!ownAdminProperties.test(match[1])) {
          report(match.index, `${match[1]} is retired; use the --mbc-* token`);
        }
      }

      const template = templateOf(file, look);
      for (const match of template.matchAll(/\btext-(?:uppercase|overline)\b/g)) {
        report(match.index, `${match[0]} sets copy in capitals; write it in sentence case`);
      }

      let depth = 0;
      for (const match of template.matchAll(/<(\/?)v-card(?=[\s>/])([^>]*?)(\/?)>/g)) {
        if (match[1]) {
          depth = Math.max(0, depth - 1);
          continue;
        }
        if (depth > 0) {
          report(match.index, "v-card inside another v-card; group the inner part with surface-subtle or a section");
        }
        if (!match[3]) {
          depth += 1;
        }
      }
    }
  }

  return { errors, fileCount };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { errors, fileCount } = checkWebStyle();
  if (errors.length > 0) {
    console.error(errors.map((error) => `error: ${error}`).join("\n"));
    process.exit(1);
  }

  console.log(`Web style ok: ${fileCount} Vue and CSS file(s) in the admin and public Web use the tokens.`);
}
