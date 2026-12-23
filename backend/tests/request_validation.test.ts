import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { isAppError } from "../src/shared/http/app-error.js";
import { parseRequest } from "../src/shared/http/request_validation.js";

const sourceRoot = fileURLToPath(new URL("../src", import.meta.url));

// Route-level `schema.parse` calls that check data the server built, not
// request input. Their failure is a server fault and answers 500.
const serverDataParses = new Set([
  "sermonDiscoveryFacetsSchema",
  "aiProviderTestResultSchema"
]);

async function routeFiles() {
  const entries = await readdir(sourceRoot, { recursive: true });
  return entries
    .filter((entry) => entry.endsWith(".routes.ts"))
    .map((entry) => join(sourceRoot, entry));
}

describe("request validation", () => {
  it("turns invalid request input into a 400 validation_failed AppError", () => {
    const schema = z.object({ limit: z.coerce.number().int().positive() });

    expect(parseRequest(schema, { limit: "5" })).toEqual({ limit: 5 });

    let thrown: unknown;
    try {
      parseRequest(schema, { limit: "many" });
    } catch (error) {
      thrown = error;
    }
    expect(isAppError(thrown)).toBe(true);
    expect(thrown).toMatchObject({
      code: "validation_failed",
      statusCode: 400,
      category: "validation_error",
      sourceLayer: "surface",
      nextAction: "review_request",
      details: { fieldErrors: { limit: [expect.any(String)] } }
    });
  });

  it("keeps route files parsing request input through parseRequest", async () => {
    const offenders: string[] = [];
    for (const file of await routeFiles()) {
      const source = await readFile(file, "utf8");
      for (const match of source.matchAll(/([\w$]*)\.parse\(/g)) {
        const receiver = match[1] ?? "";
        if (
          receiver === "JSON" ||
          receiver === "Date" ||
          serverDataParses.has(receiver)
        ) {
          continue;
        }
        const line = source.slice(0, match.index).split("\n").length;
        offenders.push(`${relative(sourceRoot, file)}:${line}`);
      }
    }

    // A ZodError from `schema.parse(request.body)` is answered as a 500
    // server fault. Request input goes through `parseRequest` instead.
    expect(offenders).toEqual([]);
  });
});
