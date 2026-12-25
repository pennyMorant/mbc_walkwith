import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import * as apiContracts from "../../packages/api_contracts/src/index.ts";

// The App checks form text before sending it (RequestTextLimit, see
// docs/sdk/life_screens.md), so each limit copies a zod bound in
// packages/api_contracts. This compares every copy with its schema, and
// fails on a RequestTextLimit(n) in apps/mobile/lib that is not listed.
const repositoryRoot = path.resolve(import.meta.dirname, "../..");

// `name` is looked up across the feature folder (`dir`, under
// apps/mobile/lib, for a limit outside features/), so a constant may move
// between files: `name = RequestTextLimit(n)` or `name => const
// RequestTextLimit(n)`. Each schema path is [exported schema, field, ...]:
// a field of a field, and in a union the field of every option.
const textLimits = [
  { feature: "serving", name: "noteLimit", fields: [["servingAvailabilityUpsertRequestSchema", "note"]] },
  { feature: "care", name: "careRequestTitleLimit", fields: [["careRequestCreateRequestSchema", "title"]] },
  { feature: "care", name: "careRequestBodyLimit", fields: [["careRequestCreateRequestSchema", "body"]] },
  { feature: "prayer", name: "prayerRequestTitleLimit", fields: [["prayerRequestCreateRequestSchema", "title"]] },
  { feature: "prayer", name: "prayerRequestBodyLimit", fields: [["prayerRequestCreateRequestSchema", "body"]] },
  { feature: "prayer", name: "prayerSubmitterNameLimit", fields: [["prayerRequestCreateRequestSchema", "submitterName"]] },
  {
    feature: "life",
    name: "eventRegistrationNoteLimit",
    fields: [
      ["eventRegistrationRequestSchema", "note"],
      ["eventRegistrationMemberUpdateRequestSchema", "note"]
    ]
  },
  { feature: "mine", name: "MemberProfileField.displayName", fields: [["memberSelfUpdateRequestSchema", "displayName"]] },
  { feature: "mine", name: "MemberProfileField.phone", fields: [["memberSelfUpdateRequestSchema", "phone"]] },
  { feature: "mine", name: "MemberProfileField.address", fields: [["memberSelfUpdateRequestSchema", "address"]] },
  {
    feature: "mine",
    name: "MemberProfileField.emergencyContactName",
    fields: [["memberSelfUpdateRequestSchema", "emergencyContactName"]]
  },
  {
    feature: "mine",
    name: "MemberProfileField.emergencyContactPhone",
    fields: [["memberSelfUpdateRequestSchema", "emergencyContactPhone"]]
  },
  { feature: "newcomers", name: "newcomerNameLimit", fields: [["newcomerCreateRequestSchema", "displayName"]] },
  { feature: "newcomers", name: "newcomerPhoneLimit", fields: [["newcomerCreateRequestSchema", "phone"]] },
  { feature: "newcomers", name: "newcomerInterestLimit", fields: [["newcomerCreateRequestSchema", "interest"]] },
  {
    feature: "newcomers",
    name: "newcomerPreferredLanguageLimit",
    fields: [["newcomerCreateRequestSchema", "preferredLanguage"]]
  },
  {
    feature: "sermons",
    name: "sermonDiscussionResponseLimit",
    fields: [["sermonDiscussionResponseCreateRequestSchema", "content"]]
  },
  {
    feature: "bible",
    name: "bibleVerseNoteContentLimit",
    fields: [
      ["bibleVerseNoteCreateRequestSchema", "content"],
      ["bibleVerseNoteUpdateRequestSchema", "content"]
    ]
  },
  {
    feature: "bible",
    name: "bibleVerseNoteDisplayNameLimit",
    fields: [
      ["bibleVerseNoteCreateRequestSchema", "externalDisplayName"],
      ["bibleVerseNoteUpdateRequestSchema", "externalDisplayName"]
    ]
  },
  { dir: "core/ai", name: "aiQuestionLimit", fields: [["memberAiStudyRequestSchema", "input", "question"]] },
  {
    dir: "core/identity",
    name: "memberAuthCodeLimit",
    fields: [
      ["memberAuthVerifyCodeRequestSchema", "code"],
      ["memberPasswordResetConfirmRequestSchema", "code"]
    ]
  }
];

// Number ranges the App checks, found by pattern across the feature folder.
const numberRanges = [
  {
    feature: "mine",
    label: "member profile year range",
    pattern: /\byear\s*>=\s*(\d+)\s*&&\s*year\s*<=\s*(\d+)/g,
    fields: [
      ["memberSelfUpdateRequestSchema", "faithStartYear"],
      ["memberSelfUpdateRequestSchema", "baptizedYear"]
    ]
  }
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

// Compares the App's limits under root (the repository unless given) with
// the schemas in contracts and returns the errors and the fields checked.
export function checkMobileContractLimits({ root = repositoryRoot, contracts = apiContracts } = {}) {
  const lib = path.join(root, "apps/mobile/lib");
  const errors = [];

  const sources = new Map();

  // The folder under apps/mobile/lib an entry's limit is looked up in.
  function folderOf(entry) {
    return entry.dir ?? `features/${entry.feature}`;
  }

  function folderSources(folder) {
    if (!sources.has(folder)) {
      sources.set(
        folder,
        walk(path.join(lib, folder)).map((file) => ({
          file: path.relative(root, file),
          source: readFileSync(file, "utf8")
        }))
      );
    }
    return sources.get(folder);
  }

  const checkedLimits = new Set();

  // One match across the folder, or an error.
  function findOnce(folder, pattern, label) {
    const matches = folderSources(folder).flatMap(({ file, source }) =>
      [...source.matchAll(pattern)].map((match) => ({ file, match }))
    );
    if (matches.length !== 1) {
      errors.push(
        `${label}: ${matches.length === 0 ? "not found" : `found ${matches.length} times`} in apps/mobile/lib/${folder}; update tools/scripts/check_mobile_contract_limits.mjs`
      );
      return null;
    }
    return matches[0];
  }

  // The schema under optional, nullable, default and refinement wrappers.
  function unwrap(schema) {
    let current = schema;
    while (current?._def?.innerType ?? current?._def?.schema) {
      current = current._def.innerType ?? current._def.schema;
    }
    return current;
  }

  // The fields at keys under schema: one, or one per option of a union.
  function fieldsAt(schema, keys) {
    const current = unwrap(schema);
    if (keys.length === 0) {
      return [current];
    }
    if (Array.isArray(current?._def?.options)) {
      return current._def.options.flatMap((option) => fieldsAt(option, keys));
    }
    return fieldsAt(current?.shape?.[keys[0]], keys.slice(1));
  }

  function contractFields([schemaName, ...keys]) {
    const label = [schemaName, ...keys].join(".");
    const fields = fieldsAt(contracts[schemaName], keys);
    if (fields.some((field) => !field)) {
      errors.push(`${label}: not found in packages/api_contracts`);
      return { label, fields: [] };
    }
    return { label, fields };
  }

  // zod runs a string's checks in order, so max counts the trimmed text
  // only when every max check comes after a trim check:
  // z.string().max(3).trim() refuses "abc  ".
  function isTrimmedBeforeMax(field) {
    if (field._def.typeName !== "ZodString") {
      return false;
    }
    const checks = field._def.checks;
    const trimAt = checks.findIndex((check) => check.kind === "trim");
    return trimAt !== -1 && checks.every((check, index) => check.kind !== "max" || index > trimAt);
  }

  function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  for (const limit of textLimits) {
    const pattern = new RegExp(
      `(?<![\\w.])${escapeRegExp(limit.name)}\\s*=>?\\s*(?:const\\s+)?RequestTextLimit\\(\\s*(\\d+)\\s*\\)`,
      "g"
    );
    const found = findOnce(folderOf(limit), pattern, limit.name);
    if (!found) {
      continue;
    }
    checkedLimits.add(`${found.file}:${found.match.index + found.match[0].length}`);
    const dartMax = Number(found.match[1]);
    for (const path of limit.fields) {
      const { label, fields } = contractFields(path);
      for (const field of fields) {
        if (!isTrimmedBeforeMax(field)) {
          errors.push(`${label}: RequestTextLimit mirrors z.string().trim().max(n); ${found.file} uses it for a field that is not a string trimmed before its max`);
        } else if (field.maxLength !== dartMax) {
          errors.push(`${found.file}: ${limit.name} is ${dartMax}, but ${label} takes at most ${field.maxLength}`);
        }
      }
    }
  }

  for (const range of numberRanges) {
    const found = findOnce(folderOf(range), range.pattern, range.label);
    if (!found) {
      continue;
    }
    const [dartMin, dartMax] = [Number(found.match[1]), Number(found.match[2])];
    for (const path of range.fields) {
      const { label, fields } = contractFields(path);
      for (const field of fields) {
        if (field._def.typeName !== "ZodNumber" || field.minValue !== dartMin || field.maxValue !== dartMax) {
          errors.push(
            `${found.file}: ${range.label} is ${dartMin}–${dartMax}, but ${label} takes ${field.minValue ?? "-"}–${field.maxValue ?? "-"}`
          );
        }
      }
    }
  }

  // A limit missing from the table above would go unchecked.
  for (const file of walk(lib)) {
    const relative = path.relative(root, file);
    for (const match of readFileSync(file, "utf8").matchAll(/RequestTextLimit\(\s*\d+\s*\)/g)) {
      if (!checkedLimits.has(`${relative}:${match.index + match[0].length}`)) {
        errors.push(`${relative}: ${match[0]} is not in tools/scripts/check_mobile_contract_limits.mjs; add it with its schema field`);
      }
    }
  }

  const count = [...textLimits, ...numberRanges].reduce((total, entry) => total + entry.fields.length, 0);
  return { errors, count };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { errors, count } = checkMobileContractLimits();
  if (errors.length > 0) {
    console.error(errors.map((error) => `error: ${error}`).join("\n"));
    process.exit(1);
  }

  console.log(`Mobile contract limits ok: ${count} App limits match their packages/api_contracts fields.`);
}
