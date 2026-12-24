import { sql } from "drizzle-orm";

import type { AppDb } from "../../shared/db/client.js";

type AppTransaction = Parameters<Parameters<AppDb["transaction"]>[0]>[0];

/**
 * Serializes writers of the same resources until the transaction ends. The
 * transaction keeps the default read committed isolation, so its next
 * statement sees what the writer it waited for committed. A serializable one
 * takes its snapshot before the wait and fails with 40001 instead.
 */
export async function lockServingWriters(
  transaction: AppTransaction,
  scope: "assignment" | "assignment_record" | "availability" | "role",
  resourceIds: string[]
) {
  const lockKeys = [...new Set(resourceIds)]
    .map((resourceId) => `serving:${scope}:${resourceId}`)
    .sort();
  for (const lockKey of lockKeys) {
    await transaction.execute(
      sql`select pg_advisory_xact_lock(hashtext(${lockKey}))`
    );
  }
}
