import type {
  NewcomerProfile,
  NewcomerStatus,
  NewcomerUpdateRequest
} from "@mbc/api-contracts";

import { contactDayInput, contactDayMoment } from "@/core/contact/contact_record";

export interface NewcomerListFilterForm {
  query: string;
  status: NewcomerStatus | "";
}

export interface NewcomerListFilterSnapshot {
  query: string;
  status: NewcomerStatus | "";
}

export function createNewcomerListFilterForm(): NewcomerListFilterForm {
  return { query: "", status: "" };
}

export function newcomerListFilterSnapshot(
  filters: NewcomerListFilterForm
): NewcomerListFilterSnapshot {
  return {
    query: filters.query.trim(),
    status: filters.status
  };
}

export function sameNewcomerListFilters(
  current: NewcomerListFilterSnapshot,
  next: NewcomerListFilterSnapshot
) {
  return current.query === next.query && current.status === next.status;
}

export function newcomerForm(
  newcomer?: Partial<NewcomerProfile>
) {
  return {
    status: newcomer?.status ?? ("new" as NewcomerStatus),
    assigneeName: newcomer?.assigneeName ?? "",
    nextContactDay: contactDayInput(newcomer?.nextFollowUpAt ?? null),
    preferredLanguage: newcomer?.preferredLanguage ?? "",
    interest: newcomer?.interest ?? "",
    linkedMemberUserId: newcomer?.linkedMemberUserId ?? ""
  };
}

export type NewcomerForm = ReturnType<typeof newcomerForm>;

export function newcomerPayload(form: NewcomerForm): NewcomerUpdateRequest {
  return {
    status: form.status,
    assigneeName: form.assigneeName.trim(),
    nextFollowUpAt: contactDayMoment(form.nextContactDay),
    preferredLanguage: form.preferredLanguage.trim(),
    interest: form.interest.trim(),
    linkedMemberUserId: form.linkedMemberUserId.trim() || null
  };
}
