import type {
  AiResourceReference,
  AiTaskInput,
  Sermon
} from "@mbc/api-contracts";
import { computed, type Ref } from "vue";

type SermonAiDraftForm = {
  title: string;
  speaker: string;
  sermonDate: string;
  series: string;
  primaryReference: string;
  summary: string;
  transcriptText: string;
  reviewMarkdown: string;
};

type UseSermonAiDraftsInput = {
  selectedSermon: Ref<Sermon | null>;
  editForm: SermonAiDraftForm;
};

export function useSermonAiDrafts(input: UseSermonAiDraftsInput) {
  const { selectedSermon, editForm } = input;

  const sermonAiResource = computed<AiResourceReference>(() => ({
    resourceType: "sermon",
    ...(selectedSermon.value?.id ? { resourceId: selectedSermon.value.id } : {})
  }));

  const sermonSummaryAiInput = computed<AiTaskInput>(() => ({
    title: editForm.title.trim(),
    body:
      editForm.transcriptText.trim() ||
      editForm.reviewMarkdown.trim() ||
      editForm.summary.trim(),
    reference: editForm.primaryReference.trim(),
    audience: "church members",
    context: compactAiContext([
      ["Speaker", editForm.speaker],
      ["Series", editForm.series],
      ["Sermon date", editForm.sermonDate]
    ])
  }));

  function applySermonSummaryDraft(markdown: string) {
    editForm.summary = stripMarkdownHeading(markdown).slice(0, 1200);
  }

  return {
    sermonAiResource,
    sermonSummaryAiInput,
    applySermonSummaryDraft
  };
}

function compactAiContext(
  entries: Array<[label: string, value: string]>
): AiTaskInput["context"] {
  return entries
    .map(([label, value]) => ({ label, value: value.trim() }))
    .filter((item) => item.value.length > 0);
}

function stripMarkdownHeading(markdown: string) {
  return markdown
    .split(/\r?\n/)
    .map((line) => line.replace(/^#{1,6}\s*/, "").trim())
    .filter(Boolean)
    .join("\n");
}
