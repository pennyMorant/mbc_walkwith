import type { AuditLogInput } from "../../audit/audit.repository.js";
import type {
  AdminUserChange,
  AdminUserRecord
} from "../auth/admin-auth.repository.js";

// Admin account audit rows record the name, role and status only: never a
// password, its hash, or the email address.

export function adminUserCreateAudit(
  actorAdminUserId: string | null,
  user: AdminUserRecord
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "admin.user.create",
    resourceType: "admin_user",
    resourceId: user.id,
    afterJson: adminUserSnapshot(user)
  };
}

/** Someone without an account asked for one, so there is no actor. */
export function adminUserRegisterAudit(user: AdminUserRecord): AuditLogInput {
  return {
    ...adminUserCreateAudit(null, user),
    action: "admin.user.register"
  };
}

export function adminUserRejectAudit(
  actorAdminUserId: string | null,
  user: AdminUserRecord
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "admin.user.reject",
    resourceType: "admin_user",
    resourceId: user.id,
    beforeJson: adminUserSnapshot(user)
  };
}

export function adminUserUpdateAudit(
  actorAdminUserId: string | null,
  { before, after }: AdminUserChange
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "admin.user.update",
    resourceType: "admin_user",
    resourceId: after.id,
    beforeJson: adminUserSnapshot(before),
    afterJson: adminUserSnapshot(after)
  };
}

/** A new password: `reset` by an owner, `change` by the admin themselves. */
export function adminUserPasswordAudit(
  actorAdminUserId: string | null,
  action: "admin.user.reset_password" | "admin.user.change_password",
  user: AdminUserRecord
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action,
    resourceType: "admin_user",
    resourceId: user.id,
    afterJson: adminUserSnapshot(user)
  };
}

function adminUserSnapshot(user: AdminUserRecord) {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    status: user.status
  };
}
