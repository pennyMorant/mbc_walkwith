import { sql } from "drizzle-orm";

import type { AppTransaction } from "./client.js";

/**
 * Holds a lock on a client request id in scope (the kind of record the
 * request creates) until the transaction ends. A create takes it before it
 * looks for the record an earlier request with the id created, so two
 * copies of one request in flight at once run one after the other and the
 * second finds the first's record; requests with other ids do not wait.
 * The two-key advisory lock does not share keys with the one-key locks
 * other transactions take.
 */
export async function lockClientRequest(
  transaction: AppTransaction,
  scope: string,
  clientRequestId: string
) {
  await transaction.execute(
    sql`select pg_advisory_xact_lock(hashtext(${scope}), hashtext(${clientRequestId}))`
  );
}
