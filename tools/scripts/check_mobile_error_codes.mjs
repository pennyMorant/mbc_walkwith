import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { genericApiErrorCodes as contractGenericApiErrorCodes } from "../../packages/api_contracts/src/envelope.ts";

// The backend's shared HTTP layer sends the codes in genericApiErrorCodes
// with developer text (its error handler returns the GenericApiErrorCode
// type, so it cannot send another); the App hides that text for the codes in
// ApiError.developerTextCodes. The two lists must be the same.
const repositoryRoot = path.resolve(import.meta.dirname, "../..");
const apiErrorFile = "apps/mobile/lib/core/api/api_error.dart";

// Compares ApiError.developerTextCodes under root (the repository unless
// given) with genericApiErrorCodes and returns the errors and the code count.
export function checkMobileErrorCodes({
  root = repositoryRoot,
  genericApiErrorCodes = contractGenericApiErrorCodes
} = {}) {
  const errors = [];
  const contractCodes = new Set(Object.values(genericApiErrorCodes));

  // Each entry is a string literal or a `static const` String of ApiError.
  const dart = readFileSync(path.join(root, apiErrorFile), "utf8");
  const block = dart.match(/static const developerTextCodes = \{([^}]*)\};/);
  const dartCodes = new Set();
  if (!block) {
    errors.push(`${apiErrorFile}: ApiError.developerTextCodes not found`);
  } else {
    for (const entry of block[1].split(",").map((part) => part.trim()).filter(Boolean)) {
      const literal = entry.match(/^'([^']+)'$/);
      const constant = literal
        ? null
        : dart.match(new RegExp(`static const ${entry} = '([^']+)';`));
      const code = literal?.[1] ?? constant?.[1];
      if (code) {
        dartCodes.add(code);
      } else {
        errors.push(`${apiErrorFile}: developerTextCodes entry ${entry} is not a string or a String constant of ApiError`);
      }
    }
  }

  for (const code of contractCodes) {
    if (block && !dartCodes.has(code)) {
      errors.push(`${apiErrorFile}: developerTextCodes misses ${code} from genericApiErrorCodes`);
    }
  }
  for (const code of dartCodes) {
    if (!contractCodes.has(code)) {
      errors.push(`${apiErrorFile}: developerTextCodes has ${code}, which is not in genericApiErrorCodes (packages/api_contracts/src/envelope.ts)`);
    }
  }

  return { errors, count: contractCodes.size };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { errors, count } = checkMobileErrorCodes();
  if (errors.length > 0) {
    console.error(errors.map((error) => `error: ${error}`).join("\n"));
    process.exit(1);
  }

  console.log(`Mobile error codes ok: ApiError.developerTextCodes matches the ${count} genericApiErrorCodes.`);
}
