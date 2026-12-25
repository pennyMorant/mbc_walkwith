<script setup lang="ts">
import type {
  SermonDiscussionGuideCreateRequest,
  SermonDiscussionQuestionType
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";

import { discussionGuideLabelItems } from "../sermon_discussion_guide_presenters";

defineProps<{
  canManage: boolean;
  index: number;
  question: SermonDiscussionGuideCreateRequest["questions"][number];
  questionTypeOptions: SermonDiscussionQuestionType[];
}>();

const emit = defineEmits<{
  remove: [index: number];
}>();

const { t } = useI18n();

function updateStartSeconds(
  question: SermonDiscussionGuideCreateRequest["questions"][number],
  value: unknown
) {
  if (value === "" || value === null || value === undefined) {
    question.startSeconds = null;
    return;
  }
  const parsed = Number(value);
  question.startSeconds = Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}
</script>

<template>
  <!-- A question is an inset group inside the editor card. -->
  <div class="discussion-question mt-3">
    <v-row dense>
      <v-col cols="12" md="3">
        <v-select
          v-model="question.type"
          :disabled="!canManage"
          :items="discussionGuideLabelItems(t, 'questionType', questionTypeOptions)"
          :label="t('Type')"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="7">
        <v-text-field
          v-model="question.prompt"
          :disabled="!canManage"
          :label="t('Question')"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="8" md="1">
        <v-text-field
          :disabled="!canManage"
          :label="t('Start seconds')"
          :model-value="question.startSeconds ?? ''"
          density="compact"
          type="number"
          variant="outlined"
          @update:model-value="updateStartSeconds(question, $event)"
        />
      </v-col>
      <v-col cols="4" md="1">
        <v-btn
          v-if="canManage"
          class="discussion-question__remove"
          icon="mdi-delete-outline"
          size="small"
          variant="text"
          :aria-label="t('Remove')"
          :title="t('Remove')"
          @click="emit('remove', index)"
        />
      </v-col>
    </v-row>
  </div>
</template>

<style scoped>
.discussion-question {
  padding: var(--mbc-space-md) var(--mbc-space-lg) var(--mbc-space-xs);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}

.discussion-question__remove {
  margin-top: 2px;
  color: var(--mbc-text-2);
}
</style>
