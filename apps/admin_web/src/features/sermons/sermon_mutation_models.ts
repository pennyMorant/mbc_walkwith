import type {
  ContentLocale,
  CreateLocalSermonDraftRequest,
  Sermon,
  UpdateSermonRequest
} from "@mbc/api-contracts";

/**
 * The manual draft form. `clientRequestId` names one submission: it stays
 * while the admin retries a failed or unanswered create, so the backend
 * returns the draft a lost answer already created, and a new one comes
 * once a draft is created or the form is reset (and with every page visit).
 */
export type ManualSermonFormValues = {
  clientRequestId: string;
  sourceLocale: ContentLocale;
  title: string;
  speaker: string;
  sermonDate: string;
  series: string;
  topics: string[];
  primaryReference: string;
  summary: string;
  transcriptText: string;
  transcriptSource: string;
  reviewMarkdown: string;
};

export type ManualSermonCreateIntent = {
  draft: CreateLocalSermonDraftRequest;
  selectedSermonId: string | null;
  detailDrawerOpen: boolean;
};

export type SermonUpdateIntent = {
  sermonId: string;
  revision: number;
  payload: UpdateSermonRequest;
};

export type SermonCommandIntent = {
  sermonId: string;
  revision: number;
};

export function manualSermonCreateIntent(
  form: ManualSermonFormValues,
  view: { selectedSermonId: string | null; detailDrawerOpen: boolean }
): ManualSermonCreateIntent {
  const transcriptText = form.transcriptText.trim();
  const reviewMarkdown = form.reviewMarkdown.trim();
  return {
    draft: {
      clientRequestId: form.clientRequestId,
      sourceLocale: form.sourceLocale,
      title: form.title.trim(),
      speaker: form.speaker.trim(),
      sermonDate: form.sermonDate.trim(),
      series: blankToNull(form.series),
      topics: cleanTopics(form.topics),
      primaryReference: blankToNull(form.primaryReference),
      summary: blankToNull(form.summary),
      ...(transcriptText
        ? {
            transcript: {
              text: transcriptText,
              source: blankToNull(form.transcriptSource),
              updatedAt: null
            }
          }
        : {}),
      ...(reviewMarkdown ? { reviewMarkdown } : {})
    },
    selectedSermonId: view.selectedSermonId,
    detailDrawerOpen: view.detailDrawerOpen
  };
}

export function sameManualSermonCreateIntent(
  form: ManualSermonFormValues,
  intent: ManualSermonCreateIntent
) {
  const current = manualSermonCreateIntent(form, {
    selectedSermonId: intent.selectedSermonId,
    detailDrawerOpen: intent.detailDrawerOpen
  });
  return samePayload(current.draft, intent.draft);
}

/**
 * After a draft is created: the form is cleared when it still holds what
 * was sent, and either way its next create is a new submission.
 */
export function finishManualSermonCreate(
  form: ManualSermonFormValues,
  intent: ManualSermonCreateIntent,
  resetForm: () => void
) {
  if (sameManualSermonCreateIntent(form, intent)) {
    resetForm();
  }
  if (form.clientRequestId === intent.draft.clientRequestId) {
    form.clientRequestId = crypto.randomUUID();
  }
}

export function isManualSermonCreateViewCurrent(
  selectedSermon: Pick<Sermon, "id"> | null,
  detailDrawerOpen: boolean,
  intent: ManualSermonCreateIntent
) {
  return (
    (selectedSermon?.id ?? null) === intent.selectedSermonId &&
    detailDrawerOpen === intent.detailDrawerOpen
  );
}

export function sermonUpdateIntent(
  sermonId: string,
  revision: number,
  payload: UpdateSermonRequest
): SermonUpdateIntent {
  return { sermonId, revision, payload };
}

export function sameSermonUpdateIntent(
  selectedSermon: Pick<Sermon, "id" | "revision"> | null,
  payload: UpdateSermonRequest,
  intent: SermonUpdateIntent
) {
  return selectedSermon?.id === intent.sermonId &&
    selectedSermon.revision === intent.revision &&
    samePayload(payload, intent.payload);
}

export function sermonCommandIntent(
  sermonId: string,
  revision: number
): SermonCommandIntent {
  return { sermonId, revision };
}

export function isCurrentSermonIntent(
  selectedSermon: Pick<Sermon, "id" | "revision"> | null,
  intent: SermonCommandIntent
) {
  return selectedSermon?.id === intent.sermonId &&
    selectedSermon.revision === intent.revision;
}

export function sermonMutationTargetsSelection(
  selectedSermon: Pick<Sermon, "id" | "revision"> | null,
  variables: unknown
) {
  if (!selectedSermon) return false;
  if (typeof variables === "string") return selectedSermon.id === variables;
  if (!variables || typeof variables !== "object") return false;
  const candidate = variables as { sermonId?: unknown; revision?: unknown };
  if (candidate.sermonId !== selectedSermon.id) return false;
  return (
    typeof candidate.revision !== "number" ||
    candidate.revision === selectedSermon.revision
  );
}

function samePayload(left: object | null, right: object | null) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function blankToNull(value: string): string | null {
  const clean = value.trim();
  return clean ? clean : null;
}

function cleanTopics(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}
