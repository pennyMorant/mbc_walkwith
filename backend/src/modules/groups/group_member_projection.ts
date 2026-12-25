import type { GroupMembershipStatus } from "@mbc/api-contracts";

import type { MemberRepository } from "../members/member.repository.js";

/** Whether a membership counts as being in the group. */
export function isInGroup(status: GroupMembershipStatus | null) {
  return status === "active" || status === "leader";
}

/**
 * Points the member profile's `fellowshipGroupId` at a group the member is
 * in, and away from one the member left to another they are still in, which
 * otherGroupId finds, or to none. The membership stays the source of
 * truth; the profile field serves Prayer and member filtering. Repositories
 * run it as part of the membership change, with the member locked.
 */
export async function projectMemberGroup(
  members: Pick<MemberRepository, "getById" | "update">,
  groupId: string,
  userId: string,
  status: GroupMembershipStatus,
  otherGroupId: () => Promise<string | null>
): Promise<void> {
  const member = await members.getById(userId);
  if (!member) {
    return;
  }
  const leavesCurrentGroup =
    status === "inactive" && member.fellowshipGroupId === groupId;
  const fellowshipGroupId =
    status !== "inactive"
      ? groupId
      : leavesCurrentGroup
        ? await otherGroupId()
        : member.fellowshipGroupId;
  if (fellowshipGroupId !== member.fellowshipGroupId) {
    await members.update(userId, { fellowshipGroupId });
  }
}
