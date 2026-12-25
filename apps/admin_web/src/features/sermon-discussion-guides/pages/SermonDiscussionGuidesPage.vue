<script setup lang="ts">
import {
  sermonDiscussionAudienceTypeOptions,
  sermonDiscussionGuideStatusOptions,
  sermonDiscussionQuestionTypeOptions,
  sermonDiscussionResponseUserTypeOptions
} from "@/core/api/sermon_discussion_guides";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";

import { discussionGuideLabelItems, guideSermonName } from "../sermon_discussion_guide_presenters";

import ContentLocalizationCard from "../../content-localization/components/ContentLocalizationCard.vue";
import SermonDiscussionGuideEditor from "../components/SermonDiscussionGuideEditor.vue";
import SermonDiscussionGuideFiltersCard from "../components/SermonDiscussionGuideFiltersCard.vue";
import SermonDiscussionGuideListCard from "../components/SermonDiscussionGuideListCard.vue";
import SermonDiscussionResponsesPanel from "../components/SermonDiscussionResponsesPanel.vue";
import { useSermonDiscussionGuidesPage } from "../composables/use_sermon_discussion_guides_page";

const {
  activePanel,
  addActionStep,
  addPrayerPrompt,
  addQuestion,
  availableGuideStatusOptions,
  canManage,
  canPickSermon,
  canUseAi,
  editor,
  filters,
  guideContentLocked,
  guideFilterState,
  guideErrorMessage,
  guideErrors,
  guideForm,
  guideRefreshErrorMessage,
  guidePages,
  guides,
  guidesQuery,
  hideResponse,
  hideResponseErrorMessage,
  hidingResponseId,
  newGuide,
  removeActionStep,
  removePrayerPrompt,
  removeQuestion,
  responseErrorMessage,
  responseFilterState,
  responseFilters,
  responseRefreshErrorMessage,
  responsePages,
  responses,
  responsesQuery,
  saveErrorMessage,
  saveGuide,
  saveGuideMutation,
  selectedGuide,
  selectGuide,
  sermonNames,
  t
} = useSermonDiscussionGuidesPage();
</script>

<template>
  <div>
    <AdminPageHeader
      :title="t('nav.sermonGuides')"
      :subtitle="t('sermonGuides.subtitle')"
    >
      <template #actions>
        <v-btn
          v-if="canManage"
          color="primary"
          prepend-icon="mdi-plus"
          @click="newGuide"
        >
          {{ t("New discussion guide") }}
        </v-btn>
      </template>
    </AdminPageHeader>

    <!-- The guide list (its filters, a hairline, the rows) beside the editor. -->
    <div class="guides-layout mt-6">
      <v-card class="guides-layout__list">
        <SermonDiscussionGuideFiltersCard
          v-model="filters"
          class="pa-4"
          :status-items="discussionGuideLabelItems(t, 'status', ['', ...sermonDiscussionGuideStatusOptions])"
          :audience-items="discussionGuideLabelItems(t, 'audience', ['', ...sermonDiscussionAudienceTypeOptions])"
          :can-pick-sermon="canPickSermon"
          :filter-state="guideFilterState"
        />
        <v-divider />
        <SermonDiscussionGuideListCard
          :guides="guides"
          :selected-guide-id="selectedGuide?.id ?? null"
          :pending="guidesQuery.isPending.value"
          :fetching="guidesQuery.isFetching.value"
          :error-message="guideErrorMessage"
          :refresh-error-message="guideRefreshErrorMessage"
          :sermon-names="sermonNames"
          :has-more="guidePages.hasMore.value"
          :loading-more="guidePages.loadingMore.value"
          @load-more="guidePages.loadMore"
          @retry="guidesQuery.refetch()"
          @select="selectGuide"
        />
      </v-card>

      <v-card class="guides-layout__editor">
        <div class="guides-editor__header">
          <AdminPanelHeader
            :title="selectedGuide?.title || t('Discussion guide')"
            :subtitle="
              selectedGuide
                ? `${t('Sermon')}: ${guideSermonName(selectedGuide.sermonId, sermonNames)}`
                : t('Create a guide linked to a sermon record.')
            "
          />
        </div>
        <v-tabs v-model="activePanel" class="guides-editor__tabs" density="compact" mandatory>
          <v-tab value="guide">{{ t("Guide") }}</v-tab>
          <v-tab value="responses">{{ t("Responses") }}</v-tab>
        </v-tabs>
        <v-divider />
        <div class="guides-editor__body">
          <v-alert
            v-if="activePanel === 'guide' && saveErrorMessage"
            class="mb-4"
            type="error"
            variant="tonal"
          >
            {{ saveErrorMessage }}
          </v-alert>

          <SermonDiscussionGuideEditor
            v-if="activePanel === 'guide'"
            :audience-type-options="sermonDiscussionAudienceTypeOptions"
            :can-manage="canManage"
            :content-locked="guideContentLocked"
            :errors="guideErrors"
            :form="guideForm"
            :is-editing="Boolean(selectedGuide)"
            :question-type-options="sermonDiscussionQuestionTypeOptions"
            :saving="saveGuideMutation.isPending.value"
            :status-options="availableGuideStatusOptions"
            @add-action-step="addActionStep"
            @add-prayer-prompt="addPrayerPrompt"
            @add-question="addQuestion"
            @remove-action-step="removeActionStep"
            @remove-prayer-prompt="removePrayerPrompt"
            @remove-question="removeQuestion"
            @save-guide="saveGuide"
          />

          <ContentLocalizationCard
            v-if="activePanel === 'guide' && selectedGuide"
            resource-type="sermon_discussion_guide"
            :resource-id="selectedGuide.id"
            :revision="selectedGuide.revision"
            :fields="{
              title: guideForm.title,
              ...(guideForm.summary ? { summary: guideForm.summary } : {})
            }"
            :can-edit="canManage && !saveGuideMutation.isPending.value"
            :can-use-ai="canUseAi"
            :source-locale="guideForm.sourceLocale"
            inset
            @update:source-locale="guideForm.sourceLocale = $event"
          />

          <SermonDiscussionResponsesPanel
            v-else-if="activePanel === 'responses'"
            :can-manage="canManage"
            :command-error-message="hideResponseErrorMessage"
            :error-message="responseErrorMessage"
            :refresh-error-message="responseRefreshErrorMessage"
            :filters="responseFilters"
            :hiding-response-id="hidingResponseId"
            :pending="Boolean(selectedGuide) && responsesQuery.isPending.value"
            :fetching="Boolean(selectedGuide) && responsesQuery.isFetching.value"
            :responses="responses"
            :selected-guide="selectedGuide"
            :user-type-items="discussionGuideLabelItems(t, 'userType', ['', ...sermonDiscussionResponseUserTypeOptions])"
            :filter-state="responseFilterState"
            :has-more="responsePages.hasMore.value"
            :loading-more="responsePages.loadingMore.value"
            @load-more="responsePages.loadMore"
            @hide-response="hideResponse"
            @retry="responsesQuery.refetch()"
          />
        </div>
      </v-card>
    </div>
    <AdminUnsavedChangesDialog :guard="editor" />
  </div>
</template>

<style scoped>
.guides-layout {
  display: grid;
  grid-template-columns: minmax(300px, 1fr) minmax(0, 2fr);
  align-items: start;
  gap: var(--mbc-space-lg);
}

/* Card padding 20, 16 on phones; the title row sits 16 above the content. */
.guides-editor__header {
  padding: calc(var(--mbc-space-lg) + var(--mbc-space-xs));
  padding-bottom: 0;
}

/* Guide and responses are tabs like the plan and journey editors'. */
.guides-editor__tabs {
  margin-top: var(--mbc-space-md);
  padding-inline: var(--mbc-space-sm);
}

.guides-editor__body {
  padding: var(--mbc-space-lg) calc(var(--mbc-space-lg) + var(--mbc-space-xs))
    calc(var(--mbc-space-lg) + var(--mbc-space-xs));
}

@media (max-width: 1279px) {
  .guides-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 599px) {
  .guides-editor__header,
  .guides-editor__body {
    padding-inline: var(--mbc-space-lg);
  }
}
</style>
