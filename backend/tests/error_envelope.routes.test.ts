import { apiErrorSchema } from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { buildApp } from "../src/app.js";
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

describe("backend error envelope", () => {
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
