import type {
  ContentLocale,
  Sermon,
  SermonReference,
  UpdateSermonRequest
} from "@mbc/api-contracts";
import { computed, reactive, type Ref } from "vue";

import {
  bibleVerseName,
  parseVerseId,
  verseIdOfReference
} from "@/core/i18n/bible_books";
import { useI18n } from "@/core/i18n/i18n";
import { useFormCheck } from "@/core/ui/use_form_check";

import { useSermonFileImports } from "./use_sermon_file_imports";

type Translate = (key: string) => string;

/** Something publishing needs, and the part of the editor it is in. */
export type SermonMissing = {
  part: "audio" | "details";
  label: string;
  ok: boolean;
};

type UseSermonEditorFormsInput = {
  selectedSermon: Ref<Sermon | null>;
  t: Translate;
};

export function useSermonEditorForms(input: UseSermonEditorFormsInput) {
  const { selectedSermon, t } = input;
  const { locale } = useI18n();
  const editForm = reactive({
    sourceLocale: "zh-Hans" as ContentLocale,
    title: "",
    speaker: "",
    sermonDate: "",
    series: "",
    topics: [] as string[],
    primaryReference: "",
    summary: "",
    transcriptText: "",
    transcriptSource: "",
    reviewMarkdown: "",
    coverMediaId: null as string | null,
    references: [] as SermonReference[]
  });

  const manualSermonForm = reactive({
    clientRequestId: crypto.randomUUID(),
    sourceLocale: "zh-Hans" as ContentLocale,
    title: "",
    speaker: "",
    sermonDate: "",
    series: "",
    topics: [] as string[],
    primaryReference: "",
    summary: "",
    transcriptText: "",
    transcriptSource: "manual",
    reviewMarkdown: ""
  });

  const {
    importManualManuscriptFile,
    importTranscriptFile,
    manualManuscriptImportError,
    manualManuscriptImportPending,
    resetManualManuscriptImport,
    resetTranscriptImport,
    transcriptImportError,
    transcriptImportPending
  } = useSermonFileImports({
    manualTarget: manualSermonForm,
    transcriptTarget: editForm
  });

  const cleanedReferences = computed(() =>
    editForm.references
      .filter((reference) => reference.verseId.trim())
      .map((reference) => ({
        reference: reference.reference.trim() || verseName(reference.verseId),
        verseId: reference.verseId.trim(),
        note: reference.note.trim(),
        startSeconds:
          reference.startSeconds === null || reference.startSeconds === undefined
            ? null
            : Math.max(0, Number(reference.startSeconds) || 0)
      }))
  );

  function verseName(verseId: string) {
    const verse = parseVerseId(verseId.trim());
    return verse ? bibleVerseName(verse, locale.value) : verseId.trim();
  }

  // A reference left blank is not saved; one with words needs its verse.
  const referenceCheck = useFormCheck<string>(() =>
    Object.fromEntries(
      editForm.references.map((reference, index) => [
        index,
        !reference.verseId.trim() &&
        (reference.reference.trim() || reference.note.trim())
          ? t("form.choose")
          : null
      ])
    )
  );

  const cleanedManualTopics = computed(() =>
    cleanTopics(manualSermonForm.topics)
  );

  // What publishing needs; the text, summary and verses can follow.
  const missing = computed<SermonMissing[]>(() => {
    const items: SermonMissing[] = [
      { part: "details", label: t("sermonField.title"), ok: Boolean(editForm.title.trim()) },
      { part: "details", label: t("sermonField.speaker"), ok: Boolean(editForm.speaker.trim()) },
      { part: "details", label: t("sermonField.date"), ok: Boolean(editForm.sermonDate.trim()) },
      { part: "audio", label: t("sermonField.audio"), ok: selectedSermon.value?.audio.status === "ready" }
    ];
    return items.filter((item) => !item.ok);
  });

  // Every save needs these, also of a draft.
  const detailsCheck = useFormCheck(() => ({
    title: editForm.title.trim() ? null : t("form.required"),
    speaker: editForm.speaker.trim() ? null : t("form.required"),
    sermonDate: editForm.sermonDate.trim() ? null : t("form.required")
  }));

  // What a new sermon is missing when Create is pressed.
  const manualSermonCheck = useFormCheck(() => ({
    title: manualSermonForm.title.trim() ? null : t("form.required"),
    speaker: manualSermonForm.speaker.trim() ? null : t("form.required"),
    sermonDate: manualSermonForm.sermonDate.trim() ? null : t("form.required")
  }));

  /** Fills the form; a transcript file still being read stays its import. */
  function applySermonToDetail(sermon: Sermon) {
    if (
      selectedSermon.value?.id !== sermon.id ||
      !transcriptImportPending.value
    ) {
      resetTranscriptImport();
    }
    selectedSermon.value = sermon;
    editForm.title = sermon.title;
    editForm.sourceLocale = sermon.sourceLocale;
    editForm.speaker = sermon.speaker;
    editForm.sermonDate = sermon.sermonDate;
    editForm.series = sermon.series ?? "";
    editForm.topics = [...sermon.topics];
    editForm.primaryReference = sermon.primaryReference ?? "";
    editForm.summary = sermon.summary ?? "";
    editForm.transcriptText = sermon.transcript?.text ?? "";
    editForm.transcriptSource = sermon.transcript?.source ?? "";
    editForm.reviewMarkdown = sermon.reviewMarkdown ?? "";
    editForm.coverMediaId = sermon.coverMediaId;
    editForm.references = sermon.references.map((reference) => ({
      ...reference
    }));
  }

  // A reset form is a new submission.
  function resetManualSermonForm() {
    resetManualManuscriptImport();
    manualSermonCheck.reset();
    manualSermonForm.clientRequestId = crypto.randomUUID();
    manualSermonForm.title = "";
    manualSermonForm.sourceLocale = "zh-Hans";
    manualSermonForm.speaker = "";
    manualSermonForm.sermonDate = "";
    manualSermonForm.series = "";
    manualSermonForm.topics = [];
    manualSermonForm.primaryReference = "";
    manualSermonForm.summary = "";
    manualSermonForm.transcriptText = "";
    manualSermonForm.transcriptSource = "manual";
    manualSermonForm.reviewMarkdown = "";
  }

  function buildUpdatePayload(status?: Sermon["status"]): UpdateSermonRequest {
    return {
      sourceLocale: editForm.sourceLocale,
      title: editForm.title.trim(),
      speaker: editForm.speaker.trim(),
      sermonDate: editForm.sermonDate.trim(),
      series: blankToNull(editForm.series),
      topics: cleanTopics(editForm.topics),
      primaryReference: blankToNull(editForm.primaryReference),
      summary: blankToNull(editForm.summary),
      ...(status ? { status } : {}),
      references: withMainVerse(
        cleanedReferences.value,
        editForm.primaryReference,
        selectedSermon.value?.primaryReference ?? ""
      ),
      transcript: editForm.transcriptText.trim()
        ? {
            text: editForm.transcriptText.trim(),
            source: blankToNull(editForm.transcriptSource),
            updatedAt: null
          }
        : null,
      reviewMarkdown: blankToNull(editForm.reviewMarkdown),
      coverMediaId: editForm.coverMediaId
    };
  }

  function addReference() {
    editForm.references.push({
      reference: "",
      verseId: "",
      note: "",
      startSeconds: null
    });
  }

  function removeReference(index: number) {
    editForm.references.splice(index, 1);
  }

  return {
    editForm,
    manualSermonForm,
    manualManuscriptImportPending,
    manualManuscriptImportError,
    transcriptImportPending,
    transcriptImportError,
    missing,
    detailsCheck,
    manualSermonCheck,
    cleanedReferences,
    referenceCheck,
    cleanedManualTopics,
    applySermonToDetail,
    resetManualSermonForm,
    importManualManuscriptFile,
    importTranscriptFile,
    buildUpdatePayload,
    addReference,
    removeReference,
    blankToNull
  };
}

/**
 * The main Scripture is the first verse the App links to: it is written once,
 * and follows when it is corrected (`before` is what was saved).
 */
export function withMainVerse(
  references: SermonReference[],
  main: string,
  before: string
): SermonReference[] {
  const isMain = (reference: SermonReference) =>
    !reference.note && reference.reference === before.trim();
  const others = references.filter((reference) => !isMain(reference));
  if (!main.trim()) return others;
  const verseId = verseIdOfReference(main);
  if (!verseId) return references;
  if (others.some((reference) => reference.verseId === verseId)) return others;
  const saved = references.find(isMain);
  return [
    {
      reference: main.trim(),
      verseId,
      note: "",
      startSeconds: saved?.verseId === verseId ? saved.startSeconds : null
    },
    ...others
  ];
}

function blankToNull(value: string): string | null {
  const clean = value.trim();
  return clean ? clean : null;
}

function cleanTopics(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}
