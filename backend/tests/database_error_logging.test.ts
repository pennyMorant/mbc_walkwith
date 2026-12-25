import Fastify from "fastify";
import { DatabaseError } from "pg";
import { expect, it } from "vitest";

import { registerHealthRoutes } from "../src/modules/health/health.routes.js";
import { deliverAfterCommit } from "../src/modules/notifications/deliver_after_commit.js";
import { IntervalScheduler } from "../src/shared/scheduling/interval_scheduler.js";
import { testConfig } from "./route_test_harness.js";

it("logs a database error outside a request without the row's values", async () => {
  const lines: string[] = [];
  const app = Fastify({
    logger: { stream: { write: (line: string) => lines.push(line) } }
  });
  const refuse = async () => {
    throw Object.assign(
      new DatabaseError("violates unique constraint", 1, "error"),
      {
        code: "23505",
        constraint: "users_email_unique",
        detail: "Key (email)=(guest@example.com) already exists."
      }
    );
  };
  const sites = {
    "synthetic run failed": () =>
      new IntervalScheduler(app.log, {
        name: "synthetic run",
        intervalMs: 60_000,
        run: refuse
      }).runOnce(),
    "queued notification send failed": () =>
      deliverAfterCommit(app.log, { deliverQueued: refuse }, "synthetic", {}),
    "database readiness probe failed": () =>
      app.inject({ method: "GET", url: "/v1/health" })
  };
  await registerHealthRoutes(app, { ...testConfig, useMockData: false }, refuse);
  for (const [message, run] of Object.entries(sites)) {
    lines.length = 0;
    await run();
    const failure = lines
      .map((line) => JSON.parse(line))
      .find((line) => line.msg.startsWith(message));
    expect(failure?.err, message).toMatchObject({
      code: "23505",
      constraint: "users_email_unique"
    });
    expect(lines.join("")).not.toContain("guest@example.com");
  }
  await app.close();
});
