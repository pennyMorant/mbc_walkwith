import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  apiErrorCategories as contractApiErrorCategories,
  apiErrorSchema,
  genericApiErrorCodes as contractGenericApiErrorCodes
} from "../../packages/api_contracts/src/envelope.ts";

// The backend's shared HTTP layer sends the codes in genericApiErrorCodes
// with developer text (its error handler returns the GenericApiErrorCode
// type, so it cannot send another); the App hides that text for the codes in
// ApiError.developerTextCodes. The two lists must be the same. The App's
// ApiErrorCategory and ApiErrorSourceLayer must also name exactly the
// error body's category and sourceLayer values.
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

const contractSourceLayers = apiErrorSchema.shape.error.shape.sourceLayer.unwrap().options;

// Categories the App sets itself and the backend never sends: network for a
// failure without the backend's error body, unknown for a category the App
// does not know.
const appOnlyCategories = ["network", "unknown"];

// Compares the wire names of ApiErrorCategory and ApiErrorSourceLayer under
// root with apiErrorSchema's category and sourceLayer values, and returns
// the errors.
export function checkMobileErrorCategories({
  root = repositoryRoot,
  apiErrorCategories = contractApiErrorCategories,
  sourceLayers = contractSourceLayers
} = {}) {
  const errors = [];
  const dart = readFileSync(path.join(root, apiErrorFile), "utf8");
  compareWireNames(errors, dart, "_apiErrorCategoryWireName", [
    ...apiErrorCategories,
    ...appOnlyCategories
  ]);
  compareWireNames(errors, dart, "_apiErrorSourceLayerWireName", sourceLayers);
  return errors;
}

function compareWireNames(errors, dart, functionName, expected) {
  const body = dart.match(
    new RegExp(`String ${functionName}\\([^)]*\\)\\s*=>\\s*switch[^{]*\\{([\\s\\S]*?)\\};`)
  );
  if (!body) {
    errors.push(`${apiErrorFile}: ${functionName} not found`);
    return;
  }
  const names = new Set([...body[1].matchAll(/=>\s*'([^']+)'/g)].map((match) => match[1]));
  for (const name of expected) {
    if (!names.has(name)) {
      errors.push(`${apiErrorFile}: ${functionName} misses ${name} from apiErrorSchema`);
    }
  }
  for (const name of names) {
    if (!expected.includes(name)) {
      errors.push(`${apiErrorFile}: ${functionName} has ${name}, which is not in apiErrorSchema (packages/api_contracts/src/envelope.ts)`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { errors, count } = checkMobileErrorCodes();
  errors.push(...checkMobileErrorCategories());
  if (errors.length > 0) {
    console.error(errors.map((error) => `error: ${error}`).join("\n"));
    process.exit(1);
  }

  console.log(`Mobile error codes ok: ApiError.developerTextCodes matches the ${count} genericApiErrorCodes; ApiErrorCategory and ApiErrorSourceLayer match apiErrorSchema.`);
}
