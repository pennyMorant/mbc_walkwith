import type {
  MemberCreateRequest,
  MemberProfile,
  MemberRole,
  MemberStatus
} from "@mbc/api-contracts";

import type { MemberListFilters } from "@/core/api/members";

export type MemberFilterDraft = {
  query: string;
  status: MemberStatus | "";
  fellowshipGroupId: string;
};

/**
 * The member drawer's form. `clientRequestId` names one create submission:
 * it stays while the admin retries a failed or unanswered save, so the
 * backend returns the member a lost answer already created, and a new one
 * comes whenever the form is reset (a new member) or loaded with a member
 * (opening one, or the create that succeeded), or the backend refuses the
 * id as already used for another member.
 */
export type MemberEditorForm = {
  clientRequestId: string;
  email: string;
  displayName: string;
  phone: string;
  address: string;
  faithStartYear: string;
  baptizedYear: string;
  joinedChurchAt: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  status: MemberStatus;
  roles: MemberRole[];
  appLocale: "en" | "es" | "zh-Hans" | "zh-Hant";
  fellowshipGroupId: string;
  weeklyBulletin: boolean;
  sermonPublished: boolean;
  lifePostPublished: boolean;
  prayerUpdates: boolean;
};

/** The fields Save marks when it is pressed before the member can be saved. */
export type MemberSaveField =
  | "email"
  | "displayName"
  | "roles"
  | "faithStartYear"
  | "baptizedYear";

/** A member's fields as the drawer saves them, without the submission id. */
export type MemberDetailsPayload = Omit<MemberCreateRequest, "clientRequestId">;

export function createMemberEditorForm(): MemberEditorForm {
  return {
    clientRequestId: crypto.randomUUID(),
    email: "",
    displayName: "",
    phone: "",
    address: "",
    faithStartYear: "",
    baptizedYear: "",
    joinedChurchAt: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    status: "active",
    roles: ["member"],
    appLocale: "en",
    fellowshipGroupId: "",
    weeklyBulletin: true,
    sermonPublished: true,
    lifePostPublished: true,
    prayerUpdates: false
  };
}

export function resetMemberEditorForm(form: MemberEditorForm) {
  Object.assign(form, createMemberEditorForm());
}

export function loadMemberEditorForm(
  form: MemberEditorForm,
  member: MemberProfile
) {
  Object.assign(form, {
    clientRequestId: crypto.randomUUID(),
    email: member.email,
    displayName: member.displayName,
    phone: member.phone ?? "",
    address: member.address ?? "",
    faithStartYear: member.faithStartYear?.toString() ?? "",
    baptizedYear: member.baptizedYear?.toString() ?? "",
    joinedChurchAt: member.joinedChurchAt ?? "",
    emergencyContactName: member.emergencyContactName ?? "",
    emergencyContactPhone: member.emergencyContactPhone ?? "",
    status: member.status,
    roles: member.roles.length > 0 ? [...member.roles] : ["member"],
    appLocale: member.appLocale,
    fellowshipGroupId: member.fellowshipGroupId ?? "",
    weeklyBulletin: member.notificationSettings.weeklyBulletin,
    sermonPublished: member.notificationSettings.sermonPublished,
    lifePostPublished: member.notificationSettings.lifePostPublished,
    prayerUpdates: member.notificationSettings.prayerUpdates
  });
}

export function memberPayloadFromForm(
  form: MemberEditorForm
): MemberDetailsPayload {
  return {
    email: form.email.trim(),
    displayName: form.displayName.trim(),
    phone: form.phone.trim() || null,
    address: form.address.trim() || null,
    faithStartYear: nullableYear(form.faithStartYear),
    baptizedYear: nullableYear(form.baptizedYear),
    joinedChurchAt: form.joinedChurchAt || null,
    emergencyContactName: form.emergencyContactName.trim() || null,
    emergencyContactPhone: form.emergencyContactPhone.trim() || null,
    status: form.status,
    roles: [...form.roles],
    appLocale: form.appLocale,
    fellowshipGroupId: form.fellowshipGroupId.trim() || null,
    notificationSettings: {
      weeklyBulletin: form.weeklyBulletin,
      sermonPublished: form.sermonPublished,
      lifePostPublished: form.lifePostPublished,
      prayerUpdates: form.prayerUpdates
    }
  };
}

/** The create request for the form's submission. */
export function memberCreatePayloadFromForm(
  form: MemberEditorForm
): MemberCreateRequest {
  return {
    clientRequestId: form.clientRequestId,
    ...memberPayloadFromForm(form)
  };
}

export function memberFilterSnapshot(
  draft: MemberFilterDraft
): MemberListFilters {
  return {
    query: draft.query.trim(),
    status: draft.status,
    fellowshipGroupId: draft.fellowshipGroupId.trim(),
    limit: 50
  };
}

export function createMemberFilterDraft(): MemberFilterDraft {
  return {
    query: "",
    status: "",
    fellowshipGroupId: ""
  };
}

export function sameMemberFilters(
  left: MemberListFilters,
  right: MemberListFilters
) {
  return (
    left.query === right.query &&
    left.status === right.status &&
    left.fellowshipGroupId === right.fellowshipGroupId &&
    left.limit === right.limit
  );
}

export function isValidOptionalYear(value: string) {
  if (!value.trim()) {
    return true;
  }
  return (
    /^\d{4}$/.test(value.trim()) &&
    Number(value) >= 1900 &&
    Number(value) <= 2100
  );
}

function nullableYear(value: string): number | null {
  const clean = value.trim();
  return clean ? Number(clean) : null;
}
