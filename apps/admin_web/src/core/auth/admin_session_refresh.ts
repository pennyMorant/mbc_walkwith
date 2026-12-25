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

type RefreshSession = (rejectedToken: string | null) => Promise<string | null>;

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

  return (rejectedToken: string | null) => {
    if (activeRefresh) {
      return activeRefresh;
    }

    activeRefresh = refresh(rejectedToken).finally(() => {
      activeRefresh = null;
    });
    return activeRefresh;
  };
}

// How long a tab waits for the refresh another tab just made to be stored.
const otherTabPollMs = 100;
const otherTabPolls = 20;

/**
 * Renews the session after the API refused `rejectedToken`, and returns the
 * access token to go on with, or null once signed out. Every tab shares one
 * refresh cookie and one stored session, and the backend accepts each
 * refresh token once, so a tab whose session another tab renewed uses that
 * one. `wait` is a delay in milliseconds.
 */
export async function performAdminSessionRefresh(
  baseUrl: string,
  rejectedToken: string | null,
  wait: (milliseconds: number) => Promise<void> = delay
): Promise<string | null> {
  const stored = localStorage.getItem(adminAccessTokenStorageKey);
  if (stored && stored !== rejectedToken) {
    return stored;
  }

  let response = await postRefresh(baseUrl);
  if (response.status === 409) {
    // Another tab sent the same refresh token first. Its answer is stored
    // in a moment; if that tab closed before, the cookie may still have
    // been replaced, so the refresh is tried once more.
    for (let poll = 0; poll < otherTabPolls; poll += 1) {
      await wait(otherTabPollMs);
      const renewed = localStorage.getItem(adminAccessTokenStorageKey);
      if (renewed !== stored) {
        return renewed;
      }
    }
    response = await postRefresh(baseUrl);
  }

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

function postRefresh(baseUrl: string) {
  return fetchApi(`${baseUrl}/admin/auth/refresh`, {
    method: "POST",
    credentials: "include",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "x-client-platform": "admin"
    },
    body: JSON.stringify({})
  });
}

function delay(milliseconds: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}
