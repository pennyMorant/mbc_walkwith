import { createHmac, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { GivingService } from "../src/modules/giving/giving.service.js";
import { InMemoryGivingRepository } from "../src/modules/giving/in-memory-giving.repository.js";
import { createStripeGivingProvider } from "../src/modules/giving/stripe-giving.provider.js";
import { AnonymousWriteRateLimiter } from "../src/shared/http/anonymous-write-rate-limiter.js";
import { externalUserIdFromRequest } from "../src/shared/http/external-user-id.js";
import { FixedWindowRateLimiter } from "../src/shared/http/rate-limiter.js";
import { InMemoryRateLimitStore } from "../src/shared/http/rate_limit_store.js";
import { seedFeatureSwitches } from "./feature_switch_support.js";
import { buildTestApp, login, testConfig } from "./route_test_harness.js";

describe("P0 underlying architecture hardening", () => {
  it("enforces bounded bucket capacity in the in-memory rate limit store", async () => {
    const store = new InMemoryRateLimitStore({ maxBuckets: 3 });
    const limiter = new FixedWindowRateLimiter({
      namespace: "test",
      windowMs: 60_000,
      limit: 5,
      store
    });

    await limiter.check("k1", 1_000);
    await limiter.check("k2", 1_000);
    await limiter.check("k3", 1_000);
    expect(store.bucketCountForTest()).toBe(3);

    await limiter.check("k4", 1_000);
    expect(store.bucketCountForTest()).toBe(3);
  });

  it("rate-limits admin login by account and records sanitized failure/rate-limit audits", async () => {
    const harness = await buildTestApp({
      adminAuthRateLimitWindowMs: 60_000,
      adminAuthRateLimitPerIp: 10,
      adminAuthRateLimitPerAccount: 2
    });
    const { app } = harness;

    try {
      const firstFail = await app.inject({
        method: "POST",
        url: "/v1/admin/auth/login",
        payload: {
          email: "target@mbc.local",
          password: "wrong-secret-password-1"
        }
      });
      expect(firstFail.statusCode).toBe(401);

      const secondFail = await app.inject({
        method: "POST",
        url: "/v1/admin/auth/login",
        payload: {
          email: "target@mbc.local",
          password: "wrong-secret-password-2"
        }
      });
      expect(secondFail.statusCode).toBe(401);

      const throttled = await app.inject({
        method: "POST",
        url: "/v1/admin/auth/login",
        payload: {
          email: "target@mbc.local",
          password: "wrong-secret-password-3"
        }
      });
      expect(throttled.statusCode).toBe(429);
      expect(throttled.headers["retry-after"]).toBeDefined();
      expect(throttled.json().error).toMatchObject({
        code: "admin_auth_rate_limit_exceeded",
        category: "rate_limited"
      });

      const adminSession = await login(app);
      const audits = await app.inject({
        method: "GET",
        url: "/v1/admin/audit-logs?resourceType=admin_auth&limit=20",
        headers: {
          authorization: `Bearer ${adminSession.accessToken}`
        }
      });
      expect(audits.statusCode).toBe(200);
      const rawAudit = JSON.stringify(audits.json());
      expect(rawAudit).toContain("admin.auth.login_failed");
      expect(rawAudit).toContain("admin.auth.login_rate_limited");
      expect(rawAudit).toContain("t***@mbc.local");
      expect(rawAudit).not.toContain("wrong-secret-password");
      expect(rawAudit).not.toContain("target@mbc.local");
    } finally {
      await harness.close();
    }
  });

  it("resets the account counter after a successful admin login", async () => {
    const harness = await buildTestApp({
      adminAuthRateLimitWindowMs: 60_000,
      adminAuthRateLimitPerIp: 20,
      adminAuthRateLimitPerAccount: 2
    });
    const { app } = harness;
    const attempt = (password: string) =>
      app.inject({
        method: "POST",
        url: "/v1/admin/auth/login",
        payload: { email: testConfig.devAdminEmail, password }
      });

    try {
      const failed = await attempt("wrong-secret-password-1");
      expect(failed.statusCode).toBe(401);
      expect(failed.headers["x-ratelimit-remaining"]).toBe("1");

      const succeeded = await attempt(testConfig.devAdminPassword);
      expect(succeeded.statusCode).toBe(200);

      expect((await attempt("wrong-secret-password-2")).statusCode).toBe(401);
      expect((await attempt("wrong-secret-password-3")).statusCode).toBe(401);
      expect((await attempt("wrong-secret-password-4")).statusCode).toBe(429);
    } finally {
      await harness.close();
    }
  });

  it("limits admin refresh by its own IP ceiling without consuming login attempts", async () => {
    const harness = await buildTestApp({
      adminAuthRateLimitWindowMs: 60_000,
      adminAuthRateLimitPerIp: 1,
      adminAuthRefreshRateLimitPerIp: 3,
      adminAuthRateLimitPerAccount: 10
    });
    const { app } = harness;
    const refresh = () =>
      app.inject({ method: "POST", url: "/v1/admin/auth/refresh", payload: {} });

    try {
      for (let i = 0; i < 3; i += 1) {
        expect((await refresh()).statusCode).not.toBe(429);
      }
      const limited = await refresh();
      expect(limited.statusCode).toBe(429);
      expect(limited.json().error).toMatchObject({
        code: "admin_auth_rate_limit_exceeded",
        category: "rate_limited"
      });

      await login(app);
    } finally {
      await harness.close();
    }
  });

  it("lets many identified guests share one IP up to the shared ceiling", async () => {
    const limiter = new AnonymousWriteRateLimiter({
      windowMs: 60_000,
      limit: 2,
      ipLimit: 5,
      store: new InMemoryRateLimitStore()
    });
    const nowMs = 1_000;
    const ip = "203.0.113.10";

    for (let guest = 0; guest < 5; guest += 1) {
      const result = await limiter.check(
        "sermon_progress",
        ip,
        `ext_shared_wifi_guest_${guest}`,
        nowMs
      );
      expect(result.decision.allowed).toBe(true);
    }
    expect(
      await limiter.check("sermon_progress", ip, "ext_shared_wifi_guest_5", nowMs)
    ).toMatchObject({ decision: { allowed: false }, dimension: "ip" });

    const perGuest = new AnonymousWriteRateLimiter({
      windowMs: 60_000,
      limit: 2,
      ipLimit: 100,
      store: new InMemoryRateLimitStore()
    });
    await perGuest.check("newcomer", ip, "ext_single_guest_01", nowMs);
    await perGuest.check("newcomer", ip, "ext_single_guest_01", nowMs);
    expect(
      await perGuest.check("newcomer", ip, "ext_single_guest_01", nowMs)
    ).toMatchObject({ decision: { allowed: false }, dimension: "external_user" });

    await perGuest.check("newcomer", ip, null, nowMs);
    await perGuest.check("newcomer", ip, null, nowMs);
    expect(await perGuest.check("newcomer", ip, null, nowMs)).toMatchObject({
      decision: { allowed: false },
      dimension: "ip"
    });
  });

  it("serializes concurrent Stripe webhook replays and rolls back on mid-transaction failure", async () => {
    const webhookSecret = "whsec_test_p0_hardening";
    const repository = new InMemoryGivingRepository(new InMemoryAuditRepository());
    const provider = createStripeGivingProvider({
      ...testConfig,
      stripeSecretKey: "sk_test_p0_hardening",
      stripeWebhookSecret: webhookSecret
    });
    const service = new GivingService(
      repository,
      seedFeatureSwitches(),
      provider
    );

    const pending = await repository.createTransaction({
      userId: null,
      donorName: "Grace",
      donorEmail: "grace@example.com",
      provider: "stripe",
      providerCheckoutSessionId: "cs_test_concurrent_1",
      amountCents: 5000,
      currency: "USD",
      category: "tithe",
      status: "pending",
      givenAt: new Date("2026-05-01T12:00:00.000Z")
    });

    const eventPayload = JSON.stringify({
      id: "evt_test_concurrent_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_concurrent_1",
          payment_intent: "pi_test_concurrent_1",
          payment_status: "paid",
          amount_total: 5000,
          currency: "usd",
          customer_details: {
            email: "grace@example.com",
            name: "Grace"
          },
          metadata: {
            transactionId: pending.id
          }
        }
      }
    });
    const signature = signStripePayload(eventPayload, webhookSecret);

    const [first, second] = await Promise.all([
      service.handleStripeWebhook(Buffer.from(eventPayload), signature),
      service.handleStripeWebhook(Buffer.from(eventPayload), signature)
    ]);

    expect([first, second].filter(isDuplicateWebhook)).toHaveLength(1);
    const updated = await repository.getTransactionById(pending.id);
    expect(updated?.status).toBe("succeeded");

    // Verify rollback when markProviderEvent fails inside the transaction
    const failingPending = await repository.createTransaction({
      userId: null,
      donorName: "Rollback Donor",
      donorEmail: "rollback@example.com",
      provider: "stripe",
      providerCheckoutSessionId: "cs_test_rollback_1",
      amountCents: 2500,
      currency: "USD",
      category: "tithe",
      status: "pending",
      givenAt: new Date("2026-05-02T12:00:00.000Z")
    });
    const rollbackPayload = JSON.stringify({
      id: "evt_test_rollback_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_rollback_1",
          payment_intent: "pi_test_rollback_1",
          payment_status: "paid",
          amount_total: 2500,
          currency: "usd",
          metadata: {
            transactionId: failingPending.id
          }
        }
      }
    });
    const rollbackSignature = signStripePayload(rollbackPayload, webhookSecret);

    const originalMark = repository.markProviderEvent.bind(repository);
    let failOnce = true;
    repository.markProviderEvent = async (prov, eventId, input) => {
      if (failOnce && input.status === "processed") {
        failOnce = false;
        throw new Error("simulated crash before marking event processed");
      }
      return originalMark(prov, eventId, input);
    };

    await expect(
      service.handleStripeWebhook(Buffer.from(rollbackPayload), rollbackSignature)
    ).rejects.toThrow("simulated crash before marking event processed");

    const afterRollback = await repository.getTransactionById(failingPending.id);
    expect(afterRollback?.status).toBe("pending");
    const { items: events } = await repository.listProviderEvents({
      provider: "stripe",
      limit: 20
    });
    const failedEvent = events.find(
      (event) => event.providerEventId === "evt_test_rollback_1"
    );
    expect(failedEvent?.status).toBe("failed");
  });

  it("enforces strict x-external-user-id validation and anonymous write rate limiting", async () => {
    expect(
      externalUserIdFromRequest({
        headers: { "x-external-user-id": "ext_123" }
      } as never)
    ).toBeNull();
    expect(
      externalUserIdFromRequest({
        headers: { "x-external-user-id": "ext_bad value with space" }
      } as never)
    ).toBeNull();
    expect(
      externalUserIdFromRequest({
        headers: { "x-external-user-id": "ext_valid_guest_001" }
      } as never)
    ).toBe("ext_valid_guest_001");

    const harness = await buildTestApp({
      anonymousWriteRateLimitWindowMs: 60_000,
      anonymousWriteRateLimitPerWindow: 2
    });
    const { app } = harness;

    try {
      for (let i = 0; i < 2; i += 1) {
        const okResponse = await app.inject({
          method: "POST",
          url: "/v1/newcomers",
          headers: {
            "x-external-user-id": "ext_newcomer_rate_test"
          },
          payload: {
            clientRequestId: randomUUID(),
            displayName: `Guest ${i + 1}`,
            source: "app"
          }
        });
        expect(okResponse.statusCode).toBe(200);
      }

      const limited = await app.inject({
        method: "POST",
        url: "/v1/newcomers",
        headers: {
          "x-external-user-id": "ext_newcomer_rate_test"
        },
        payload: {
          clientRequestId: randomUUID(),
          displayName: "Guest 3",
          source: "app"
        }
      });
      expect(limited.statusCode).toBe(429);
      expect(limited.headers["retry-after"]).toBeDefined();
      expect(limited.json().error).toMatchObject({
        code: "anonymous_write_rate_limit_exceeded",
        category: "rate_limited"
      });
    } finally {
      await harness.close();
    }
  });
});

function isDuplicateWebhook(result: object) {
  return "duplicate" in result && result.duplicate === true;
}

function signStripePayload(payload: string, secret: string): string {
  const timestamp = Math.floor(Date.now() / 1000);
  const digest = createHmac("sha256", secret)
    .update(`${timestamp}.${payload}`)
    .digest("hex");
  return `t=${timestamp},v1=${digest}`;
}
