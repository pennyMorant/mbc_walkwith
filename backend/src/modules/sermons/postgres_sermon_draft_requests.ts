import { eq } from "drizzle-orm";

import type { AppTransaction } from "../../shared/db/client.js";
import { lockClientRequest } from "../../shared/db/client_request_lock.js";
import { sermons } from "../../shared/db/schema/sermons.js";

/**
 * Locks an admin draft submission's id for the rest of the transaction and
 * returns the sermon row that submission created, or null. Copies of one
 * submission in flight at once wait here, and each later one finds the
 * first's sermon once it commits.
 */
export async function lockSermonDraftRequest(
  transaction: AppTransaction,
  clientRequestId: string
) {
  await lockClientRequest(transaction, "sermon.draft", clientRequestId);
  const [row] = await transaction
    .select()
    .from(sermons)
    .where(eq(sermons.clientRequestId, clientRequestId))
    .limit(1);
  return row ?? null;
}
