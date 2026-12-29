import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const errors = [];

function walk(dir, predicate) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return walk(fullPath, predicate);
    }
    return predicate(fullPath) ? [fullPath] : [];
  });
}

function relative(fullPath) {
  return path.relative(root, fullPath);
}

function read(relativePath) {
  return readFileSync(path.join(root, relativePath), "utf8");
}

function checkAdminWebSurfaceBoundaries() {
  const files = walk(path.join(root, "apps/admin_web/src/features"), (file) =>
    /\.(ts|vue)$/.test(file)
  );

  const forbiddenPatterns = [
    {
      pattern: /\bfetch\s*\(/,
      reason: "Admin Web feature surfaces must use core/api helpers, not fetch"
    },
    {
      pattern: /from\s+["']@\/core\/api\/client["']/,
      reason: "Admin Web feature surfaces must not import the raw ApiClient"
    }
  ];

  for (const file of files.map(relative)) {
    const source = read(file);
    for (const rule of forbiddenPatterns) {
      if (rule.pattern.test(source)) {
        errors.push(`${file}: ${rule.reason}`);
      }
    }
  }
}

checkAdminWebSurfaceBoundaries();

if (errors.length > 0) {
  console.error(errors.map((error) => `error: ${error}`).join("\n"));
  process.exit(1);
}

console.log("SDK boundaries ok: admin pages reach the backend through API helpers.");
