import Fastify from "fastify";
import { describe, expect, it } from "vitest";

import { registerHealthRoutes } from "../src/modules/health/health.routes.js";
import { appLoggerOptions } from "../src/shared/http/request_logging.js";
import { testConfig } from "./route_test_harness.js";

describe("health readiness", () => {
  it("returns 503 when the configured Postgres database cannot be reached", async () => {
    const lines: string[] = [];
    const app = Fastify({
      logger: appLoggerOptions("test", {
        write: (line: string) => void lines.push(line)
      })
    });
    await registerHealthRoutes(
      app,
      {
        ...testConfig,
        useMockData: false,
        databaseUrl: "postgres://configured"
      },
      async () => {
        throw new Error("database unavailable");
      }
    );

    const response = await app.inject({ method: "GET", url: "/v1/health" });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      data: {
        ok: false,
        data: {
          databaseConfigured: true,
          databaseReady: false,
          mode: "postgres"
        }
      }
    });
    const probeFailure = lines
      .map((line) => JSON.parse(line) as { msg: string; err?: unknown })
      .find((line) => line.msg === "database readiness probe failed");
    expect(probeFailure?.err).toMatchObject({
      type: "Error",
      message: "database unavailable"
    });
    await app.close();
  });
});
