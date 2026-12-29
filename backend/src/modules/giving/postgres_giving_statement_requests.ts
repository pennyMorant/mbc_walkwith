import { eq } from "drizzle-orm";

import type { AppDbOrTransaction } from "../../shared/db/client.js";
import { lockClientRequest } from "../../shared/db/client_request_lock.js";
import { annualStatements } from "../../shared/db/schema/giving.js";
import type { ClientRequestStatement } from "./giving.repository.js";
import { statementFromRow } from "./postgres_giving_mappers.js";

/**
 * Locks an admin's statement submission id for the rest of the
 * transaction and returns the statement it generated, with its request
 * hash: copies of one submission in flight at once run one after the
 * other, and each later one finds the first's statement.
 */
export async function lockStatementClientRequest(
  transaction: AppDbOrTransaction,
  clientRequestId: string
): Promise<ClientRequestStatement | null> {
  await lockClientRequest(
    transaction,
    "annual_statement.generate",
    clientRequestId
  );
  const [row] = await transaction
    .select()
    .from(annualStatements)
    .where(eq(annualStatements.clientRequestId, clientRequestId))
    .limit(1);
  return row?.clientRequestHash
    ? { statement: statementFromRow(row), requestHash: row.clientRequestHash }
    : null;
}
