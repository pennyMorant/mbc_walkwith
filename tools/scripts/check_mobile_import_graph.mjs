import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { presentationDataReads } from "./mobile_presentation_data_reads.mjs";

// Import directions for apps/mobile/lib, from docs/development_guidelines.md
// §3.2 and §3.5. Every relative and package:mbc_walkwith/ import or export is
// resolved to its file under lib/ before the rules below are applied.
const root = path.resolve(import.meta.dirname, "../..");
const packagePrefix = "package:mbc_walkwith/";

// The route names and paths: string constants with no imports. Any layer may
// name a route through it without depending on the router or a feature.
const routeTable = "app/app_routes.dart";

// The only edges along which one feature folder imports another, each with
// its reason. `to` is a feature folder, or a folder inside one. Keep this
// list and the one in development_guidelines.md §3.2 the same.
const featureEdges = [
  { from: "bible", to: "reading_plans", reason: "the reader shows a plan day's banner and check-in" },
  { from: "bible", to: "sermons", reason: "the reader lists the sermons on a chapter" },
  { from: "reading_plans", to: "notifications", reason: "the reminder follows the notification permission owner" },
  { from: "member_auth", to: "giving", reason: "sign-out removes statement files" },
  { from: "member_auth", to: "notifications", reason: "sign-out removes the device's push registration" },
  { from: "study", to: "bible", reason: "Study tab composition" },
  { from: "study", to: "reading_plans", reason: "Study tab composition" },
  { from: "life", to: "care", reason: "Life tab composition" },
  { from: "life", to: "courses", reason: "Life tab composition" },
  { from: "life", to: "groups", reason: "Life tab composition" },
  { from: "life", to: "newcomers", reason: "Life tab composition" },
  { from: "life", to: "prayer", reason: "Life tab composition" },
  { from: "life", to: "serving", reason: "Life tab composition" },
  { from: "mine", to: "bible", reason: "Mine composition: reader settings" },
  { from: "mine", to: "courses", reason: "Mine composition: my courses" },
  { from: "mine", to: "discipleship", reason: "Mine composition: discipleship card" },
  { from: "mine", to: "groups", reason: "Mine composition: my groups" },
  { from: "mine", to: "life", reason: "Mine composition: member participation" },
  { from: "mine", to: "member_auth", reason: "Mine composition: the profile page signs out" },
  { from: "mine", to: "notifications", reason: "Mine composition: inbox badge and permission switch" },
  { from: "mine", to: "reading_plans", reason: "Mine composition: reading plan card" },
  { from: "mine", to: "sermons", reason: "Mine composition: offline sermon audio settings" },
  { from: "study", to: "shell/widgets", reason: "tab page app bar" },
  { from: "sermons", to: "shell/widgets", reason: "tab page app bar" },
  { from: "life", to: "shell/widgets", reason: "tab page app bar" },
  { from: "mine", to: "shell/widgets", reason: "tab page app bar" }
];

// A layer imports its own layer and the ones before it, in any feature:
// presentation -> application -> data -> domain. Files outside these
// folders (`features/shell/`) are UI. UI skips data/ as well: screens read
// through the providers and actions in application/, except the one-shot
// reads listed in mobile_presentation_data_reads.mjs.
const layers = ["domain", "data", "application", "presentation"];

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return walk(fullPath);
    }
    return entry.name.endsWith(".dart") ? [fullPath] : [];
  });
}

function toPosix(filePath) {
  return filePath.split(path.sep).join("/");
}

function importsOf(lib, file) {
  const source = readFileSync(path.join(lib, file), "utf8");
  const targets = [];
  for (const match of source.matchAll(/^(?:import|export|part)\s+['"]([^'"]+)['"]/gm)) {
    const uri = match[1];
    if (uri.startsWith(packagePrefix)) {
      targets.push(uri.slice(packagePrefix.length));
    } else if (!/^[a-z]+:/.test(uri)) {
      targets.push(toPosix(path.relative(lib, path.resolve(path.dirname(path.join(lib, file)), uri))));
    }
  }
  return targets;
}

function featureOf(file) {
  const parts = file.split("/");
  return parts[0] === "features" ? parts[1] : null;
}

function layerOf(file) {
  const layer = file.split("/")[2];
  return layers.includes(layer) ? layer : "presentation";
}

// Checks every import under lib (apps/mobile/lib unless given) against
// the rules and the listed presentation data reads, and returns the
// errors, the warnings, the file count and the edges used.
export function checkMobileImportGraph(
  lib = path.join(root, "apps/mobile/lib"),
  dataReads = presentationDataReads
) {
  const errors = [];
  const warnings = [];
  const usedEdges = new Set();
  const usedDataReads = new Set();

  function checkImport(file, target) {
    const top = file.split("/")[0];
    const targetTop = target.split("/")[0];
    const feature = featureOf(file);
    const targetFeature = featureOf(target);

    if (targetTop === "app" && top === "core") {
      errors.push(`${file} imports ${target}: core/ imports no app/ file`);
    } else if (targetTop === "app" && target !== routeTable && top !== "app" && top !== "main.dart") {
      errors.push(`${file} imports ${target}: only app/ and main.dart import app/ files other than ${routeTable}`);
    }
    if (targetFeature !== null && ["core", "shared", "theme"].includes(top)) {
      errors.push(`${file} imports ${target}: ${top}/ imports no feature folder`);
    }
    if (feature === null || targetFeature === null) {
      return;
    }

    const layer = layerOf(file);
    const targetLayer = layerOf(target);
    if (layers.indexOf(targetLayer) > layers.indexOf(layer)) {
      errors.push(`${file} imports ${target}: ${layer}/ does not import ${targetLayer}/`);
    } else if (layer === "presentation" && targetLayer === "data") {
      const read = dataReads.find((entry) => entry.file === file && entry.data === target);
      if (read) {
        usedDataReads.add(read);
      } else {
        errors.push(
          `${file} imports ${target}: presentation/ does not import data/; ` +
            "read through a provider or action in application/"
        );
      }
    }
    if (feature === targetFeature) {
      return;
    }
    const edge = featureEdges.find(
      (entry) => entry.from === feature && `${target}/`.startsWith(`features/${entry.to}/`)
    );
    if (edge) {
      usedEdges.add(edge);
    } else {
      errors.push(
        `${file} imports ${target}: features/${feature} does not import features/${targetFeature}; ` +
          "move the shared type to shared/ or list the edge in development_guidelines.md §3.2 and this script"
      );
    }
  }

  const files = walk(lib).map((file) => toPosix(path.relative(lib, file)));

  for (const file of files) {
    const targets = importsOf(lib, file);
    if (file === routeTable && targets.length > 0) {
      errors.push(`${routeTable} imports ${targets.join(", ")}: the route table imports nothing, so domain and shared code may use it`);
    }
    for (const target of targets) {
      checkImport(file, target);
    }
  }

  for (const edge of featureEdges) {
    if (!usedEdges.has(edge)) {
      warnings.push(`allowed edge features/${edge.from} -> features/${edge.to} is not used; remove it here and in development_guidelines.md §3.2`);
    }
  }
  for (const read of dataReads) {
    if (!usedDataReads.has(read)) {
      warnings.push(`presentation data read ${read.file} -> ${read.data} is not used; remove it from mobile_presentation_data_reads.mjs`);
    }
  }

  return { errors, warnings, fileCount: files.length, usedEdgeCount: usedEdges.size };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { errors, warnings, fileCount, usedEdgeCount } = checkMobileImportGraph();
  if (warnings.length > 0) {
    console.warn(warnings.map((warning) => `warning: ${warning}`).join("\n"));
  }

  if (errors.length > 0) {
    console.error(errors.map((error) => `error: ${error}`).join("\n"));
    process.exit(1);
  }

  console.log(
    `Mobile import graph ok: ${fileCount} files; core/, shared/ and theme/ import no feature, features import each other along ${usedEdgeCount} listed edges, and screens import data/ only for the ${presentationDataReads.length} listed reads.`
  );
}
