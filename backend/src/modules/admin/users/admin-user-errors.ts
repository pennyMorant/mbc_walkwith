import { appError } from "../../../shared/http/app-error.js";

export function adminUserNotFound(adminUserId: string) {
  return appError({
    code: "admin_user_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Admin user not found.",
    recoverable: true,
    retryable: false,
    evidence: { adminUserId },
    nextAction: "refresh"
  });
}

/** Only owners manage admin accounts, so one must stay active. */
export function adminLastActiveOwner(adminUserId: string) {
  return appError({
    code: "admin_last_active_owner",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message:
      "This is the last active owner. Make another active admin an owner first.",
    recoverable: true,
    retryable: false,
    evidence: { adminUserId },
    nextAction: "review_request"
  });
}
