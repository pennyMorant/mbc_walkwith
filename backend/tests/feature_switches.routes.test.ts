import { randomUUID } from "node:crypto";
import {
  adminPrayerRequestListResponseSchema,
  adminPrayerRequestSchema,
  apiErrorSchema,
  appSettingListResponseSchema,
  appSettingSchema,
  deletedResponseSchema,
  givingCheckoutSessionResponseSchema,
  givingExportResponseSchema,
  givingFundListResponseSchema,
  givingStatementListResponseSchema,
  givingStatementViewSchema,
  givingWebhookAckResponseSchema,
  memberGivingTransactionListResponseSchema,
  prayerRequestListResponseSchema,
  prayerRequestSchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";
import type { ZodType } from "zod";

import { expectResponseData } from "./contract_assertions.js";
import {
  buildTestApp,
  login,
  loginMember,
  testConfig
} from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

async function setSwitch(
  app: TestApp,
  adminToken: string,
  key: "features.prayerEnabled" | "features.givingEnabled",
  value: unknown
) {
  return app.inject({
    method: "PATCH",
    url: `/v1/admin/settings/${key}`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { value }
  });
}

async function turn(
  app: TestApp,
  adminToken: string,
  key: "features.prayerEnabled" | "features.givingEnabled",
  value: boolean
) {
  const response = await setSwitch(app, adminToken, key, value);
  expect(response.statusCode).toBe(200);
  expect(expectResponseData(response, appSettingSchema).value).toBe(value);
}

function expectFeatureDisabled(
  response: { statusCode: number; json(): unknown },
  feature: string,
  settingKey: string
) {
  expect(response.statusCode).toBe(409);
  expect(apiErrorSchema.parse(response.json()).error).toMatchObject({
    code: "feature_disabled",
    category: "state_conflict",
    sourceLayer: "feature",
    recoverable: true,
    retryable: false,
    nextAction: "refresh",
    evidence: { feature, settingKey, requestId: expect.any(String) }
  });
}

async function get(app: TestApp, url: string, token?: string) {
  return app.inject({
    method: "GET",
    url,
    headers: token ? { authorization: `Bearer ${token}` } : {}
  });
}

describe("feature switches", () => {
  it("refuses prayer requests while prayer is off and keeps reads and moderation", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);
    const { accessToken: memberToken } = await loginMember(app, {
      email: "switch-prayer-member@example.com",
      displayName: "Switch Prayer Member"
    });
    const marker = "synthetic-switch-prayer";
    const submit = (title: string, token?: string) =>
      app.inject({
        method: "POST",
        url: "/v1/prayer-requests",
        headers: token ? { authorization: `Bearer ${token}` } : {},
        payload: {
          clientRequestId: randomUUID(),
          title: `${marker} ${title}`,
          body: "Synthetic prayer request body.",
          visibility: "private",
          submitterName: token ? undefined : "Synthetic Guest"
        }
      });
    const stored = async () =>
      expectResponseData(
        await get(
          app,
          `/v1/admin/prayer-requests?query=${marker}&limit=100`,
          adminToken
        ),
        adminPrayerRequestListResponseSchema
      ).items.map((item) => item.title);

    const before = await submit("before");
    expect(before.statusCode).toBe(200);
    const requestId = expectResponseData(before, prayerRequestSchema).id;

    await turn(app, adminToken, "features.prayerEnabled", false);

    expectFeatureDisabled(
      await submit("guest while off"),
      "prayer",
      "features.prayerEnabled"
    );
    expectFeatureDisabled(
      await submit("member while off", memberToken),
      "prayer",
      "features.prayerEnabled"
    );
    expect(await stored()).toEqual([`${marker} before`]);

    // Reads stay as they are.
    for (const [url, token] of [
      ["/v1/prayer-requests?limit=20", undefined],
      ["/v1/member/prayer-requests?limit=20", memberToken],
      ["/v1/member/prayer-requests/shared?limit=20", memberToken]
    ] as const) {
      const response = await get(app, url, token);
      expect(response.statusCode).toBe(200);
      expectResponseData(response, prayerRequestListResponseSchema, url);
    }

    // Admin moderation keeps working.
    const moderate = async (
      method: "PATCH" | "POST",
      path: string,
      payload: Record<string, unknown>
    ) => {
      const response = await app.inject({
        method,
        url: `/v1/admin/prayer-requests/${requestId}${path}`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload
      });
      expect(response.statusCode).toBe(200);
      return expectResponseData(response, adminPrayerRequestSchema, path);
    };
    expect((await moderate("PATCH", "", { visibility: "members" })).visibility)
      .toBe("members");
    expect((await moderate("POST", "/approve", {})).status).toBe("approved");
    expect(
      (await moderate("POST", "/hide", { moderationNote: "Synthetic." }))
        .status
    ).toBe("hidden");
    expect((await moderate("POST", "/archive", {})).status).toBe("archived");
    const deleted = await app.inject({
      method: "DELETE",
      url: `/v1/admin/prayer-requests/${requestId}`,
      headers: { authorization: `Bearer ${adminToken}` }
    });
    expect(deleted.statusCode).toBe(200);
    expect(expectResponseData(deleted, deletedResponseSchema).deleted).toBe(
      true
    );

    // Turning it on again applies to the next request, without a restart.
    await turn(app, adminToken, "features.prayerEnabled", true);
    const after = await submit("after", memberToken);
    expect(after.statusCode).toBe(200);
    expectResponseData(after, prayerRequestSchema);
    expect(await stored()).toEqual([`${marker} after`]);

    await harness.close();
  });

  it("refuses new giving checkouts while giving is off and keeps webhooks, history and statements", async () => {
    // The debug member is the seeded donor with a 2025 statement.
    const harness = await buildTestApp({
      debugMemberEmail: "grace@example.com",
      debugMemberDisplayName: "Grace Lee"
    });
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);
    const memberToken = testConfig.debugMemberAccessToken;
    const checkout = () =>
      app.inject({
        method: "POST",
        url: "/v1/member/giving/checkout-sessions",
        headers: { authorization: `Bearer ${memberToken}` },
        payload: { amountCents: 2500, currency: "USD", category: "offering" }
      });
    const memberGifts = async (status: string) =>
      expectResponseData(
        await get(
          app,
          `/v1/member/giving/transactions?status=${status}&limit=50`,
          memberToken
        ),
        memberGivingTransactionListResponseSchema
      ).items.map((item) => item.id);

    const started = await checkout();
    expect(started.statusCode).toBe(200);
    const { checkoutSessionId, transactionId } = expectResponseData(
      started,
      givingCheckoutSessionResponseSchema
    );
    const pendingBefore = await memberGifts("pending");
    expect(pendingBefore).toContain(transactionId);

    await turn(app, adminToken, "features.givingEnabled", false);

    expectFeatureDisabled(
      await checkout(),
      "giving",
      "features.givingEnabled"
    );
    expect(await memberGifts("pending")).toEqual(pendingBefore);

    // The checkout started before the switch still completes.
    const webhook = await app.inject({
      method: "POST",
      url: "/v1/webhooks/giving/stripe",
      headers: { "content-type": "application/json" },
      payload: JSON.stringify({
        id: "evt_switch_off_checkout_completed",
        type: "checkout.session.completed",
        created: 1770000000,
        data: {
          object: {
            id: checkoutSessionId,
            payment_intent: "pi_switch_off",
            payment_status: "paid",
            amount_total: 2500,
            currency: "usd",
            customer_email: "grace@example.com",
            customer_details: { name: "Grace Lee", email: "grace@example.com" },
            metadata: { transactionId, category: "offering" }
          }
        }
      })
    });
    expect(webhook.statusCode).toBe(200);
    expect(
      expectResponseData(webhook, givingWebhookAckResponseSchema).handled
    ).toBe(true);
    expect(await memberGifts("succeeded")).toContain(transactionId);

    // History, funds and statements stay readable.
    const reads: [string, ZodType<unknown>][] = [
      ["/v1/member/giving/funds", givingFundListResponseSchema],
      ["/v1/member/giving/statements", givingStatementListResponseSchema],
      ["/v1/member/giving/statements/2025", givingStatementViewSchema],
      ["/v1/member/giving/statements/2025/download", givingExportResponseSchema]
    ];
    for (const [url, schema] of reads) {
      const response = await get(app, url, memberToken);
      expect(response.statusCode).toBe(200);
      expectResponseData(response, schema, url);
    }

    await turn(app, adminToken, "features.givingEnabled", true);
    const again = await checkout();
    expect(again.statusCode).toBe(200);
    expectResponseData(again, givingCheckoutSessionResponseSchema);

    await harness.close();
  });

  it("stores only true or false in a feature switch", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);

    for (const value of ["false", 0, null, { enabled: false }]) {
      const response = await setSwitch(
        app,
        adminToken,
        "features.prayerEnabled",
        value
      );
      expect(response.statusCode).toBe(400);
      expect(apiErrorSchema.parse(response.json()).error).toMatchObject({
        code: "setting_value_invalid",
        evidence: { settingKey: "features.prayerEnabled" }
      });
    }
    const settings = expectResponseData(
      await get(app, "/v1/settings/public?category=features"),
      appSettingListResponseSchema
    );
    expect(
      settings.items.find((item) => item.key === "features.prayerEnabled")
        ?.value
    ).toBe(true);

    await harness.close();
  });
});
