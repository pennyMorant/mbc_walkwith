import { and, eq, getTableName, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";

import type {
  ClientRequest,
  ClientRequestResult
} from "../idempotency/client_request.js";
import type { AppTransaction } from "./client.js";
import { lockClientRequest } from "./client_request_lock.js";

/** A table with the columns of `clientRequestColumns`. */
type ClientRequestTable = PgTable & {
  clientRequestId: PgColumn;
  clientRequestHash: PgColumn;
};

/** The columns a created row stores its client request in. */
export type ClientRequestValues = {
  clientRequestId: string;
  clientRequestHash: string;
};

/**
 * Creates the row of a client request once. Under a lock on the request's
 * id it first looks in table, among the rows within the parent the id is
 * unique in, for the row an earlier request with the id created, and
 * returns that as toRecord reads it, writing nothing. Otherwise create
 * inserts the row with the values it is given and audits it, or returns
 * null when the parent is gone; it checks whatever a retry would fail.
 */
export async function createForClientRequest<
  Table extends ClientRequestTable,
  T,
  Created extends T | null
>(
  transaction: AppTransaction,
  options: {
    table: Table;
    within?: SQL;
    request: ClientRequest;
    toRecord: (row: Table["$inferSelect"]) => T | Promise<T>;
    create: (values: ClientRequestValues) => Promise<Created>;
  }
): Promise<ClientRequestResult<T> | Extract<Created, null>> {
  const { table, within, request, toRecord, create } = options;
  await lockClientRequest(transaction, getTableName(table), request.id);
  const [earlier] = (await transaction
    .select()
    .from(table as PgTable)
    .where(and(within, eq(table.clientRequestId, request.id)))
    .limit(1)) as (Table["$inferSelect"] & ClientRequestValues)[];
  if (earlier) {
    return {
      status: "earlier",
      value: await toRecord(earlier),
      requestHash: earlier.clientRequestHash
    };
  }
  const value = await create({
    clientRequestId: request.id,
    clientRequestHash: request.requestHash
  });
  return (
    value === null ? null : { status: "created", value }
  ) as ClientRequestResult<T> | Extract<Created, null>;
}
