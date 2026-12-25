import { deletedResponseSchema } from "@mbc/api-contracts";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import {
  ApiRequestError,
  apiErrorMessageKey,
  formatApiErrorMessage
} from "../src/core/api/api_errors";
import { ApiClient } from "../src/core/api/client";
import { performAdminSessionRefresh } from "../src/core/auth/admin_session_refresh";
import {
  apiErrorMessages,
  type ApiErrorMessageKey
} from "../src/core/i18n/api_error_messages";
import type { AppLocale } from "../src/core/i18n/i18n";

const originalFetch = globalThis.fetch;
const originalLocalStorage = globalThis.localStorage;

beforeEach(() => {
  // ApiClient reads the access token from localStorage for each request.
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined
  } as unknown as Storage;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.localStorage = originalLocalStorage;
});

function answer(response: () => Response | Promise<Response>) {
  globalThis.fetch = (async () => response()) as unknown as typeof fetch;
}

async function failureOf(request: Promise<unknown>) {
  const error = await request.then(
    () => null,
    (caught: unknown) => caught
  );
  expect(error).toBeInstanceOf(ApiRequestError);
  return error as ApiRequestError;
}

const client = new ApiClient("https://api.example.test/v1");
const dataSchema = deletedResponseSchema;

describe("admin API client failures", () => {
  test("reads a gateway's HTML 502 page as an unexpected response", async () => {
    answer(
      () =>
        new Response("<html><body><h1>502 Bad Gateway</h1></body></html>", {
          status: 502,
          headers: { "content-type": "text/html" }
        })
    );

    const error = await failureOf(client.getData("/admin/sermons", dataSchema));
    expect(error.kind).toBe("unexpected_response");
    expect(error.statusCode).toBe(502);
    expect(error.backendMessage).toBeNull();
  });

  test("reads an empty 500 as an unexpected response", async () => {
    answer(() => new Response(null, { status: 500 }));

    const error = await failureOf(client.post("/admin/sermons", {}));
    expect(error.kind).toBe("unexpected_response");
    expect(error.statusCode).toBe(500);
  });

  test("keeps the backend's error envelope", async () => {
    answer(() =>
      Response.json(
        {
          error: {
            code: "event_capacity_full",
            category: "state_conflict",
            sourceLayer: "feature",
            message: "This event is full.",
            recoverable: true,
            retryable: false,
            evidence: { requestId: "request-1" },
            nextAction: "refresh",
            details: {}
          },
          requestId: "request-1"
        },
        { status: 409 }
      )
    );

    const error = await failureOf(client.post("/admin/life/registrations", {}));
    expect(error.kind).toBe("backend");
    expect(error.statusCode).toBe(409);
    expect(error.code).toBe("event_capacity_full");
    expect(error.requestId).toBe("request-1");
    expect(error.nextAction).toBe("refresh");
    expect(error.backendMessage).toBe("This event is full.");
  });

  test("reads a JSON body without the backend's error object as unexpected", async () => {
    answer(() => Response.json({ message: "Bad gateway" }, { status: 504 }));

    const error = await failureOf(client.get("/admin/sermons"));
    expect(error.kind).toBe("unexpected_response");
    expect(error.statusCode).toBe(504);
  });

  test("reads a success that is not a JSON envelope as unexpected", async () => {
    answer(() => new Response("<!doctype html><title>Admin</title>", { status: 200 }));

    const error = await failureOf(client.getData("/admin/sermons", dataSchema));
    expect(error.kind).toBe("unexpected_response");
    expect(error.statusCode).toBe(200);
  });

  test("reads a rejected fetch as a network failure", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;

    const error = await failureOf(client.get("/admin/sermons"));
    expect(error.kind).toBe("network");
    expect(error.isNetworkFailure).toBe(true);
    expect(error.statusCode).toBe(0);
    expect(error.cause).toBeInstanceOf(TypeError);
  });

  test("reads a failed download without a body by its status", async () => {
    answer(() => new Response("", { status: 503 }));

    const error = await failureOf(client.getBlob("/admin/giving/statements/1/pdf"));
    expect(error.kind).toBe("unexpected_response");
    expect(error.statusCode).toBe(503);
  });

  test("keeps the session when a refresh gets no answer or a gateway page", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    const offline = await failureOf(performAdminSessionRefresh("https://api.example.test/v1", null));
    expect(offline.kind).toBe("network");

    answer(() => new Response("<html>504 Gateway Time-out</html>", { status: 504 }));
    const gateway = await failureOf(performAdminSessionRefresh("https://api.example.test/v1", null));
    expect(gateway.kind).toBe("unexpected_response");
    expect(gateway.statusCode).toBe(504);
  });

  test("returns the success envelope", async () => {
    answer(() => Response.json({ data: { deleted: true }, meta: {} }));

    expect(await client.getData("/admin/sermons/sermon-1", dataSchema)).toEqual({
      deleted: true
    });
  });
});

function translator(locale: AppLocale) {
  const messages: Record<string, string> = {
    ...apiErrorMessages[locale],
    "common.error": `common.error:${locale}`
  };
  return (key: string) => messages[key] ?? key;
}

const locales: AppLocale[] = ["en", "es", "zh-Hans", "zh-Hant"];

const bodiless: Array<[string, ApiRequestError, ApiErrorMessageKey]> = [
  ["offline", ApiRequestError.network(new TypeError("Failed to fetch")), "apiError.network"],
  ["401", ApiRequestError.unexpectedResponse(401), "apiError.sessionExpired"],
  ["403", ApiRequestError.unexpectedResponse(403), "apiError.permissionDenied"],
  ["404", ApiRequestError.unexpectedResponse(404), "apiError.notFound"],
  ["409", ApiRequestError.unexpectedResponse(409), "apiError.conflict"],
  ["413", ApiRequestError.unexpectedResponse(413), "apiError.tooLarge"],
  ["429", ApiRequestError.unexpectedResponse(429), "apiError.rateLimited"],
  ["400", ApiRequestError.unexpectedResponse(400), "apiError.invalidRequest"],
  ["500", ApiRequestError.unexpectedResponse(500), "apiError.serverUnavailable"],
  ["502", ApiRequestError.unexpectedResponse(502), "apiError.serverUnavailable"],
  ["504", ApiRequestError.unexpectedResponse(504), "apiError.serverUnavailable"],
  ["200 not JSON", ApiRequestError.unexpectedResponse(200), "apiError.unexpectedResponse"]
];

describe("admin API error messages", () => {
  test("every locale has every message", () => {
    const keys = Object.keys(apiErrorMessages.en).sort();
    for (const locale of locales) {
      expect(Object.keys(apiErrorMessages[locale]).sort()).toEqual(keys);
      for (const text of Object.values(apiErrorMessages[locale])) {
        expect(text.trim().length).toBeGreaterThan(0);
      }
    }
    expect(apiErrorMessages["zh-Hans"]["apiError.network"]).not.toBe(
      apiErrorMessages.en["apiError.network"]
    );
  });

  for (const locale of locales) {
    test(`chooses localized copy by status when the backend sent none (${locale})`, () => {
      const t = translator(locale);
      for (const [label, error, key] of bodiless) {
        expect(apiErrorMessageKey(error), label).toBe(key);
        expect(formatApiErrorMessage(error, t), label).toBe(apiErrorMessages[locale][key]);
      }
    });
  }

  test("keeps the backend's own message", () => {
    const error = new ApiRequestError("Fund code already exists.", 409, "request-1", {
      code: "giving_fund_code_conflict",
      category: "state_conflict",
      message: "Fund code already exists."
    });

    expect(formatApiErrorMessage(error, translator("zh-Hans"))).toBe(
      "Fund code already exists."
    );
  });

  test("replaces the masked 5xx text and the HTTP layer's developer text", () => {
    const t = translator("zh-Hans");
    const masked = new ApiRequestError("Internal server error.", 503, "request-1", {
      code: "object_read_failed",
      category: "external_dependency_failed",
      message: "Internal server error."
    });
    const unconfigured = new ApiRequestError("Internal server error.", 503, "request-2", {
      code: "member_email_verification_unavailable",
      category: "configuration_missing",
      message: "Internal server error."
    });
    const validation = new ApiRequestError("Request validation failed.", 400, "request-3", {
      code: "validation_failed",
      category: "validation_error",
      message: "Request validation failed."
    });
    const route = new ApiRequestError("Endpoint not found.", 404, "request-4", {
      code: "route_not_found",
      category: "not_found",
      message: "Endpoint not found."
    });

    expect(formatApiErrorMessage(masked, t)).toBe(
      apiErrorMessages["zh-Hans"]["apiError.serverUnavailable"]
    );
    expect(formatApiErrorMessage(unconfigured, t)).toBe(
      apiErrorMessages["zh-Hans"]["apiError.configurationMissing"]
    );
    expect(formatApiErrorMessage(validation, t)).toBe(
      apiErrorMessages["zh-Hans"]["apiError.invalidRequest"]
    );
    expect(formatApiErrorMessage(route, t)).toBe(
      apiErrorMessages["zh-Hans"]["apiError.notFound"]
    );
  });

  test("uses the caller's fallback only when no status copy fits", () => {
    const t = translator("es");
    const teapot = ApiRequestError.unexpectedResponse(418);

    expect(formatApiErrorMessage(teapot, t)).toBe("common.error:es");
    expect(formatApiErrorMessage(teapot, t, "Search failed.")).toBe("Search failed.");
    expect(formatApiErrorMessage(null, t)).toBe("");
  });

  test("never shows a schema error's text", () => {
    const parsed = dataSchema.safeParse({ deleted: "yes" });
    expect(parsed.success).toBe(false);

    expect(formatApiErrorMessage(parsed.error, translator("en"))).toBe(
      apiErrorMessages.en["apiError.unexpectedResponse"]
    );
    expect(formatApiErrorMessage(new Error("Statement year is invalid."), translator("en"))).toBe(
      "Statement year is invalid."
    );
  });
});

describe("refusals with their own localized copy", () => {
  test("the last active owner reads in every admin language", () => {
    const refusal = new ApiRequestError(
      "This is the last active owner.",
      409,
      undefined,
      { code: "admin_last_active_owner", category: "state_conflict" }
    );

    for (const locale of ["en", "es", "zh-Hans", "zh-Hant"] as const) {
      const copy = apiErrorMessages[locale];
      expect(
        formatApiErrorMessage(refusal, (key) => copy[key as ApiErrorMessageKey])
      ).toBe(copy["apiError.lastActiveOwner"]);
    }
  });

  test.each([
    ["media_asset_state_changed", "apiError.imageChanged"],
    ["media_cleanup_in_progress", "apiError.imageFileDeleting"],
    ["sermon_audio_cleanup_not_ready", "apiError.audioCleanupNotReady"]
  ] as const)("%s reads in every admin language", (code, key) => {
    const refusal = new ApiRequestError("English.", 409, undefined, {
      code,
      category: "state_conflict",
      message: "English."
    });
    const shown = (["en", "es", "zh-Hans", "zh-Hant"] as const).map((locale) =>
      formatApiErrorMessage(
        refusal,
        (messageKey) => apiErrorMessages[locale][messageKey as ApiErrorMessageKey]
      )
    );
    expect(shown[0]).toBe(apiErrorMessages.en[key]);
    expect(new Set(shown).size).toBe(4);
    expect(shown).not.toContain("English.");
  });
});
