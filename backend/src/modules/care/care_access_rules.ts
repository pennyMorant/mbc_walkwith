import type {
  AdminRole,
  AdminUser,
  CarePrivacyLevel,
  CareRequestAdmin
} from "@mbc/api-contracts";

export type CareAdminActor = Pick<AdminUser, "id" | "name" | "role">;

/**
 * The care requests an admin may see: every one of [privacyLevels], and an
 * `assigned_team` one assigned to [adminUserId]. Lists filter by it in the
 * query, so a page holds only requests the admin may see and the next page
 * continues after them.
 */
export type CareRequestScope = {
  privacyLevels: readonly CarePrivacyLevel[];
  adminUserId: string;
};

const pastoralLevels: readonly CarePrivacyLevel[] = [
  "pastoral_only",
  "assigned_team"
];

const levelsByRole: Partial<Record<AdminRole, readonly CarePrivacyLevel[]>> = {
  owner: [...pastoralLevels, "admin_restricted"],
  admin: [...pastoralLevels, "admin_restricted"],
  pastor: pastoralLevels
};

/** The levels every admin of the role may see. */
export function carePrivacyLevelsOf(
  role: AdminRole
): readonly CarePrivacyLevel[] {
  return levelsByRole[role] ?? [];
}

export function careRequestScope(actor: CareAdminActor): CareRequestScope {
  return {
    privacyLevels: carePrivacyLevelsOf(actor.role),
    adminUserId: actor.id
  };
}

export function isInCareRequestScope(
  scope: CareRequestScope,
  request: Pick<CareRequestAdmin, "privacyLevel" | "assigneeAdminUserId">
) {
  return (
    scope.privacyLevels.includes(request.privacyLevel) ||
    (request.privacyLevel === "assigned_team" &&
      request.assigneeAdminUserId === scope.adminUserId)
  );
}
