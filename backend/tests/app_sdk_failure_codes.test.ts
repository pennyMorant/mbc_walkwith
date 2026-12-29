import { isSdkError } from "@mbc/app-sdk";
import { expect, test } from "vitest";
import {
  aiProviderDisabled,
  aiProviderMisconfigured,
  aiProviderNetworkFailed,
  aiProviderRequestFailed,
  aiProviderResponseInvalid,
  aiProviderTimeout
} from "../src/modules/ai/ai-errors.js";
import { objectReadFailed } from "../src/modules/media/object_storage_read_errors.js";
import { memberNotFound } from "../src/modules/members/member-errors.js";

// The route tests hold every refusal they meet against the App SDK. These
// come from an outside service or a race, which few of them make happen.
test("the App SDK says what a failure outside the backend means", () => {
  for (const error of [
    aiProviderDisabled(),
    aiProviderMisconfigured("no key"),
    aiProviderNetworkFailed("test"),
    aiProviderRequestFailed("test", 500),
    aiProviderResponseInvalid("test"),
    aiProviderTimeout("test", 1),
    objectReadFailed("s3", new Error("no answer")),
    memberNotFound("member-1")
  ]) {
    expect(isSdkError(error.code, error.statusCode), error.code).toBe(true);
  }
  for (const status of [500, 502, 503]) {
    expect(isSdkError("checkout_session_failed", status)).toBe(true);
  }
});
