import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { AnnualStatementService } from "../src/modules/giving/annual_statement.service.js";
import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryGivingRepository } from "../src/modules/giving/in-memory-giving.repository.js";

const church = async () => ({
  name: "Example Church",
  address: "",
  taxId: "",
  timeZone: "America/Los_Angeles"
});

describe("annual statement service", () => {
  it("uses every exact confirmed gift without the admin list limit", async () => {
    const repository = new InMemoryGivingRepository(new InMemoryAuditRepository());
    const service = new AnnualStatementService(repository, church);
    const userId = "member-many-gifts";
    for (let index = 0; index < 205; index += 1) {
      await repository.createTransaction({
        userId,
        donorName: "Many Gifts",
        donorEmail: "many-gifts@example.com",
        provider: "stripe",
        providerTransactionId: `pi_many_gifts_${index}`,
        amountCents: 100,
        currency: "USD",
        category: "offering",
        status: "succeeded",
        givenAt: new Date(`2040-06-${String((index % 28) + 1).padStart(2, "0")}T12:00:00.000Z`)
      });
    }
    await repository.createTransaction({
      userId: "member-similar-email",
      donorName: "Many Gifts Other",
      donorEmail: "many-gifts+other@example.com",
      provider: "stripe",
      providerTransactionId: "pi_similar_email",
      amountCents: 9999,
      currency: "USD",
      category: "offering",
      status: "succeeded",
      givenAt: new Date("2040-06-01T12:00:00.000Z")
    });

    const statement = await service.generate(null, 2040, {
      clientRequestId: randomUUID(),
      userId,
      donorName: "Many Gifts",
      donorEmail: "many-gifts@example.com"
    });
    expect(statement.totalAmountCents).toBe(20500);
    expect(statement.pdfObjectKey).toBeNull();
    const exported = await service.exportById(statement.id);
    expect(exported?.csv).toContain("pi_many_gifts_204");
    expect(exported?.csv).not.toContain("pi_similar_email");
    const pdf = Buffer.from(exported?.pdfBase64 ?? "", "base64").toString(
      "utf8"
    );
    expect(pdf).toContain("/Count 7");
    expect(pdf).toContain("pi_many_gifts_204");
  });

  it("names a member picked without a name as on the latest gift", async () => {
    const repository = new InMemoryGivingRepository(new InMemoryAuditRepository());
    const service = new AnnualStatementService(repository, church);
    for (const [donorName, month] of [
      ["Synthetic Donor", "06"],
      ["Earlier Name", "02"]
    ] as const) {
      await repository.createTransaction({
        userId: "member-unnamed",
        donorName,
        donorEmail: "unnamed@example.com",
        provider: "stripe",
        providerTransactionId: `pi_unnamed_${month}`,
        amountCents: 1000,
        currency: "USD",
        category: "offering",
        status: "succeeded",
        givenAt: new Date(`2042-${month}-01T12:00:00.000Z`)
      });
    }
    for (const donor of [
      { userId: "member-unnamed" },
      { donorEmail: "unnamed@example.com" }
    ]) {
      const statement = await service.generate(null, 2042, {
        clientRequestId: randomUUID(),
        ...donor
      });
      expect(statement).toMatchObject({
        donorName: "Synthetic Donor",
        donorEmail: "unnamed@example.com",
        totalAmountCents: 2000
      });
      expect((await service.view(statement)).outdated).toBe(false);
    }
  });

  it("requires regeneration when confirmed gifts change", async () => {
    const repository = new InMemoryGivingRepository(new InMemoryAuditRepository());
    const service = new AnnualStatementService(repository, church);
    const transaction = await repository.createTransaction({
      userId: "member-stale-statement",
      donorName: "Stale Statement",
      donorEmail: "stale-statement@example.com",
      provider: "stripe",
      providerTransactionId: "pi_stale_statement",
      amountCents: 4200,
      currency: "USD",
      category: "offering",
      status: "succeeded",
      givenAt: new Date("2041-06-01T12:00:00.000Z")
    });
    const statement = await service.generate(null, 2041, {
      clientRequestId: randomUUID(),
      userId: transaction.userId,
      donorName: transaction.donorName,
      donorEmail: transaction.donorEmail
    });
    await repository.applyRefundStateByProviderTransactionId(
      "stripe",
      "pi_stale_statement",
      { refundedAmountCents: 4200, readAt: new Date(), metadata: {} }
    );

    await expect(service.exportById(statement.id)).rejects.toMatchObject({
      code: "statement_stale",
      nextAction: "regenerate_statement"
    });
  });

  it("does not combine different currencies", async () => {
    const repository = new InMemoryGivingRepository(new InMemoryAuditRepository());
    const service = new AnnualStatementService(repository, church);
    for (const [currency, providerTransactionId] of [
      ["USD", "pi_currency_usd"],
      ["EUR", "pi_currency_eur"]
    ] as const) {
      await repository.createTransaction({
        userId: "member-multi-currency",
        donorName: "Multi Currency",
        donorEmail: "multi-currency@example.com",
        provider: "stripe",
        providerTransactionId,
        amountCents: 1000,
        currency,
        category: "offering",
        status: "succeeded",
        givenAt: new Date("2042-06-01T12:00:00.000Z")
      });
    }

    await expect(
      service.generate(null, 2042, {
        clientRequestId: randomUUID(),
        userId: "member-multi-currency"
      })
    ).rejects.toMatchObject({
      code: "statement_currency_mismatch",
      nextAction: "review_giving_records"
    });
  });

  it("adds up what the church kept and marks a changed statement outdated", async () => {
    const repository = new InMemoryGivingRepository(new InMemoryAuditRepository());
    const service = new AnnualStatementService(repository, church);
    const give = (providerTransactionId: string, givenAt: string) =>
      repository.createTransaction({
        userId: "member-returned",
        donorName: "Returned Gifts",
        donorEmail: "returned@example.com",
        provider: "stripe",
        providerTransactionId,
        amountCents: 5000,
        currency: "USD",
        category: "offering",
        status: "succeeded",
        givenAt: new Date(givenAt)
      });
    // Still December 31 where the church is.
    await give("pi_new_years_eve", "2044-01-01T06:00:00.000Z");
    await give("pi_partly_refunded", "2043-06-01T12:00:00.000Z");
    await give("pi_next_year", "2044-01-01T09:00:00.000Z");
    const refund = (refundedAmountCents: number) =>
      repository.applyRefundStateByProviderTransactionId(
        "stripe",
        "pi_partly_refunded",
        { refundedAmountCents, readAt: new Date(), metadata: {} }
      );
    await refund(2000);

    const generate = () =>
      service.generate(null, 2043, {
        clientRequestId: randomUUID(),
        userId: "member-returned"
      });
    const statement = await generate();
    expect(statement.totalAmountCents).toBe(8000);
    expect(await service.view(statement)).toMatchObject({
      outdated: false,
      downloadAvailable: true
    });
    const pdf = Buffer.from(
      (await service.exportById(statement.id))!.pdfBase64,
      "base64"
    ).toString("latin1");
    expect(pdf).toContain("2043-12-31  offering  50.00");
    expect(pdf).toContain("30.00  \\(50.00 less money returned\\)");
    expect(pdf).not.toContain("pi_next_year");

    await refund(5000);
    expect(await service.view(statement)).toMatchObject({
      outdated: true,
      downloadAvailable: false
    });
    // The list shows the newest; two in one millisecond have none.
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect((await generate()).totalAmountCents).toBe(5000);
    const listed = await repository.listStatementsForUser("member-returned", {
      limit: 20
    });
    expect(listed.items.map((item) => item.totalAmountCents)).toEqual([5000]);
  });
});
