import {
  givingCheckoutSessionResponseSchema,
  givingReceiptResponseSchema,
  givingTransactionSchema,
  memberGivingTransactionListResponseSchema,
  publicGivingSchema,
  publicLandingResponseSchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { GivingCheckoutService } from "../src/modules/giving/giving_checkout.service.js";
import { InMemoryGivingRepository } from "../src/modules/giving/in-memory-giving.repository.js";
import {
  createStripeGivingProvider,
  type StripeCheckoutSessionInput
} from "../src/modules/giving/stripe-giving.provider.js";
import { expectResponseData } from "./contract_assertions.js";
import { seedFeatureSwitches } from "./feature_switch_support.js";
import { buildTestApp, login, loginMember, testConfig } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

const donor = {
  donorName: "Synthetic Donor",
  donorEmail: "synthetic-donor@example.com",
  donorAddress: "1 Example Street\nExample City"
};

describe("giving on the public site", () => {
  it("takes a gift without an account and returns a donation receipt", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);
    await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/church.taxId",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { value: "00-0000000" }
    });

    const giving = expectResponseData(
      await app.inject({ method: "GET", url: "/v1/public/giving" }),
      publicGivingSchema
    );
    expect(giving.open).toBe(true);
    const fund = giving.funds[0]!;

    const gift = await give(app, { ...donor, fundId: fund.id });
    expect(await receipt(app, gift.checkoutSessionId)).toEqual({
      status: "processing",
      receipt: null
    });

    await pay(app, gift);
    const paid = await receipt(app, gift.checkoutSessionId);
    expect(paid).toMatchObject({
      status: "paid",
      receipt: {
        ...donor,
        amountCents: 2500,
        currency: "USD",
        fundName: fund.name,
        churchTaxId: "00-0000000"
      }
    });
    expect(paid.receipt?.number).toBe(
      gift.transactionId.slice(0, 13).toUpperCase()
    );

    // Finance staff see the donor as entered, with no member behind it.
    const stored = expectResponseData(
      await app.inject({
        method: "GET",
        url: `/v1/admin/giving/transactions/${gift.transactionId}`,
        headers: { authorization: `Bearer ${adminToken}` }
      }),
      givingTransactionSchema
    );
    expect(stored).toMatchObject({ ...donor, userId: null });
    await harness.close();
  });

  it("gives no receipt for an unknown session, and never caches one", async () => {
    const harness = await buildTestApp();
    const unknown = await harness.app.inject({
      method: "GET",
      url: "/v1/public/giving/receipt?session=cs_unknown"
    });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json().error.code).toBe("giving_receipt_not_found");
    expect(unknown.headers["cache-control"]).toBe("no-store");
    await harness.close();
  });

  it("refuses a gift without a donor's name or email", async () => {
    const harness = await buildTestApp();
    for (const missing of ["donorName", "donorEmail"] as const) {
      const response = await harness.app.inject({
        method: "POST",
        url: "/v1/public/giving/checkout-sessions",
        payload: { amountCents: 2500, ...donor, [missing]: "" }
      });
      expect(response.statusCode).toBe(400);
    }
    await harness.close();
  });

  it("limits how many checkouts one address starts", async () => {
    const harness = await buildTestApp({ 
      anonymousWriteRateLimitPerWindow: 1,
      anonymousWriteRateLimitPerIp: 2
    });
    const statuses = [];
    for (let index = 0; index < 3; index += 1) {
      const response = await harness.app.inject({
        method: "POST",
        url: "/v1/public/giving/checkout-sessions",
        payload: { amountCents: 2500, ...donor }
      });
      statuses.push(response.statusCode);
    }
    expect(statuses).toEqual([200, 200, 429]);
    await harness.close();
  });

  it("shows a paid gift to the member who proved to own its email, only", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    // Given before the account exists, with the email in another case.
    const gift = await give(app, {
      ...donor,
      donorEmail: "Owner@Example.com"
    });
    const { accessToken: owner } = await loginMember(app, {
      email: "owner@example.com",
      displayName: "Synthetic Owner"
    });
    const { accessToken: other } = await loginMember(app, {
      email: "other@example.com",
      displayName: "Synthetic Other"
    });

    // Anyone can start a checkout with any email.
    expect(await memberGiftIds(app, owner)).toEqual([]);
    await pay(app, gift);
    expect(await memberGiftIds(app, owner)).toEqual([gift.transactionId]);
    expect(await memberGiftIds(app, other)).toEqual([]);
    await harness.close();
  });

  it("closes the page and its link when giving is turned off", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const landingOpen = async () =>
      expectResponseData(
        await app.inject({ method: "GET", url: "/v1/public/landing?locale=en" }),
        publicLandingResponseSchema
      ).givingOpen;
    expect(await landingOpen()).toBe(true);

    await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/features.givingEnabled",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { value: false }
    });
    expect(await landingOpen()).toBe(false);
    expect(
      expectResponseData(
        await app.inject({ method: "GET", url: "/v1/public/giving" }),
        publicGivingSchema
      )
    ).toEqual({ open: false, funds: [] });
    await harness.close();
  });

  it("sends the donor to Stripe with their email and back to the site", async () => {
    const inputs: StripeCheckoutSessionInput[] = [];
    const service = new GivingCheckoutService(
      new InMemoryGivingRepository(new InMemoryAuditRepository()),
      seedFeatureSwitches(),
      { getByKey: async () => null },
      "https://church.example.org/, https://www.church.example.org",
      {
        ...createStripeGivingProvider(testConfig)!,
        createCheckoutSession: async (input) => {
          inputs.push(input);
          return { id: "cs_test", url: "https://checkout.stripe.test/cs_test" };
        }
      }
    );
    await service.createCheckoutSession({
      amountCents: 2500,
      currency: "USD",
      ...donor
    });
    expect(inputs).toMatchObject([
      {
        donorEmail: donor.donorEmail,
        category: "offering",
        successUrl:
          "https://church.example.org/give?session={CHECKOUT_SESSION_ID}",
        cancelUrl: "https://church.example.org/give?canceled=1"
      }
    ]);
  });
});

async function give(app: TestApp, input: typeof donor & { fundId?: string }) {
  return expectResponseData(
    await app.inject({
      method: "POST",
      url: "/v1/public/giving/checkout-sessions",
      payload: { amountCents: 2500, ...input }
    }),
    givingCheckoutSessionResponseSchema
  );
}

async function pay(
  app: TestApp,
  gift: { checkoutSessionId: string; transactionId: string }
) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/webhooks/giving/stripe",
    headers: { "content-type": "application/json" },
    payload: JSON.stringify({
      id: `evt_${gift.transactionId}`,
      type: "checkout.session.completed",
      created: 1770000000,
      data: {
        object: {
          id: gift.checkoutSessionId,
          payment_intent: `pi_${gift.transactionId}`,
          payment_status: "paid",
          amount_total: 2500,
          currency: "usd",
          metadata: { transactionId: gift.transactionId }
        }
      }
    })
  });
  expect(response.statusCode).toBe(200);
}

async function receipt(app: TestApp, session: string) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/public/giving/receipt?session=${session}`
    }),
    givingReceiptResponseSchema
  );
}

async function memberGiftIds(app: TestApp, accessToken: string) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: "/v1/member/giving/transactions",
      headers: { authorization: `Bearer ${accessToken}` }
    }),
    memberGivingTransactionListResponseSchema
  ).items.map((item) => item.id);
}
