import { afterEach, describe, expect, test } from "bun:test";

import {
  checkMobileErrorCategories,
  checkMobileErrorCodes
} from "../check_mobile_error_codes.mjs";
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

function apiErrorEnums(categories, layers) {
  const arms = (names) => names.map((name) => `      X.${name} => '${name}',`).join("\n");
  return `String _apiErrorCategoryWireName(ApiErrorCategory category) =>
    switch (category) {
${arms(categories)}
    };

String _apiErrorSourceLayerWireName(ApiErrorSourceLayer layer) =>
    switch (layer) {
${arms(layers)}
    };
`;
}

function checkCategories(categories, layers) {
  const root = temporaryTree("mobile-error-categories", {
    "apps/mobile/lib/core/api/api_error.dart": apiErrorEnums(categories, layers)
  });
  return checkMobileErrorCategories({
    root,
    apiErrorCategories: ["not_found", "state_conflict"],
    sourceLayers: ["feature", "unknown"]
  });
}

describe("check_mobile_error_codes categories", () => {
  test("passes on the App and the contract", () => {
    expect(checkMobileErrorCategories()).toEqual([]);
  });

  test("passes with the contract's values and the App's own categories", () => {
    expect(
      checkCategories(["not_found", "state_conflict", "network", "unknown"], ["feature", "unknown"])
    ).toEqual([]);
  });

  test("fails when the App misses a contract category", () => {
    const errors = checkCategories(["not_found", "network", "unknown"], ["feature", "unknown"]);
    expect(errors).toEqual([
      "apps/mobile/lib/core/api/api_error.dart: _apiErrorCategoryWireName misses state_conflict from apiErrorSchema"
    ]);
  });

  test("fails when the App has a source layer the contract does not", () => {
    const errors = checkCategories(
      ["not_found", "state_conflict", "network", "unknown"],
      ["feature", "unknown", "edge"]
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("_apiErrorSourceLayerWireName has edge");
  });

  test("fails when a wire name switch is missing", () => {
    const root = temporaryTree("mobile-error-categories", {
      "apps/mobile/lib/core/api/api_error.dart": "class ApiError {}\n"
    });
    expect(checkMobileErrorCategories({ root })).toEqual([
      "apps/mobile/lib/core/api/api_error.dart: _apiErrorCategoryWireName not found",
      "apps/mobile/lib/core/api/api_error.dart: _apiErrorSourceLayerWireName not found"
    ]);
  });
});
