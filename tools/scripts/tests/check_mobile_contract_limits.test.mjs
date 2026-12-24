import { cpSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test } from "bun:test";

import * as apiContracts from "../../../packages/api_contracts/src/index.ts";
import { checkMobileContractLimits } from "../check_mobile_contract_limits.mjs";
import { removeTemporaryTrees, temporaryTree } from "./fixture_tree.mjs";

afterEach(removeTemporaryTrees);

const repositoryRoot = path.resolve(import.meta.dirname, "../../..");
const prayerDomain = "apps/mobile/lib/features/prayer/domain/prayer_request.dart";

// A copy of the App's lib, so a test can change one file.
function appCopy() {
  const root = temporaryTree("mobile-contract-limits");
  cpSync(path.join(repositoryRoot, "apps/mobile/lib"), path.join(root, "apps/mobile/lib"), {
    recursive: true
  });
  return root;
}

function prayerTitleField() {
  const object = apiContracts.prayerRequestCreateRequestSchema._def.schema;
  return object.shape.title;
}

// The contracts with prayerRequestCreateRequestSchema.title replaced.
function contractsWithPrayerTitle(title) {
  const object = apiContracts.prayerRequestCreateRequestSchema._def.schema;
  return {
    ...apiContracts,
    prayerRequestCreateRequestSchema: { shape: { ...object.shape, title } }
  };
}

describe("check_mobile_contract_limits", () => {
  test("passes on the App and the contract", () => {
    const { errors, count } = checkMobileContractLimits();
    expect(errors).toEqual([]);
    expect(count).toBeGreaterThan(0);
  });

  test("fails when an App limit differs from its schema's", () => {
    const root = appCopy();
    const file = path.join(root, prayerDomain);
    const max = prayerTitleField().maxLength;
    const source = readFileSync(file, "utf8");
    expect(source).toContain(`prayerRequestTitleLimit = RequestTextLimit(${max})`);
    writeFileSync(
      file,
      source.replace(`prayerRequestTitleLimit = RequestTextLimit(${max})`, `prayerRequestTitleLimit = RequestTextLimit(${max + 1})`)
    );

    const { errors } = checkMobileContractLimits({ root });
    expect(errors).toEqual([
      `${prayerDomain}: prayerRequestTitleLimit is ${max + 1}, but prayerRequestCreateRequestSchema.title takes at most ${max}`
    ]);
  });

  test("fails on a RequestTextLimit it does not list", () => {
    const root = appCopy();
    const file = path.join(root, prayerDomain);
    writeFileSync(file, `${readFileSync(file, "utf8")}\nconst unlistedLimit = RequestTextLimit(12);\n`);

    const { errors } = checkMobileContractLimits({ root });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("RequestTextLimit(12) is not in tools/scripts/check_mobile_contract_limits.mjs");
  });

  test("fails when the schema's field is not trimmed", () => {
    const max = prayerTitleField().maxLength;
    const untrimmed = prayerTitleField().constructor.create().max(max);

    const { errors } = checkMobileContractLimits({ contracts: contractsWithPrayerTitle(untrimmed) });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("prayerRequestCreateRequestSchema.title: RequestTextLimit mirrors z.string().trim().max(n)");
  });

  // zod runs a string's checks in order: z.string().max(3).trim() counts
  // the text before trimming and refuses "abc  ", which the App would send.
  test("fails when the schema trims only after its max", () => {
    const max = prayerTitleField().maxLength;
    const maxFirst = prayerTitleField().constructor.create().max(max).trim();
    expect(maxFirst.safeParse(`${"a".repeat(max)}  `).success).toBe(false);

    const { errors } = checkMobileContractLimits({ contracts: contractsWithPrayerTitle(maxFirst) });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("prayerRequestCreateRequestSchema.title: RequestTextLimit mirrors z.string().trim().max(n)");
  });
});
