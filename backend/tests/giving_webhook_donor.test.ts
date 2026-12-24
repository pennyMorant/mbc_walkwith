import {
  givingCheckoutSessionResponseSchema,
  givingExportResponseSchema,
  givingStatementViewSchema,
  givingTransactionSchema,
  givingWebhookAckResponseSchema
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

type Gift = {
  app: TestApp;
  adminToken: string;
  checkoutSessionId: string;
  transactionId: string;
};

const donorName = "Profile Donor";

/**
 * The donor of record is the member who started the checkout. Stripe's
 * payer (a spouse's card, or no name at all) is kept for reconciliation and
 * never replaces the donor, so annual statements keep naming the member.
 */
describe("giving webhook donor of record", () => {
  it("keeps the member as donor when another card holder pays", async () => {
    const harness = await buildTestApp();
    const gift = await startGift(harness.app, "spouse-card");

    await postCheckoutEvent(gift, {
      id: "evt_spouse_card_completed",
      type: "checkout.session.completed",
      paymentStatus: "paid",
      customerEmail: "spouse-card-donor@example.com",
      customerDetails: {
        name: "Spouse Card Holder",
        email: "spouse-card-payer@example.com"
      }
    });

    expect(await adminTransaction(gift)).toMatchObject({
      status: "succeeded",
      donorName,
      donorEmail: "spouse-card-donor@example.com",
      billingName: "Spouse Card Holder",
      billingEmail: "spouse-card-payer@example.com"
    });

    // A statement for the member by name or by email still finds the gift,
    // and the card holder appears in neither.
    for (const identity of [
      { donorName },
      { donorEmail: "spouse-card-donor@example.com" }
    ]) {
      const statement = await generateStatement(gift, identity);
      expect(statement.totalAmountCents).toBe(2500);
      const download = await downloadStatement(gift, statement.id);
      expect(download.csv).toContain(gift.transactionId);
      expect(download.csv).not.toContain("Spouse Card Holder");
      const pdf = Buffer.from(download.pdfBase64 ?? "", "base64").toString(
        "utf8"
      );
      expect(pdf).not.toContain("Spouse Card Holder");
      if (identity.donorName) {
        expect(download.csv).toContain(`donorName,${donorName}`);
        expect(pdf).toContain(`Donor: ${donorName}`);
      }
    }

    await harness.close();
  });

  it("keeps the donor when Stripe sends no payer name or email", async () => {
    const harness = await buildTestApp();
    const gift = await startGift(harness.app, "blank-payer");

    await postCheckoutEvent(gift, {
      id: "evt_blank_payer_completed",
      type: "checkout.session.completed",
      paymentStatus: "paid",
      customerEmail: null,
      customerDetails: { name: "", email: null }
    });

    expect(await adminTransaction(gift)).toMatchObject({
      status: "succeeded",
      donorName,
      donorEmail: "blank-payer-donor@example.com",
      billingName: null,
      billingEmail: null
    });

    await harness.close();
  });

  it("keeps the payer an earlier event reported when a later one has none", async () => {
    const harness = await buildTestApp();
    const gift = await startGift(harness.app, "async-payer");

    await postCheckoutEvent(gift, {
      id: "evt_async_payer_completed",
      type: "checkout.session.completed",
      paymentStatus: "unpaid",
      customerEmail: null,
      customerDetails: {
        name: "Bank Account Holder",
        email: "bank-account-holder@example.com"
      }
    });
    expect(await adminTransaction(gift)).toMatchObject({
      status: "pending",
      donorName,
      billingName: "Bank Account Holder"
    });

    await postCheckoutEvent(gift, {
      id: "evt_async_payer_succeeded",
      type: "checkout.session.async_payment_succeeded",
      paymentStatus: "paid",
      customerEmail: null,
      customerDetails: { name: "  " }
    });
    expect(await adminTransaction(gift)).toMatchObject({
      status: "succeeded",
      donorName,
      donorEmail: "async-payer-donor@example.com",
      billingName: "Bank Account Holder",
      billingEmail: "bank-account-holder@example.com"
    });

    await harness.close();
  });
});

async function startGift(app: TestApp, label: string): Promise<Gift> {
  const { accessToken: adminToken } = await login(app);
  const { accessToken } = await loginMember(app, {
    email: `${label}-donor@example.com`,
    displayName: donorName
  });
  const response = await app.inject({
    method: "POST",
    url: "/v1/member/giving/checkout-sessions",
    headers: { authorization: `Bearer ${accessToken}` },
    payload: { amountCents: 2500, currency: "USD", category: "offering" }
  });
  const checkout = expectResponseData(
    response,
    givingCheckoutSessionResponseSchema,
    "member giving checkout session"
  );
  return {
    app,
    adminToken,
    checkoutSessionId: checkout.checkoutSessionId,
    transactionId: checkout.transactionId
  };
}

async function postCheckoutEvent(
  gift: Gift,
  event: {
    id: string;
    type: string;
    paymentStatus: string;
    customerEmail: string | null;
    customerDetails: Record<string, unknown>;
  }
) {
  const response = await gift.app.inject({
    method: "POST",
    url: "/v1/webhooks/giving/stripe",
    headers: { "content-type": "application/json" },
    payload: JSON.stringify({
      id: event.id,
      type: event.type,
      created: 1770000000,
      data: {
        object: {
          id: gift.checkoutSessionId,
          payment_intent: `pi_${event.id}`,
          payment_status: event.paymentStatus,
          amount_total: 2500,
          currency: "usd",
          customer_email: event.customerEmail,
          customer_details: event.customerDetails,
          metadata: { transactionId: gift.transactionId, category: "offering" }
        }
      }
    })
  });
  expect(
    expectResponseData(
      response,
      givingWebhookAckResponseSchema,
      "giving checkout webhook"
    ).handled
  ).toBe(true);
}

async function adminTransaction(gift: Gift) {
  return expectResponseData(
    await gift.app.inject({
      method: "GET",
      url: `/v1/admin/giving/transactions/${gift.transactionId}`,
      headers: { authorization: `Bearer ${gift.adminToken}` }
    }),
    givingTransactionSchema,
    "admin giving transaction"
  );
}

async function generateStatement(
  gift: Gift,
  identity: { donorName?: string; donorEmail?: string }
) {
  return expectResponseData(
    await gift.app.inject({
      method: "POST",
      url: "/v1/admin/giving/statements/2026/generate",
      headers: { authorization: `Bearer ${gift.adminToken}` },
      payload: { clientRequestId: randomUUID(), ...identity }
    }),
    givingStatementViewSchema,
    "admin giving statement generate"
  );
}

async function downloadStatement(gift: Gift, statementId: string) {
  return expectResponseData(
    await gift.app.inject({
      method: "GET",
      url: `/v1/admin/giving/statements/${statementId}/download`,
      headers: { authorization: `Bearer ${gift.adminToken}` }
    }),
    givingExportResponseSchema,
    "admin giving statement download"
  );
}
