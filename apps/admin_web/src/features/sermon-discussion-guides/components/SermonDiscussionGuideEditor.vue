<script setup lang="ts">
import type {
  SermonDiscussionAudienceType,
  SermonDiscussionGuideCreateRequest,
  SermonDiscussionGuideStatus,
  SermonDiscussionQuestionType
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminSection from "@/core/ui/AdminSection.vue";
import type { FormErrors } from "@/core/ui/use_form_check";
import { discussionGuideLabelItems } from "../sermon_discussion_guide_presenters";
import SermonDiscussionQuestionCard from "./SermonDiscussionQuestionCard.vue";

defineProps<{
  audienceTypeOptions: SermonDiscussionAudienceType[];
  canManage: boolean;
  contentLocked: boolean;
  errors: FormErrors<"title" | "sermonId" | "audienceId">;
  form: SermonDiscussionGuideCreateRequest;
  isEditing: boolean;
  questionTypeOptions: SermonDiscussionQuestionType[];
  saving: boolean;
  statusOptions: SermonDiscussionGuideStatus[];
}>();

defineEmits<{
  addActionStep: [];
  addPrayerPrompt: [];
  addQuestion: [];
  removeActionStep: [index: number];
  removePrayerPrompt: [index: number];
  removeQuestion: [index: number];
  saveGuide: [];
}>();

const { t } = useI18n();
</script>

<template>
  <div>
    <v-row dense>
      <v-col cols="12" md="6">
        <v-text-field
          v-model="form.title"
          :disabled="!canManage || contentLocked || saving"
          :label="t('Title')"
          :error-messages="errors.title"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="3">
        <v-select
          v-model="form.status"
          :disabled="!canManage || saving"
          :items="discussionGuideLabelItems(t, 'status', statusOptions)"
          :label="t('Status')"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="3">
        <v-text-field
          v-model="form.sermonId"
          :disabled="isEditing || !canManage || contentLocked || saving"
          :label="t('Sermon ID')"
          :error-messages="errors.sermonId"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="4">
        <v-select
          v-model="form.audienceType"
          :disabled="!canManage || contentLocked || saving"
          :items="discussionGuideLabelItems(t, 'audience', audienceTypeOptions)"
          :label="t('Audience')"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="8">
        <v-text-field
          v-model="form.audienceId"
          :disabled="!canManage || contentLocked || saving || form.audienceType === 'public'"
          :label="t('Audience ID')"
          :error-messages="errors.audienceId"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12">
        <v-textarea
          v-model="form.summary"
          :disabled="!canManage || contentLocked || saving"
          :label="t('Summary')"
          density="compact"
          rows="3"
          variant="outlined"
        />
      </v-col>
    </v-row>

    <AdminSection
      class="mt-6"
      :level="3"
      :title="t('Discussion questions')"
      :description="t('Questions are linked to the sermon, not copied from the transcript.')"
    >
      <template v-if="canManage && !contentLocked && !saving" #actions>
        <v-btn variant="outlined" prepend-icon="mdi-plus" @click="$emit('addQuestion')">
          {{ t("Add question") }}
        </v-btn>
      </template>

      <p v-if="form.questions.length === 0" class="guide-editor__empty">
        {{ t("No discussion questions yet.") }}
      </p>

      <SermonDiscussionQuestionCard
        v-for="(question, index) in form.questions"
        :key="question.id"
        :can-manage="canManage && !contentLocked && !saving"
        :index="index"
        :question="question"
        :question-type-options="questionTypeOptions"
        @remove="$emit('removeQuestion', $event)"
      />
    </AdminSection>

    <AdminSection :level="3" :title="t('Action steps')">
      <template v-if="canManage && !contentLocked && !saving" #actions>
        <v-btn variant="outlined" prepend-icon="mdi-plus" @click="$emit('addActionStep')">
          {{ t("Add action") }}
        </v-btn>
      </template>

      <v-row dense>
        <v-col
          v-for="(action, index) in form.actionSteps"
          :key="action.id"
          cols="12"
        >
          <v-row dense>
            <v-col cols="12" md="4">
              <v-text-field
                v-model="action.title"
                :disabled="!canManage || contentLocked || saving"
                :label="t('Action title')"
                density="compact"
                variant="outlined"
              />
            </v-col>
            <v-col cols="12" md="7">
              <v-text-field
                v-model="action.description"
                :disabled="!canManage || contentLocked || saving"
                :label="t('Description')"
                density="compact"
                variant="outlined"
              />
            </v-col>
            <v-col cols="12" md="1">
              <v-btn
                v-if="canManage && !contentLocked && !saving"
                class="guide-editor__remove"
                icon="mdi-delete-outline"
                size="small"
                variant="text"
                :aria-label="t('Remove')"
                :title="t('Remove')"
                @click="$emit('removeActionStep', index)"
              />
            </v-col>
          </v-row>
        </v-col>
      </v-row>

    </AdminSection>

    <AdminSection :level="3" :title="t('Prayer prompts')">
      <template v-if="canManage && !contentLocked && !saving" #actions>
        <v-btn variant="outlined" prepend-icon="mdi-plus" @click="$emit('addPrayerPrompt')">
          {{ t("Add prayer") }}
        </v-btn>
      </template>

      <v-row dense>
        <v-col
          v-for="(_, index) in form.prayerPrompts"
          :key="`prayer-${index}`"
          cols="12"
        >
          <v-row dense>
            <v-col cols="12" md="11">
              <v-text-field
                v-model="form.prayerPrompts[index]"
                :disabled="!canManage || contentLocked || saving"
                :label="t('Prayer prompt')"
                density="compact"
                variant="outlined"
              />
            </v-col>
            <v-col cols="12" md="1">
              <v-btn
                v-if="canManage && !contentLocked && !saving"
                class="guide-editor__remove"
                icon="mdi-delete-outline"
                size="small"
                variant="text"
                :aria-label="t('Remove')"
                :title="t('Remove')"
                @click="$emit('removePrayerPrompt', index)"
              />
            </v-col>
          </v-row>
        </v-col>
      </v-row>

    </AdminSection>

    <div class="d-flex justify-end mt-6">
      <v-btn
        v-if="canManage"
        color="primary"
        :disabled="saving"
        :loading="saving"
        @click="$emit('saveGuide')"
      >
        {{ t("common.save") }}
      </v-btn>
    </div>
  </div>
</template>

<style scoped>
.guide-editor__empty {
  margin: 0;
  padding: var(--mbc-space-md) var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}

.guide-editor__remove {
  margin-top: 2px;
  color: var(--mbc-text-2);
}
</style>
