import { eq } from "drizzle-orm";

import type { AppTransaction } from "../../shared/db/client.js";
import { users } from "../../shared/db/schema/members.js";

/**
 * Locks the member's row, as every member update does, so the profile's
 * group projection is decided from the profile no other update is changing.
 * Returns whether the member exists.
 */
export async function lockGroupMember(
  transaction: AppTransaction,
  userId: string
): Promise<boolean> {
  const [member] = await transaction
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  return member !== undefined;
}
