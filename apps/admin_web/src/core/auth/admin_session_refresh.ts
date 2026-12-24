import { adminRefreshTokenResponseSchema } from "@mbc/api-contracts";

import {
  errorFromResponse,
  fetchApi,
  readEnvelope
} from "../api/api_response";
import {
  adminAccessTokenStorageKey,
  adminPermissionsStorageKey,
  adminUserStorageKey,
  clearStoredAdminSession,
  notifyAdminSessionCleared,
  notifyAdminSessionRefreshed
} from "./auth_storage";

type RefreshSession = () => Promise<string | null>;

export type AdminRefreshFailureDisposition = "clear_session" | "keep_session";

/**
 * Only an authentication rejection proves the refresh session is unusable.
 * Rate limits, server errors, and other temporary failures keep the stored
 * session so the administrator can retry without being signed out.
 */
export function adminRefreshFailureDisposition(
  statusCode: number
): AdminRefreshFailureDisposition {
  return statusCode === 400 || statusCode === 401 || statusCode === 403
    ? "clear_session"
    : "keep_session";
}

export function createSingleFlightSessionRefresh(refresh: RefreshSession) {
  let activeRefresh: Promise<string | null> | null = null;

  return () => {
    if (activeRefresh) {
      return activeRefresh;
    }

    activeRefresh = refresh().finally(() => {
      activeRefresh = null;
    });
    return activeRefresh;
  };
}

export async function performAdminSessionRefresh(
  baseUrl: string
): Promise<string | null> {
  const response = await fetchApi(`${baseUrl}/admin/auth/refresh`, {
    method: "POST",
    credentials: "include",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "x-client-platform": "admin"
    },
    body: JSON.stringify({})
  });

  if (!response.ok) {
    if (adminRefreshFailureDisposition(response.status) === "clear_session") {
      clearStoredAdminSession();
      notifyAdminSessionCleared();
      return null;
    }
    throw await errorFromResponse(response);
  }

  const json = await readEnvelope<unknown>(response);
  const session = adminRefreshTokenResponseSchema.parse(json.data);
  localStorage.setItem(adminAccessTokenStorageKey, session.accessToken);
  localStorage.setItem(adminUserStorageKey, JSON.stringify(session.user));
  localStorage.setItem(
    adminPermissionsStorageKey,
    JSON.stringify(session.permissions)
  );
  notifyAdminSessionRefreshed();
  return session.accessToken;
}
