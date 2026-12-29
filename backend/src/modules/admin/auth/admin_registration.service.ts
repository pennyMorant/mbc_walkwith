import { randomUUID } from "node:crypto";

import {
  adminRegistrationCode,
  type AdminRegisterRequest
} from "@mbc/api-contracts";

import type { SettingsRepository } from "../../settings/settings.repository.js";
import { adminRegistrationSettingKey } from "../../settings/feature_switches.js";
import {
  adminUserNotFound,
  adminUserNotPending
} from "../users/admin-user-errors.js";
import {
  adminUserRegisterAudit,
  adminUserRejectAudit
} from "../users/admin_user_audit.js";
import type { AdminAuthRepository } from "./admin-auth.repository.js";
import {
  adminRegistrationClosed,
  adminRegistrationFull
} from "./admin-auth-errors.js";
import { hashPassword } from "./password-hasher.js";

/** So that a stranger cannot fill the list the owner has to read. */
export const maxPendingAdminUsers = 50;

/**
 * Co-workers ask for an admin account on the sign-in page. The account can
 * do nothing until an owner approves it (`PATCH /v1/admin/users/:id`) and
 * chooses its role; an owner may also reject it, which deletes it.
 */
export class AdminRegistrationService {
  constructor(
    private readonly repository: Pick<
      AdminAuthRepository,
      "createUser" | "deletePendingUser" | "listUsers"
    >,
    private readonly settings: Pick<SettingsRepository, "getByKey">
  ) {}

  /** Open only while the stored value is `true`; it is off by default. */
  async isOpen(): Promise<boolean> {
    const setting = await this.settings.getByKey(adminRegistrationSettingKey);
    return setting?.value === true;
  }

  /**
   * Returns the code the person reads to the owner. An email that already
   * has an account changes nothing and gets a code of no account, so the page
   * does not tell a stranger who the admins are, and the owner sees that the
   * account waiting under that email is not this person's.
   */
  async register(input: AdminRegisterRequest): Promise<string> {
    if (!(await this.isOpen())) {
      throw adminRegistrationClosed();
    }
    if ((await this.countPending()) >= maxPendingAdminUsers) {
      throw adminRegistrationFull();
    }
    const user = await this.repository.createUser(
      {
        email: input.email,
        name: input.name,
        role: "viewer",
        status: "pending",
        passwordHash: await hashPassword(input.password)
      },
      adminUserRegisterAudit
    );
    return adminRegistrationCode(user?.id ?? randomUUID());
  }

  async countPending(): Promise<number> {
    const users = await this.repository.listUsers();
    return users.filter((user) => user.status === "pending").length;
  }

  async reject(
    adminUserId: string,
    actorAdminUserId: string | null
  ): Promise<void> {
    const result = await this.repository.deletePendingUser(
      adminUserId,
      (user) => adminUserRejectAudit(actorAdminUserId, user)
    );
    if (result === "not_found") {
      throw adminUserNotFound(adminUserId);
    }
    if (result === "not_pending") {
      throw adminUserNotPending(adminUserId);
    }
  }
}
