import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

// Hard line limits from docs/agent-workflow/code_splitting.md.
const root = path.resolve(import.meta.dirname, "../..");
const mobileRoot = path.join(root, "apps/mobile");

// Generated code and static data catalogs are exempt.
const exempt = [
  /\.g\.dart$/,
  /^lib\/l10n\//,
  /^lib\/features\/bible\/data\/bible_catalog_[a-z_]+\.dart$/
];

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return walk(fullPath);
    }
    return entry.name.endsWith(".dart") ? [fullPath] : [];
  });
}

function limitFor(rel) {
  const parts = rel.split("/");
  const name = parts.at(-1);
  if (parts[0] === "test") {
    return { limit: 600, kind: "test" };
  }
  const presentation = parts.indexOf("presentation");
  if (presentation !== -1) {
    const isScreen =
      parts.length === presentation + 2 && /_(page|tab)\.dart$/.test(name);
    return isScreen ? { limit: 450, kind: "page" } : { limit: 250, kind: "widget" };
  }
  if (parts[1] === "shared") {
    return { limit: 250, kind: "widget" };
  }
  if (parts.includes("dto") || parts.includes("domain")) {
    return { limit: 250, kind: "DTO/model" };
  }
  if (parts[1] === "app") {
    return { limit: 450, kind: "app shell" };
  }
  return { limit: 300, kind: "repository/controller" };
}

const errors = [];
for (const fullPath of [...walk(path.join(mobileRoot, "lib")), ...walk(path.join(mobileRoot, "test"))]) {
  const rel = path.relative(mobileRoot, fullPath).split(path.sep).join("/");
  if (exempt.some((pattern) => pattern.test(rel))) {
    continue;
  }
  const lines = readFileSync(fullPath, "utf8").split("\n").length - 1;
  const { limit, kind } = limitFor(rel);
  if (lines > limit) {
    errors.push(`apps/mobile/${rel}: ${lines} lines, over the ${limit}-line hard limit for a ${kind}`);
  }
}

if (errors.length > 0) {
  console.error(errors.map((error) => `error: ${error}`).join("\n"));
  console.error("Split by responsibility; see docs/agent-workflow/code_splitting.md.");
  process.exit(1);
}

console.log("Mobile file sizes ok: every Dart file is within its hard line limit.");
