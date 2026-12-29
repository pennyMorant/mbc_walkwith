import { and, desc, eq, inArray, ne, or } from "drizzle-orm";

import type { AppTransaction } from "../../shared/db/client.js";
import { groupMemberships } from "../../shared/db/schema/groups.js";

export function activeGroupMembershipFilter(groupId: string) {
  return and(
    eq(groupMemberships.groupId, groupId),
    or(
      eq(groupMemberships.status, "active"),
      eq(groupMemberships.status, "leader")
    )
  );
}

export function groupMembershipFilter(groupId: string, userId: string) {
  return and(
    eq(groupMemberships.groupId, groupId),
    eq(groupMemberships.userId, userId)
  );
}

/** Another group the member is in, the one joined or changed last. */
export async function otherActiveGroupId(
  transaction: AppTransaction,
  groupId: string,
  userId: string
): Promise<string | null> {
  const [row] = await transaction
    .select({ groupId: groupMemberships.groupId })
    .from(groupMemberships)
    .where(
      and(
        eq(groupMemberships.userId, userId),
        ne(groupMemberships.groupId, groupId),
        inArray(groupMemberships.status, ["active", "leader"])
      )
    )
    .orderBy(desc(groupMemberships.updatedAt), desc(groupMemberships.groupId))
    .limit(1);
  return row?.groupId ?? null;
}
