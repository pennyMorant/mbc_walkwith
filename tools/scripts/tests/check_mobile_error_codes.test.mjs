import { afterEach, describe, expect, test } from "bun:test";

import { checkMobileErrorCodes } from "../check_mobile_error_codes.mjs";
import { removeTemporaryTrees, temporaryTree } from "./fixture_tree.mjs";

afterEach(removeTemporaryTrees);

const genericApiErrorCodes = {
  validationFailed: "validation_failed",
  routeNotFound: "route_not_found"
};

function apiError(entries) {
  return `class ApiError {
  static const validationFailed = 'validation_failed';

  static const developerTextCodes = {${entries.join(", ")}};
}
`;
}

function check(entries, codes = genericApiErrorCodes) {
  const root = temporaryTree("mobile-error-codes", {
    "apps/mobile/lib/core/api/api_error.dart": apiError(entries)
  });
  return checkMobileErrorCodes({ root, genericApiErrorCodes: codes }).errors;
}

describe("check_mobile_error_codes", () => {
  test("passes on the App and the contract", () => {
    expect(checkMobileErrorCodes().errors).toEqual([]);
  });

  test("passes when the App lists exactly the contract's codes", () => {
    expect(check(["validationFailed", "'route_not_found'"])).toEqual([]);
  });

  test("fails when the contract has a code the App does not list", () => {
    const errors = check(["validationFailed", "'route_not_found'"], {
      ...genericApiErrorCodes,
      internalError: "internal_error"
    });
    expect(errors).toEqual([
      "apps/mobile/lib/core/api/api_error.dart: developerTextCodes misses internal_error from genericApiErrorCodes"
    ]);
  });

  test("fails when the App lists a code the contract does not have", () => {
    const errors = check(["validationFailed", "'route_not_found'", "'event_not_open'"]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("developerTextCodes has event_not_open");
  });

  test("fails on an entry that is neither a string nor a String constant", () => {
    const errors = check(["validationFailed", "'route_not_found'", "unknownConstant"]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("entry unknownConstant is not a string");
  });
});
