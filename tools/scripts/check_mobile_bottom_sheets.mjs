import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The App opens every modal bottom sheet on the root navigator, so the sheet
// covers the navigation bar and its barrier blocks the bar (see
// docs/ui_design_system.md §9). A sheet opened from a tab without it sits on
// the tab's navigator, above the bar, which stays tappable.
//
// Fails on a showModalBottomSheet call in apps/mobile/lib that does not pass
// `useRootNavigator: true` (showAppBottomSheet in
// lib/shared/widgets/app_bottom_sheet_scaffold.dart passes it), and on any
// showBottomSheet call: a persistent sheet lives in a Scaffold, which on a
// tab ends at the bar, and has no barrier. A persistent sheet the App needs
// is listed below, with the file that shows it and the reason.
const repositoryRoot = path.resolve(import.meta.dirname, "../..");

export const allowedPersistentSheets = [];

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return walk(fullPath);
    }
    return entry.name.endsWith(".dart") ? [fullPath] : [];
  });
}

// The source with comments and string contents replaced by spaces, so a
// name mentioned in a comment or a string is not a call. Line breaks stay,
// and so does every offset.
function codeOnly(source) {
  const out = source.split("");
  const blank = (from, to) => {
    for (let index = from; index < to; index += 1) {
      if (out[index] !== "\n") {
        out[index] = " ";
      }
    }
  };
  let index = 0;
  while (index < source.length) {
    const rest = source.slice(index, index + 3);
    if (rest.startsWith("//")) {
      const end = source.indexOf("\n", index);
      const stop = end === -1 ? source.length : end;
      blank(index, stop);
      index = stop;
    } else if (rest.startsWith("/*")) {
      // Dart block comments nest.
      let depth = 0;
      let cursor = index;
      while (cursor < source.length) {
        if (source.startsWith("/*", cursor)) {
          depth += 1;
          cursor += 2;
        } else if (source.startsWith("*/", cursor)) {
          depth -= 1;
          cursor += 2;
          if (depth === 0) {
            break;
          }
        } else {
          cursor += 1;
        }
      }
      blank(index, cursor);
      index = cursor;
    } else if (/^r?['"]/.test(rest)) {
      const raw = rest[0] === "r";
      const start = raw ? index + 1 : index;
      const quote = source.startsWith(source[start].repeat(3), start) ? source[start].repeat(3) : source[start];
      let cursor = start + quote.length;
      while (cursor < source.length && !source.startsWith(quote, cursor)) {
        if (quote.length === 1 && source[cursor] === "\n") {
          break;
        }
        cursor += !raw && source[cursor] === "\\" ? 2 : 1;
      }
      const closed = source.startsWith(quote, cursor);
      blank(start + quote.length, Math.min(cursor, source.length));
      index = closed ? cursor + quote.length : cursor;
    } else {
      index += 1;
    }
  }
  return out.join("");
}

// The index just past the `>` that closes the type arguments opening at
// open, or -1.
function afterTypeArguments(code, open) {
  let depth = 0;
  for (let index = open; index < code.length; index += 1) {
    if (code[index] === "<") {
      depth += 1;
    } else if (code[index] === ">") {
      depth -= 1;
      if (depth === 0) {
        return index + 1;
      }
    } else if (code[index] === ";") {
      return -1;
    }
  }
  return -1;
}

// The index just past the bracket that closes the one at open, or -1.
function afterClosingBracket(code, open) {
  let depth = 0;
  for (let index = open; index < code.length; index += 1) {
    if ("([{".includes(code[index])) {
      depth += 1;
    } else if (")]}".includes(code[index])) {
      depth -= 1;
      if (depth === 0) {
        return index + 1;
      }
    }
  }
  return -1;
}

// The calls of name in code: the offset of each and the text between its
// parentheses, or null when name is not called there.
function callsOf(code, name) {
  const calls = [];
  const pattern = new RegExp(`(?<![\\w$])${name}\\b`, "g");
  for (const match of code.matchAll(pattern)) {
    let cursor = match.index + name.length;
    while (/\s/.test(code[cursor] ?? "")) cursor += 1;
    if (code[cursor] === "<") {
      cursor = afterTypeArguments(code, cursor);
      if (cursor === -1) continue;
      while (/\s/.test(code[cursor] ?? "")) cursor += 1;
    }
    if (code[cursor] !== "(") {
      continue;
    }
    const end = afterClosingBracket(code, cursor);
    calls.push({ index: match.index, args: end === -1 ? "" : code.slice(cursor + 1, end - 1) });
  }
  return calls;
}

// The arguments with what is nested inside them blanked, so only the
// call's own arguments are read.
function topLevel(args) {
  let depth = 0;
  let out = "";
  for (const char of args) {
    if ("([{".includes(char)) {
      depth += 1;
      out += depth === 1 ? char : " ";
    } else if (")]}".includes(char)) {
      out += depth === 1 ? char : " ";
      depth -= 1;
    } else {
      out += depth === 0 ? char : " ";
    }
  }
  return out;
}

function lineOf(source, index) {
  return source.slice(0, index).split("\n").length;
}

// Checks the Dart files under apps/mobile/lib in root and returns the
// errors and the number of sheet calls found.
export function checkMobileBottomSheets({ root = repositoryRoot, allowed = allowedPersistentSheets } = {}) {
  const lib = path.join(root, "apps/mobile/lib");
  const errors = [];
  let callCount = 0;
  const usedAllowances = new Set();

  for (const file of walk(lib).sort()) {
    const relative = path.relative(root, file).split(path.sep).join("/");
    const source = readFileSync(file, "utf8");
    const code = codeOnly(source);

    for (const call of callsOf(code, "showModalBottomSheet")) {
      callCount += 1;
      if (!/(?:^|,)\s*useRootNavigator\s*:\s*true\s*(?:,|$)/.test(topLevel(call.args))) {
        errors.push(
          `${relative}:${lineOf(source, call.index)}: showModalBottomSheet without useRootNavigator: true; open the sheet with showAppBottomSheet (lib/shared/widgets/app_bottom_sheet_scaffold.dart) so it covers the navigation bar`
        );
      }
    }

    for (const call of callsOf(code, "showBottomSheet")) {
      callCount += 1;
      const allowance = allowed.find((entry) => entry.file === relative);
      if (allowance) {
        usedAllowances.add(allowance);
        continue;
      }
      errors.push(
        `${relative}:${lineOf(source, call.index)}: showBottomSheet opens a persistent sheet that leaves the navigation bar tappable; use showAppBottomSheet, or list the file with its reason in tools/scripts/check_mobile_bottom_sheets.mjs`
      );
    }
  }

  for (const entry of allowed) {
    if (!entry.reason?.trim()) {
      errors.push(`${entry.file}: listed for showBottomSheet in tools/scripts/check_mobile_bottom_sheets.mjs without a reason`);
    }
    if (!usedAllowances.has(entry)) {
      errors.push(`${entry.file}: listed for showBottomSheet in tools/scripts/check_mobile_bottom_sheets.mjs but calls none; remove the entry`);
    }
  }

  return { errors, callCount };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { errors, callCount } = checkMobileBottomSheets();
  if (errors.length > 0) {
    console.error(errors.map((error) => `error: ${error}`).join("\n"));
    process.exit(1);
  }

  console.log(`Mobile bottom sheets ok: ${callCount} sheet call(s) in apps/mobile/lib, each on the root navigator.`);
}
