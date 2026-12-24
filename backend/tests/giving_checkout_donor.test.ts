import {
  givingCheckoutSessionResponseSchema,
  givingTransactionSchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { GivingService } from "../src/modules/giving/giving.service.js";
import { InMemoryGivingRepository } from "../src/modules/giving/in-memory-giving.repository.js";
import type {
  StripeCheckoutSessionInput,
  StripeGivingProvider
} from "../src/modules/giving/stripe-giving.provider.js";
import { expectResponseData } from "./contract_assertions.js";
import { seedFeatureSwitches } from "./feature_switch_support.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

describe("member giving checkout donor", () => {
  it("takes the donor from the signed-in member, not the request", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminAccessToken } = await login(app);
    const { accessToken, memberId } = await loginMember(app, {
      email: "donor@example.com",
      displayName: "Profile Donor"
    });

    const spoofedResponse = await app.inject({
      method: "POST",
      url: "/v1/member/giving/checkout-sessions",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        amountCents: 2500,
        currency: "USD",
        category: "offering",
        donorName: "Someone Else",
        donorEmail: "someone-else@example.com"
      }
    });
    expect(spoofedResponse.statusCode).toBe(400);

    // The token was issued before this edit; the checkout still uses the
    // profile as it is now.
    const renameResponse = await app.inject({
      method: "PATCH",
      url: "/v1/member/profile",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { displayName: "Renamed Donor" }
    });
    expect(renameResponse.statusCode).toBe(200);

    const checkoutResponse = await app.inject({
      method: "POST",
      url: "/v1/member/giving/checkout-sessions",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { amountCents: 2500, currency: "USD", category: "offering" }
    });
    expect(checkoutResponse.statusCode).toBe(200);
    const checkout = expectResponseData(
      checkoutResponse,
      givingCheckoutSessionResponseSchema,
      "member giving checkout session"
    );

    const transactionResponse = await app.inject({
      method: "GET",
      url: `/v1/admin/giving/transactions/${checkout.transactionId}`,
      headers: { authorization: `Bearer ${adminAccessToken}` }
    });
    expect(transactionResponse.statusCode).toBe(200);
    const transaction = expectResponseData(
      transactionResponse,
      givingTransactionSchema,
      "admin giving transaction"
    );
    expect(transaction).toMatchObject({
      userId: memberId,
      donorName: "Renamed Donor",
      donorEmail: "donor@example.com",
      status: "pending"
    });
    await harness.close();
  });

  it("sends the member's email to Stripe as the receipt address", async () => {
    const checkoutInputs: StripeCheckoutSessionInput[] = [];
    const service = new GivingService(
      new InMemoryGivingRepository(new InMemoryAuditRepository()),
      seedFeatureSwitches(),
      recordingStripeProvider(checkoutInputs)
    );

    await service.createCheckoutSession(
      {
        userId: "member-donor",
        displayName: "Profile Donor",
        email: "donor@example.com"
      },
      { amountCents: 2500, currency: "USD", category: "offering" }
    );

    expect(checkoutInputs).toHaveLength(1);
    expect(checkoutInputs[0]).toMatchObject({
      userId: "member-donor",
      donorEmail: "donor@example.com"
    });
  });
});

function recordingStripeProvider(
  inputs: StripeCheckoutSessionInput[]
): StripeGivingProvider {
  return {
    async createCheckoutSession(input) {
      inputs.push(input);
      return {
        id: `cs_test_${input.transactionId}`,
        url: `https://checkout.stripe.test/session/${input.transactionId}`
      };
    },
    parseWebhookEvent() {
      return { id: "evt_unused", type: "ignored", raw: {} };
    },
    async resolveWebhookEvent(event) {
      return event;
    }
  };
}
