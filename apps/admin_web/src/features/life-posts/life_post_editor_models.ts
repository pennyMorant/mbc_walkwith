import type { SentFormValues } from "@/core/ui/use_drawer_dirty_guard";
import type {
  ContentLocale,
  LifePost,
  LifePostCreateRequest,
  LifePostStatus,
  LifePostType,
  LifePostUpdateRequest,
  LifePostVisibility
} from "@mbc/api-contracts";

import {
  isoFromDatetimeLocal,
  nullableTrimmed
} from "./life_post_presenters";

type Translate = (key: string) => string;

/**
 * The post editor's form. `clientRequestId` names one create submission: it
 * stays while the admin retries a failed or unanswered save, and a reset
 * form has a new one. Saving an existing post does not send it.
 */
export function createLifePostEditorForm() {
  return {
    clientRequestId: crypto.randomUUID() as string,
    sourceLocale: "zh-Hans" as ContentLocale,
    type: "sunday" as LifePostType,
    title: "",
    body: "",
    meta: "",
    iconName: "church",
    startsAt: "",
    endsAt: "",
    visibility: "private" as LifePostVisibility,
    imageMediaId: null as string | null,
    imageUrl: "",
    sort: 0,
    ctaLabel: "",
    ctaUrl: "",
    registrationEnabled: false,
    registrationCapacity: null as number | null,
    registrationDeadline: "",
    registrationAllowCancellation: true,
    registrationMaxPartySize: 1,
    notifyAppOnPublish: false,
    notificationTitle: "",
    notificationBody: "",
    notificationTranslations: {
      en: { title: "", body: "" },
      es: { title: "", body: "" },
      "zh-Hans": { title: "", body: "" },
      "zh-Hant": { title: "", body: "" }
    } as Record<ContentLocale, { title: string; body: string }>,
    status: "draft" as LifePostStatus
  };
}

export type LifePostEditorForm = ReturnType<typeof createLifePostEditorForm>;

/** The fields Save marks when it is pressed before the post can be saved. */
export type LifePostSaveField =
  | "title"
  | "status"
  | "endsAt"
  | "ctaLabel"
  | "ctaUrl";

export type LifePostCommandContext = {
  editorSessionId: number;
  postId: string | null;
};

/**
 * Whether the open editor shows what a command was sent for: that post, also
 * when it was closed and opened again since, or that same new post.
 */
export function isLifePostCommandCurrent(
  intent: LifePostCommandContext,
  editorSessionId: number,
  postId: string | null
) {
  return (
    intent.postId === postId &&
    (postId !== null || intent.editorSessionId === editorSessionId)
  );
}

/** The fields only a publish sends; a save leaves them to the admin. */
const lifePostPublishOnlyFields = [
  "notifyAppOnPublish",
  "notificationTitle",
  "notificationBody",
  "notificationTranslations"
];

/** What a save sent of the form's values; the notification stays a draft. */
export function lifePostSavedValues(values: SentFormValues): SentFormValues {
  return Object.fromEntries(
    Object.entries(values).filter(
      ([key]) => !lifePostPublishOnlyFields.includes(key)
    )
  );
}

export function buildLifePostPreview(
  form: LifePostEditorForm,
  selectedPost: LifePost | null,
  t: Translate
): LifePost | null {
  if (!selectedPost && !form.title.trim()) {
    return null;
  }
  const registeredCount =
    selectedPost?.registrationSummary.registeredCount ?? 0;
  const registrationCapacity = form.registrationEnabled
    ? form.registrationCapacity
    : null;
  const registrationDeadline = form.registrationEnabled
    ? isoFromDatetimeLocal(form.registrationDeadline)
    : null;
  return {
    id: selectedPost?.id ?? "preview",
    revision: selectedPost?.revision ?? 0,
    sourceLocale: form.sourceLocale,
    type: form.type,
    title: form.title.trim() || t("New life post"),
    body: form.body.trim(),
    meta: form.meta.trim(),
    iconName: form.iconName.trim() || "church",
    startsAt: isoFromDatetimeLocal(form.startsAt),
    endsAt: isoFromDatetimeLocal(form.endsAt),
    visibility: form.visibility,
    imageMediaId: form.imageMediaId,
    imageUrl: nullableTrimmed(form.imageUrl),
    sort: form.sort,
    ctaLabel: nullableTrimmed(form.ctaLabel),
    ctaUrl: nullableTrimmed(form.ctaUrl),
    registrationEnabled: form.registrationEnabled,
    registrationCapacity,
    registrationDeadline,
    registrationAllowCancellation: form.registrationAllowCancellation,
    registrationMaxPartySize: form.registrationMaxPartySize,
    registrationSummary: {
      enabled: form.registrationEnabled,
      capacity: registrationCapacity,
      registeredCount,
      remainingCount:
        registrationCapacity === null
          ? null
          : Math.max(registrationCapacity - registeredCount, 0),
      deadline: registrationDeadline,
      allowCancellation: form.registrationAllowCancellation,
      maxPartySize: form.registrationMaxPartySize,
      myRegistrationStatus: null,
      myPartySize: null,
      myNote: null,
      myCheckedInAt: null,
      myCheckInMethod: null
    },
    status: form.status,
    updatedAt: selectedPost?.updatedAt ?? new Date().toISOString()
  };
}

export function isLifePostScheduleValid(form: LifePostEditorForm) {
  if (!form.startsAt || !form.endsAt) {
    return true;
  }
  return new Date(form.endsAt).getTime() > new Date(form.startsAt).getTime();
}

/**
 * What is wrong with the action, field by field: an action needs both a
 * label and a URL, and the URL starts with http or https.
 */
export function lifePostCtaProblems(form: LifePostEditorForm): {
  label: "missing" | null;
  url: "missing" | "notHttp" | null;
} {
  const label = nullableTrimmed(form.ctaLabel);
  const url = nullableTrimmed(form.ctaUrl);
  return {
    label: url && !label ? "missing" : null,
    url:
      label && !url
        ? "missing"
        : url && !/^https?:\/\//i.test(url)
          ? "notHttp"
          : null
  };
}

export function isLifePostCtaUrlValid(form: LifePostEditorForm) {
  const problems = lifePostCtaProblems(form);
  return !problems.label && !problems.url;
}

export function buildLifePostPayload(
  form: LifePostEditorForm,
  status: LifePostStatus | null
) {
  return {
    sourceLocale: form.sourceLocale,
    type: form.type,
    title: form.title.trim(),
    body: form.body.trim(),
    meta: form.meta.trim(),
    iconName: form.iconName.trim() || "church",
    startsAt: isoFromDatetimeLocal(form.startsAt),
    endsAt: isoFromDatetimeLocal(form.endsAt),
    visibility: form.visibility,
    imageMediaId: form.imageMediaId,
    sort: form.sort,
    ctaLabel: nullableTrimmed(form.ctaLabel),
    ctaUrl: nullableTrimmed(form.ctaUrl),
    registrationEnabled: form.registrationEnabled,
    registrationCapacity: form.registrationEnabled
      ? form.registrationCapacity
      : null,
    registrationDeadline: form.registrationEnabled
      ? isoFromDatetimeLocal(form.registrationDeadline)
      : null,
    registrationAllowCancellation: form.registrationAllowCancellation,
    registrationMaxPartySize: form.registrationMaxPartySize,
    ...(status ? { status } : {})
  } satisfies LifePostUpdateRequest;
}

export function buildLifePostCreatePayload(
  form: LifePostEditorForm,
  status: LifePostStatus | null
): LifePostCreateRequest {
  return {
    ...buildLifePostPayload(form, status),
    status: status ?? "draft",
    clientRequestId: form.clientRequestId
  };
}

export function buildLifePostPublishRequest(
  form: LifePostEditorForm,
  content?: LifePostUpdateRequest
) {
  const notificationTitle = nullableTrimmed(form.notificationTitle);
  const notificationBody = nullableTrimmed(form.notificationBody);
  const notificationTranslations: Partial<
    Record<ContentLocale, { title?: string; body?: string }>
  > = {};
  for (const locale of ["en", "es", "zh-Hans", "zh-Hant"] as const) {
    if (locale === form.sourceLocale) continue;
    const copy = form.notificationTranslations[locale];
    const title = nullableTrimmed(copy.title);
    const body = nullableTrimmed(copy.body);
    if (title || body) {
      notificationTranslations[locale] = {
        ...(title ? { title } : {}),
        ...(body ? { body } : {})
      };
    }
  }
  return {
    visibility: form.visibility === "members" ? "members" : "public",
    ...(content ? { content } : {}),
    notifyApp: form.notifyAppOnPublish,
    ...(form.notifyAppOnPublish &&
    (notificationTitle !== null ||
      notificationBody !== null ||
      Object.keys(notificationTranslations).length > 0)
      ? {
          notification: {
            sourceLocale: form.sourceLocale,
            ...(notificationTitle ? { title: notificationTitle } : {}),
            ...(notificationBody ? { body: notificationBody } : {}),
            ...(Object.keys(notificationTranslations).length > 0
              ? { translations: notificationTranslations }
              : {})
          }
        }
      : {})
  } as const;
}
