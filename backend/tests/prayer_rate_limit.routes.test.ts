import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { buildTestApp, loginMember } from "./route_test_harness.js";

describe("prayer request rate limit", () => {
  it("limits a guest installation's prayer requests, not a member's", async () => {
    const harness = await buildTestApp({
      anonymousWriteRateLimitWindowMs: 60_000,
      anonymousWriteRateLimitPerWindow: 2
    });
    const { app } = harness;
    const submit = (headers: Record<string, string>) =>
      app.inject({
        method: "POST",
        url: "/v1/prayer-requests",
        headers,
        payload: {
          clientRequestId: randomUUID(),
          title: "Synthetic prayer",
          body: "Synthetic prayer text.",
          visibility: "private"
        }
      });
    const guest = { "x-external-user-id": "ext_prayer_rate_test" };

    try {
      expect((await submit(guest)).statusCode).toBe(200);
      expect((await submit(guest)).statusCode).toBe(200);
      const limited = await submit(guest);
      expect(limited.statusCode).toBe(429);
      expect(limited.headers["retry-after"]).toEqual(expect.any(String));
      expect(limited.json().error).toMatchObject({
        code: "anonymous_write_rate_limit_exceeded",
        category: "rate_limited",
        evidence: { scope: "prayer_request", dimension: "external_user" }
      });

      // Another installation behind the same address still can.
      expect(
        (await submit({ "x-external-user-id": "ext_prayer_rate_other" }))
          .statusCode
      ).toBe(200);

      const member = await loginMember(app, {
        email: "prayer-rate-member@example.com",
        displayName: "Prayer Rate Member"
      });
      for (let i = 0; i < 3; i += 1) {
        const response = await submit({
          authorization: `Bearer ${member.accessToken}`
        });
        expect(response.statusCode).toBe(200);
      }
    } finally {
      await harness.close();
    }
  });
});
