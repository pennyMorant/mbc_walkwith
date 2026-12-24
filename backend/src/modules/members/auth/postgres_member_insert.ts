import type { MemberCreateRequest } from "@mbc/api-contracts";

import type { AppTransaction } from "../../../shared/db/client.js";
import { memberProfiles, users } from "../../../shared/db/schema/members.js";

export async function insertMemberWithPassword(
  transaction: AppTransaction,
  input: MemberCreateRequest,
  passwordHash: string,
  updatedAt: Date
): Promise<string> {
  return insertMember(transaction, input, {
    passwordHash,
    passwordUpdatedAt: updatedAt
  });
}

export async function insertMember(
  transaction: AppTransaction,
  input: MemberCreateRequest,
  credential?: { passwordHash: string; passwordUpdatedAt: Date }
): Promise<string> {
  const [user] = await transaction
    .insert(users)
    .values({
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName,
      phone: input.phone ?? null,
      passwordHash: credential?.passwordHash ?? null,
      passwordUpdatedAt: credential?.passwordUpdatedAt ?? null,
      role: (input.roles ?? ["member"]).join(","),
      status: input.status ?? "active",
      updatedAt: credential?.passwordUpdatedAt ?? new Date()
    })
    .returning({ id: users.id });
  if (!user) {
    throw new Error("Failed to create member credential.");
  }
  const [profile] = await transaction
    .insert(memberProfiles)
    .values({
      userId: user.id,
      address: input.address ?? null,
      faithStartYear: input.faithStartYear ?? null,
      baptizedYear: input.baptizedYear ?? null,
      joinedChurchAt: input.joinedChurchAt
        ? new Date(`${input.joinedChurchAt}T00:00:00.000Z`)
        : null,
      emergencyContactName: input.emergencyContactName ?? null,
      emergencyContactPhone: input.emergencyContactPhone ?? null,
      appLocale: input.appLocale ?? "en",
      fellowshipGroupId: input.fellowshipGroupId ?? null,
      notificationSettings: input.notificationSettings ?? {}
    })
    .returning({ id: memberProfiles.id });
  if (!profile) {
    throw new Error("Failed to create member profile.");
  }
  return user.id;
}
