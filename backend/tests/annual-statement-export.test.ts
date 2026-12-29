import { describe, expect, it } from "vitest";

import {
  buildAnnualStatementPdfBase64,
  buildStatementCsv
} from "../src/modules/giving/annual-statement-export.js";

describe("annual statement export", () => {
  it("builds donor statement CSV and PDF content", () => {
    const statement = {
      id: "statement-2025",
      userId: "member-1",
      donorName: "MBC Member",
      donorEmail: "member@example.com",
      taxYear: 2025,
      totalAmountCents: 12345,
      currency: "USD",
      status: "ready",
      pdfObjectKey: null,
      downloadUrl: null,
      generatedAt: "2026-01-05T00:00:00.000Z",
      updatedAt: "2026-01-05T00:00:00.000Z"
    } as const;
    const transactions = [
      {
        id: "gift-1",
        userId: "member-1",
        donorName: "MBC Member",
        donorEmail: "member@example.com",
        donorAddress: "",
        // Paid with someone else's card: the statement names the donor.
        billingName: "Spouse Card Holder",
        billingEmail: "spouse-card@example.com",
        provider: "stripe",
        providerTransactionId: "pi_123",
        providerCheckoutSessionId: "cs_123",
        amountCents: 12345,
        feeCents: 345,
        netAmountCents: 12000,
        refundedAmountCents: 0,
        currency: "USD",
        category: "offering",
        fundId: null,
        status: "succeeded",
        reconciliationStatus: "reconciled",
        payoutId: "po_123",
        availableOn: "2026-01-06T00:00:00.000Z",
        disputeId: null,
        disputeStatus: "none",
        disputedAmountCents: 0,
        reviewKey: null,
        reviewedAt: null,
        reviewedByName: null,
        givenAt: "2025-12-24T20:00:00.000Z",
        createdAt: "2025-12-24T20:00:00.000Z"
      }
    ] as const;

    const csv = buildStatementCsv(statement, [...transactions]);
    expect(csv).toContain("statementId,statement-2025");
    expect(csv).toContain("totalAmountCents,12345");
    expect(csv).toContain("gift-1,2025-12-24T20:00:00.000Z,offering,12345");
    expect(csv).toContain("donorName,MBC Member");
    expect(csv).not.toContain("Spouse Card Holder");

    const pdf = Buffer.from(
      buildAnnualStatementPdfBase64(statement, [...transactions], {
        name: "示例教会",
        address: "1 Example St\nExample City",
        taxId: "00-0000000",
        timeZone: "America/Los_Angeles"
      }),
      "base64"
    ).toString("utf8");
    expect(pdf).toContain("%PDF-1.4");
    // 示例教会, in the font that has Chinese.
    expect(pdf).toContain("/F2 10 Tf <793a4f8b65594f1a> Tj");
    expect(pdf).toContain("(Example City) Tj");
    expect(pdf).toContain("Tax ID \\(EIN\\): 00-0000000");
    expect(pdf).toContain("Annual Giving Statement");
    expect(pdf).toContain("Total gifts: 123.45");
    expect(pdf).toContain("Donor: MBC Member");
    expect(pdf).not.toContain("Spouse Card Holder");
  });
});
