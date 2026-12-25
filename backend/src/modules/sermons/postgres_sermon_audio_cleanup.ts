import type { SermonAudioCleanupReason } from "@mbc/api-contracts";
import { and, eq } from "drizzle-orm";

import type { AppTransaction } from "../../shared/db/client.js";
import { sermonAudioCleanupTasks } from "../../shared/db/schema/sermons.js";
import { untouchedCleanupTask } from "../../shared/object_cleanup/postgres_cleanup_claim.js";

export function scheduleSermonAudioCleanup(
  transaction: AppTransaction,
  input: {
    sermonId: string;
    storagePath: string;
    reason: SermonAudioCleanupReason;
  }
) {
  return transaction
    .insert(sermonAudioCleanupTasks)
    .values(input)
    .onConflictDoNothing({ target: sermonAudioCleanupTasks.storagePath });
}

/**
 * Removes a new upload's candidate as the upload is bound. Once an attempt
 * has claimed it, its object may be gone: the binding fails instead.
 */
export async function discardSermonAudioCleanupCandidate(
  transaction: AppTransaction,
  storagePath: string
) {
  const [discarded] = await transaction
    .delete(sermonAudioCleanupTasks)
    .where(
      and(
        eq(sermonAudioCleanupTasks.storagePath, storagePath),
        untouchedCleanupTask(sermonAudioCleanupTasks)
      )
    )
    .returning({ id: sermonAudioCleanupTasks.id });
  if (!discarded) {
    throw new Error("Sermon audio cleanup candidate was not found.");
  }
}
