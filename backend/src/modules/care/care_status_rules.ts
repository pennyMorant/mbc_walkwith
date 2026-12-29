import type { CareRequestAdmin } from "@mbc/api-contracts";

import type { CareContactChange } from "./care.repository.js";

/**
 * What contacting the member changes about their request: a new one is now in
 * progress, and a next contact that was due is done. Null changes nothing.
 */
export function careRequestAfterContact(
  request: Pick<CareRequestAdmin, "status" | "nextFollowUpAt">,
  endOfToday: Date
): CareContactChange | null {
  const change: CareContactChange = {
    ...(request.status === "submitted"
      ? { status: "in_progress" as const }
      : {}),
    ...(request.nextFollowUpAt && new Date(request.nextFollowUpAt) < endOfToday
      ? { nextFollowUpAt: null }
      : {})
  };
  return Object.keys(change).length > 0 ? change : null;
}
