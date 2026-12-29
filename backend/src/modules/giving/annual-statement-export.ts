import type { GivingTransaction } from "@mbc/api-contracts";

import { csvCell } from "../../shared/csv.js";
import { textPdf } from "./annual_statement_pdf.js";
import type { GivingRepository } from "./giving.repository.js";
import { receivedAmountCents } from "./giving_calculations.js";

export type StatementLike = NonNullable<
  Awaited<ReturnType<GivingRepository["getStatementById"]>>
>;
export type TransactionLike = GivingTransaction;

/** The church as the statement names it; empty parts are left out. */
export type StatementChurch = {
  name: string;
  address: string;
  taxId: string;
  timeZone: string;
};

/** Amounts are what the church received, so that they add up to the total. */
export function buildStatementCsv(
  statement: StatementLike,
  transactions: TransactionLike[]
) {
  return [
    ["statementId", statement.id].map(csvCell).join(","),
    ["taxYear", statement.taxYear].map(csvCell).join(","),
    ["donorName", statement.donorName].map(csvCell).join(","),
    ["donorEmail", statement.donorEmail ?? ""].map(csvCell).join(","),
    ["currency", statement.currency].map(csvCell).join(","),
    ["totalAmountCents", statement.totalAmountCents].map(csvCell).join(","),
    "",
    [
      "transactionId",
      "givenAt",
      "category",
      "amountCents",
      "currency",
      "provider",
      "providerTransactionId"
    ].join(","),
    ...transactions.map((transaction) =>
      [
        transaction.id,
        transaction.givenAt,
        transaction.category,
        receivedAmountCents(transaction),
        transaction.currency,
        transaction.provider,
        transaction.providerTransactionId ?? ""
      ]
        .map(csvCell)
        .join(",")
    )
  ].join("\n");
}

export function buildAnnualStatementPdfBase64(
  statement: StatementLike,
  transactions: TransactionLike[],
  church: StatementChurch
) {
  const lines = [
    church.name,
    ...church.address.split(/\r?\n/),
    church.taxId ? `Tax ID (EIN): ${church.taxId}` : ""
  ].filter(Boolean);
  const givenOn = new Intl.DateTimeFormat("en-CA", {
    timeZone: church.timeZone
  });
  lines.push(
    ...(lines.length > 0 ? [""] : []),
    "Annual Giving Statement",
    `Tax Year: ${statement.taxYear}`,
    `Donor: ${statement.donorName || statement.userId || "All donors"}`,
    ...(statement.donorEmail ? [`Email: ${statement.donorEmail}`] : []),
    `Currency: ${statement.currency}`,
    `Total gifts: ${dollars(statement.totalAmountCents)}`,
    "",
    "This statement lists gifts recorded by the church for the tax year.",
    "No goods or services were provided in exchange for these gifts other than",
    "intangible religious benefits.",
    "Please consult your tax advisor for deductibility questions.",
    "",
    "Transactions:",
    ...transactions.map((transaction) => {
      const received = receivedAmountCents(transaction);
      const returned =
        received === transaction.amountCents
          ? ""
          : `  (${dollars(transaction.amountCents)} less money returned)`;
      return `${givenOn.format(new Date(transaction.givenAt))}  ${transaction.category}  ${dollars(received)}${returned}  ${transaction.providerTransactionId ?? transaction.id}`;
    })
  );
  return Buffer.from(textPdf(lines)).toString("base64");
}

function dollars(amountCents: number) {
  return (amountCents / 100).toFixed(2);
}
