import type {
  CarePrivacyLevel,
  CareRequestAdmin,
  CareRequestStatus,
  CareRequestUpdateRequest
} from "@mbc/api-contracts";

import type { CareRequestFilters } from "@/core/api/care";
import { contactDayInput, contactDayMoment } from "@/core/contact/contact_record";

export type CareFilterDraft = {
  query: string;
  status: CareRequestStatus | "";
};

export type CareRequestEditorForm = {
  status: CareRequestStatus;
  privacyLevel: CarePrivacyLevel;
  assigneeAdminUserId: string | null;
  nextContactDay: string;
  internalNote: string;
};

export function careFilterSnapshot(
  draft: CareFilterDraft
): CareRequestFilters {
  return {
    query: draft.query.trim(),
    status: draft.status,
    limit: 100
  };
}

export function careRequestEditorForm(
  request?: CareRequestAdmin
): CareRequestEditorForm {
  return {
    status: request?.status ?? "submitted",
    privacyLevel: request?.privacyLevel ?? "pastoral_only",
    assigneeAdminUserId: request?.assigneeAdminUserId ?? null,
    nextContactDay: contactDayInput(request?.nextFollowUpAt ?? null),
    internalNote: request?.internalNote ?? ""
  };
}

export function careRequestPayloadFromForm(
  form: CareRequestEditorForm
): CareRequestUpdateRequest {
  return {
    status: form.status,
    privacyLevel: form.privacyLevel,
    assigneeAdminUserId: form.assigneeAdminUserId || null,
    nextFollowUpAt: contactDayMoment(form.nextContactDay),
    internalNote: form.internalNote.trim()
  };
}
