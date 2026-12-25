import type {
  AdminCreateUserRequest,
  AdminResetPasswordRequest,
  AdminRole,
  AdminUpdateUserRequest,
  AdminUser,
  AdminUserStatus
} from "@mbc/api-contracts";

export const adminRoleItems: AdminRole[] = [
  "owner",
  "admin",
  "pastor",
  "content_editor",
  "finance",
  "viewer"
];

export type AdminUserCreateForm = {
  email: string;
  name: string;
  role: AdminRole;
  password: string;
  confirmPassword: string;
};

/** The fields Create marks when it is pressed before the account is ready. */
export type AdminUserCreateField =
  | "email"
  | "name"
  | "password"
  | "confirmPassword";

/** The fields Reset password marks when it is pressed too early. */
export type AdminUserPasswordField = "password" | "confirmPassword";

export type AdminUserEditForm = {
  name: string;
  role: AdminRole;
  status: AdminUserStatus;
  password: string;
  confirmPassword: string;
};

export function createAdminUserCreateForm(): AdminUserCreateForm {
  return {
    email: "",
    name: "",
    role: "viewer",
    password: "",
    confirmPassword: ""
  };
}

export function resetAdminUserCreateForm(form: AdminUserCreateForm) {
  Object.assign(form, createAdminUserCreateForm());
}

export function createAdminUserEditForm(): AdminUserEditForm {
  return {
    name: "",
    role: "viewer",
    status: "active",
    password: "",
    confirmPassword: ""
  };
}

/** Fills the account details; a new password being typed is saved on its own. */
export function loadAdminUserEditForm(
  form: AdminUserEditForm,
  user: AdminUser
) {
  Object.assign(form, {
    name: user.name,
    role: user.role,
    status: user.status
  });
}

export function resetAdminUserPasswordForm(form: AdminUserEditForm) {
  form.password = "";
  form.confirmPassword = "";
}

export function adminUserCreatePayloadFromForm(
  form: AdminUserCreateForm
): AdminCreateUserRequest {
  return {
    email: form.email.trim(),
    name: form.name.trim(),
    role: form.role,
    password: form.password
  };
}

export function adminUserUpdatePayloadFromForm(
  form: AdminUserEditForm
): AdminUpdateUserRequest {
  return {
    name: form.name.trim(),
    role: form.role,
    status: form.status
  };
}

export function adminUserResetPasswordPayloadFromForm(
  form: AdminUserEditForm
): AdminResetPasswordRequest {
  return { password: form.password };
}

export function passwordsMatch(password: string, confirmation: string) {
  return confirmation.length === 0 || password === confirmation;
}

/** The copy key for what a new password lacks, or null when it will do. */
export function adminNewPasswordProblem(password: string) {
  if (!password) return "form.required";
  return password.length >= 8 ? null : "auth.passwordMinimum";
}

/** The copy key for what the typed-again password lacks, or null. */
export function adminPasswordConfirmationProblem(
  password: string,
  confirmation: string
) {
  if (!confirmation) return "form.required";
  return passwordsMatch(password, confirmation)
    ? null
    : "auth.passwordMismatch";
}

export function isValidAdminEmail(value: string) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim());
}
