import {
  adminLoginResponseSchema,
  adminRegisterRequestSchema,
  adminRegisterResponseSchema,
  adminRegistrationSchema,
  adminSessionSchema,
  adminChangePasswordRequestSchema,
  type AdminChangePasswordRequest,
  type AdminLoginRequest,
  type AdminLoginResponse,
  type AdminRegisterRequest,
  type AdminRegisterResponse,
  type AdminRegistration,
  type AdminSession
} from "@mbc/api-contracts";

import { apiClient } from "./client";

export async function loginAdmin(
  input: AdminLoginRequest
): Promise<AdminLoginResponse> {
  return apiClient.postData("/admin/auth/login", input, adminLoginResponseSchema);
}

/** Whether co-workers may ask for an account on the sign-in page. */
export async function getAdminRegistration(): Promise<AdminRegistration> {
  return apiClient.getData("/admin/auth/registration", adminRegistrationSchema);
}

/** Asks for an account; an owner approves it before it can sign in. */
export async function registerAdmin(
  input: AdminRegisterRequest
): Promise<AdminRegisterResponse> {
  return apiClient.postData(
    "/admin/auth/register",
    adminRegisterRequestSchema.parse(input),
    adminRegisterResponseSchema
  );
}

export async function getAdminSession(): Promise<AdminSession> {
  return apiClient.getData("/admin/auth/me", adminSessionSchema);
}

export async function logoutAdmin(refreshToken: string | null): Promise<void> {
  await apiClient.post("/admin/auth/logout", {
    refreshToken: refreshToken ?? undefined
  });
}

export async function changeAdminPassword(
  input: AdminChangePasswordRequest
): Promise<AdminSession> {
  const payload = adminChangePasswordRequestSchema.parse(input);
  return apiClient.postData(
    "/admin/auth/change-password",
    payload,
    adminSessionSchema
  );
}
