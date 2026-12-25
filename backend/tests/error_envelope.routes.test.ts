import { apiErrorCategories, apiErrorSchema } from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildApp } from "../src/app.js";
import { InMemorySermonRepository } from "../src/modules/sermons/in-memory-sermon.repository.js";
import { appError } from "../src/shared/http/app-error.js";
import { testConfig } from "./route_test_harness.js";

type JsonResponse = { json(): unknown };

function expectErrorEnvelope(response: JsonResponse) {
  const parsed = apiErrorSchema.safeParse(response.json());
  if (!parsed.success) {
    throw new Error(
      `error body failed API contract validation: ${parsed.error.message}`
    );
  }
  return parsed.data;
}

async function buildLoggedApp() {
  const lines: string[] = [];
  const app = await buildApp(testConfig, {
    logStream: { write: (line: string) => void lines.push(line) }
  });
  return { app, lines };
}

type ErrorLogLine = {
  level: number;
  reqId?: string;
  err?: { type?: string };
  details?: Record<string, unknown>;
};

function errorLogLines(lines: string[], requestId: string) {
  return lines
    .map((line) => JSON.parse(line) as ErrorLogLine)
    .filter((line) => line.reqId === requestId && line.level >= 50);
}

describe("backend error envelope", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("answers invalid request params, query and body with 400 validation_failed", async () => {
    const { app, lines } = await buildLoggedApp();
    const requests = [
      {
        requestId: "invalid-params",
        method: "GET" as const,
        url: "/v1/admin/content-localizations/not-a-resource/x",
        field: "formErrors"
      },
      {
        requestId: "invalid-query",
        method: "GET" as const,
        url: "/v1/sermons?limit=many",
        field: "limit"
      },
      {
        requestId: "invalid-body",
        method: "POST" as const,
        url: "/v1/member/auth/login",
        payload: { email: "not-an-email", password: "" },
        field: "email"
      }
    ];

    for (const input of requests) {
      const response = await app.inject({
        method: input.method,
        url: input.url,
        headers: { "x-request-id": input.requestId },
        ...(input.payload ? { payload: input.payload } : {})
      });

      expect(response.statusCode, input.url).toBe(400);
      const body = expectErrorEnvelope(response);
      expect(body.error).toMatchObject({
        code: "validation_failed",
        category: "validation_error",
        sourceLayer: "surface",
        message: "Request validation failed.",
        recoverable: true,
        retryable: false,
        evidence: { requestId: input.requestId },
        nextAction: "review_request"
      });
      const details = body.error.details as {
        formErrors: string[];
        fieldErrors: Record<string, string[]>;
      };
      if (input.field === "formErrors") {
        expect(details.formErrors.length).toBeGreaterThan(0);
      } else {
        expect(details.fieldErrors[input.field]?.length).toBeGreaterThan(0);
      }
      expect(errorLogLines(lines, input.requestId)).toHaveLength(0);
    }
    await app.close();
  });

  it("answers server data that breaks its schema with a logged, masked 500", async () => {
    // Stands in for stored data that no longer matches the contract.
    vi.spyOn(InMemorySermonRepository.prototype, "discoveryFacets")
      .mockResolvedValue({
        speakers: [{ internalSpeakerNote: "drifted" }],
        series: [],
        topics: []
      } as never);
    const { app, lines } = await buildLoggedApp();

    const response = await app.inject({
      method: "GET",
      url: "/v1/sermons/facets",
      headers: { "x-request-id": "server-data-drift" }
    });

    expect(response.statusCode).toBe(500);
    expect(expectErrorEnvelope(response)).toEqual({
      error: {
        code: "internal_error",
        category: "internal_error",
        sourceLayer: "unknown",
        message: "Internal server error.",
        recoverable: false,
        retryable: true,
        evidence: { requestId: "server-data-drift" },
        nextAction: "retry",
        details: {}
      },
      requestId: "server-data-drift"
    });
    expect(response.body).not.toContain("speakers");
    const logged = errorLogLines(lines, "server-data-drift");
    expect(logged).toHaveLength(1);
    expect(logged[0]?.err?.type).toBe("ZodError");
    await app.close();
  });

  it("keeps a 5xx AppError's details in the log, not the answer", async () => {
    vi.spyOn(InMemorySermonRepository.prototype, "discoveryFacets")
      .mockRejectedValue(
        appError({
          code: "object_delete_failed",
          category: "external_dependency_failed",
          sourceLayer: "capability",
          statusCode: 503,
          message: "Audio object deletion failed.",
          evidence: { provider: "s3" },
          details: { message: "AccessDenied: bucket policy rejected key x" }
        })
      );
    const { app, lines } = await buildLoggedApp();

    const response = await app.inject({
      method: "GET",
      url: "/v1/sermons/facets",
      headers: { "x-request-id": "provider-failure" }
    });

    expect(response.statusCode).toBe(503);
    expect(expectErrorEnvelope(response).error).toEqual({
      code: "object_delete_failed",
      category: "external_dependency_failed",
      sourceLayer: "capability",
      message: "Internal server error.",
      recoverable: false,
      retryable: true,
      evidence: { requestId: "provider-failure", provider: "s3" },
      nextAction: "retry",
      details: {}
    });
    expect(response.body).not.toContain("AccessDenied");
    const logged = errorLogLines(lines, "provider-failure");
    expect(logged).toHaveLength(1);
    expect(logged[0]?.details).toEqual({
      message: "AccessDenied: bucket policy rejected key x"
    });
    await app.close();
  });

  it("answers an unknown route with the contract error envelope", async () => {
    const { app, lines } = await buildLoggedApp();
    const response = await app.inject({
      method: "GET",
      url: "/v1/no-such-route?query=jane.doe%40example.com",
      headers: { "x-request-id": "unknown-route-request" }
    });

    expect(response.statusCode).toBe(404);
    const body = expectErrorEnvelope(response);
    expect(body).toEqual({
      error: {
        code: "route_not_found",
        category: "not_found",
        sourceLayer: "surface",
        message: "Endpoint not found.",
        recoverable: false,
        retryable: false,
        evidence: {
          requestId: "unknown-route-request",
          method: "GET",
          path: "/v1/no-such-route"
        },
        nextAction: "review_request",
        details: {}
      },
      requestId: "unknown-route-request"
    });
    expect(lines.join("")).not.toMatch(/jane/i);
    await app.close();
  });
});

describe("malformed requests before a route", () => {
  it("answers a path with a broken escape in the error envelope", async () => {
    const { app } = await buildLoggedApp();
    const response = await app.inject({ method: "GET", url: "/v1/groups/%zz" });
    expect(response.statusCode).toBe(400);
    expect(apiErrorSchema.parse(response.json()).error).toMatchObject({
      code: "bad_request",
      category: "validation_error"
    });
    await app.close();
  });

  it.each(["refresh", "logout"])(
    "takes a refresh cookie nobody can read as none on %s",
    async (action) => {
      const { app } = await buildLoggedApp();
      const send = async (headers: Record<string, string>) => {
        const response = await app.inject({
          method: "POST",
          url: `/v1/admin/auth/${action}`,
          headers
        });
        const { error } = response.json();
        return [response.statusCode, error?.code];
      };
      const answer = await send({});
      expect(answer[0]).toBeLessThan(500);
      expect(await send({ cookie: "mbc_admin_refresh_token=%" })).toEqual(answer);
      await app.close();
    }
  );
});

describe("error category contract", () => {
  function errorWithCategory(category: string) {
    return {
      error: { code: "some_code", category, message: "Something failed." },
      requestId: "category-contract"
    };
  }

  it("accepts every category the backend sends", () => {
    for (const category of apiErrorCategories) {
      expect(
        apiErrorSchema.safeParse(errorWithCategory(category)).success,
        category
      ).toBe(true);
    }
  });

  it("rejects a category outside the contract", () => {
    // Former feature-local values, and the App's own `network`, which the
    // backend never sends.
    for (const category of [
      "validation",
      "validation_failed",
      "permission",
      "conflict",
      "retry_exhausted",
      "repository_write_failed",
      "dependency_failure",
      "external_failure",
      "network"
    ]) {
      expect(
        apiErrorSchema.safeParse(errorWithCategory(category)).success,
        category
      ).toBe(false);
    }
  });
});
