<script setup lang="ts">
import { getAdminSermon } from "@/core/api/sermons";
import { formatAdminCalendarDate } from "@/core/i18n/date_time";
import { useAdminCreateDeepLink } from "@/core/navigation/use_admin_create_deep_link";
import { useAdminResourceDeepLink } from "@/core/navigation/use_admin_resource_deep_link";
import { formatApiErrorMessage } from "@/core/api/api_errors";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminDeepLinkState from "@/core/ui/AdminDeepLinkState.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import AdminAiDraftPanel from "../../ai/components/AdminAiDraftPanel.vue";
import ContentLocalizationCard from "../../content-localization/components/ContentLocalizationCard.vue";
import SermonAudioCleanupCard from "../components/SermonAudioCleanupCard.vue";
import MediaImagePicker from "@/features/settings/components/MediaImagePicker.vue";

import SermonAudioField from "../components/SermonAudioField.vue";
import SermonCreateDrawer from "../components/SermonCreateDrawer.vue";
import SermonDiscussionLines from "../components/SermonDiscussionLines.vue";
import SermonDetailsFields from "../components/SermonDetailsFields.vue";
import SermonEditorActions from "../components/SermonEditorActions.vue";
import SermonLibraryCard from "../components/SermonLibraryCard.vue";
import SermonReferencesTab from "../components/SermonReferencesTab.vue";
import SermonTextFields from "../components/SermonTextFields.vue";
import { useSermonsPageController } from "../composables/use_sermons_page_controller";
import { sermonLabel, sermonStatusTone } from "../sermon_presenters";

const {
  addReference,
  applySermonSummaryDraft,
  archiveCurrentSermon,
  audioPlaybackUrl,
  audioProblem,
  authStore,
  canDeleteAudio,
  canUploadAudio,
  cancelCreateSermon,
  createDrawer,
  createManualSermon,
  createManualSermonMutation,
  deleteAudioMutation,
  deleteCurrentAudio,
  deleteCurrentSermon,
  detailDrawer,
  detailsErrors,
  discussionCount,
  discussionForm,
  discussionQuery,
  editForm,
  editor,
  facetsQuery,
  filterState,
  filters,
  goToPart,
  importManualManuscriptFile,
  importTranscriptFile,
  loadAudioPreviewMutation,
  loadMore,
  loadSelectedAudioPreview,
  locale,
  manualAudioFile,
  manualCoverFile,
  manualManuscriptImportError,
  manualManuscriptImportPending,
  manualSermonErrors,
  manualSermonForm,
  missing,
  nextCursor,
  openCreateSermon,
  openParts,
  openSermon,
  publishCurrentSermon,
  referenceErrors,
  refreshList,
  removeReference,
  returnCurrentSermonDraft,
  saveAndPublishMutation,
  saveAndReviewMutation,
  saveCurrentSermon,
  selectedSermon,
  sermonAiResource,
  sermonAudioErrorMessage,
  sermonMutationErrorMessage,
  sermonRecordCommandPending,
  sermonSummaryAiInput,
  sermonWritePending,
  sermons,
  sermonsQuery,
  submitCurrentSermonReview,
  t,
  topicOptions,
  transcriptImportError,
  transcriptImportPending,
  translationDrafts,
  updateMutation,
  uploadAudio,
  uploadAudioMutation
} = useSermonsPageController();
const deepLink = useAdminResourceDeepLink(getAdminSermon, (sermon) =>
  editor.requestLeave(() => openSermon(sermon))
);
useAdminCreateDeepLink(openCreateSermon, () => authStore.can("sermons:create"));
</script>

<template>
  <div>
    <AdminDeepLinkState
      :pending="deepLink.pending.value"
      :error-message="deepLink.error.value ? t('nav.openResourceFailed') : ''"
      :retry-label="t('common.refresh')"
      @retry="deepLink.retry"
    />
    <AdminPageHeader :title="t('nav.sermons')" :subtitle="t('sermons.subtitle')">
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="sermonsQuery.isFetching.value"
          @refresh="refreshList"
        />
        <v-btn
          v-if="authStore.can('sermons:create')"
          color="primary"
          prepend-icon="mdi-plus"
          @click="openCreateSermon"
        >
          {{ t("sermonPage.new") }}
        </v-btn>
      </template>
    </AdminPageHeader>

    <SermonLibraryCard
      class="mt-6"
      :filters="filters"
      :sermons="sermons"
      :pending="sermonsQuery.isPending.value"
      :fetching="sermonsQuery.isFetching.value"
      :error="sermonsQuery.error.value"
      :has-more="Boolean(nextCursor)"
      :topic-options="topicOptions"
      :topics-loading="facetsQuery.isPending.value"
      :filter-state="filterState"
      @load-more="loadMore"
      @retry="sermonsQuery.refetch()"
      @open="openSermon"
    />

    <SermonAudioCleanupCard />

    <SermonCreateDrawer
      v-if="authStore.can('sermons:create')"
      v-model:open="createDrawer"
      v-model:audio-file="manualAudioFile"
      v-model:cover-file="manualCoverFile"
      :form="manualSermonForm"
      :errors="manualSermonErrors"
      :loading="createManualSermonMutation.isPending.value"
      :error="createManualSermonMutation.error.value"
      :import-pending="manualManuscriptImportPending"
      :import-error="manualManuscriptImportError"
      :topic-options="topicOptions"
      :topics-loading="facetsQuery.isPending.value"
      @import-manuscript-file="importManualManuscriptFile"
      @cancel="cancelCreateSermon"
      @submit="createManualSermon"
    />

    <AdminResponsiveDrawer
      v-model="detailDrawer"
      :desktop-width="640"
    >
      <div v-if="selectedSermon" class="pa-6 pb-0">
        <AdminDrawerHeader
          :title="selectedSermon.title"
          :subtitle="`${selectedSermon.speaker} · ${formatAdminCalendarDate(selectedSermon.sermonDate, locale)}`"
          :close-label="t('common.close')"
          @close="detailDrawer = false"
        >
          <template #meta>
            <AdminStatusBadge
              :label="sermonLabel(t, 'status', selectedSermon.status)"
              :tone="sermonStatusTone(selectedSermon.status)"
            />
          </template>
        </AdminDrawerHeader>

        <v-form
          class="mt-5"
          :disabled="sermonRecordCommandPending"
          @submit.prevent="saveCurrentSermon"
        >
          <AdminSection id="sermon-audio" :level="3" :title="t('sermonField.audio')">
            <SermonAudioField
              :sermon="selectedSermon"
              :playback-url="audioPlaybackUrl"
              :problem="audioProblem"
              :error-message="sermonAudioErrorMessage"
              :can-upload="canUploadAudio"
              :can-delete="canDeleteAudio"
              :uploading="uploadAudioMutation.isPending.value"
              :deleting="deleteAudioMutation.isPending.value"
              :loading-playback="loadAudioPreviewMutation.isPending.value"
              @upload="uploadAudio($event)"
              @listen="loadSelectedAudioPreview"
              @delete="deleteCurrentAudio"
            />
          </AdminSection>

          <AdminSection
            id="sermon-details"
            class="mt-6"
            :level="3"
            :title="t('sermonPage.create.groupDetails')"
          >
            <SermonDetailsFields
              :form="editForm"
              :errors="detailsErrors"
              :topic-options="topicOptions"
              :topics-loading="facetsQuery.isPending.value"
            />
          </AdminSection>

          <AdminSection
            class="mt-6"
            :level="3"
            :title="t('sermonField.cover')"
            :subtitle="t('sermons.coverHelp')"
          >
            <MediaImagePicker v-model="editForm.coverMediaId" :alt-text="editForm.title" />
          </AdminSection>

          <SermonTextFields
            class="mt-6"
            :form="editForm"
            :import-pending="transcriptImportPending"
            :import-error="transcriptImportError"
            @import-file="importTranscriptFile"
          />

          <v-expansion-panels
            v-model="openParts"
            class="mt-4"
            multiple
            variant="accordion"
            elevation="0"
          >
            <v-expansion-panel value="discussion">
              <v-expansion-panel-title>
                {{ t("sermons.discussion") }}
                <span v-if="discussionCount" class="sermon-editor__count admin-tabular">{{ discussionCount }}</span>
              </v-expansion-panel-title>
              <v-expansion-panel-text eager>
                <AdminDataState
                  :pending="discussionQuery.isPending.value"
                  :error-message="discussionQuery.data.value ? '' : formatApiErrorMessage(discussionQuery.error.value, t)"
                  :empty="false"
                  empty-title=""
                  :retry-label="t('common.refresh')"
                  @retry="discussionQuery.refetch()"
                >
                  <p class="sermon-editor__hint">{{ t("sermons.discussionHelp") }}</p>
                  <SermonDiscussionLines
                    v-model="discussionForm.questions"
                    :label="t('Question')"
                    :add-label="t('sermons.addQuestion')"
                    :max-length="1000"
                  />
                  <SermonDiscussionLines
                    v-model="discussionForm.actionSteps"
                    :label="t('sermons.actionStep')"
                    :add-label="t('sermons.addActionStep')"
                    :max-length="160"
                  />
                  <SermonDiscussionLines
                    v-model="discussionForm.prayerPrompts"
                    :label="t('sermons.prayerPrompt')"
                    :add-label="t('sermons.addPrayerPrompt')"
                    :max-length="500"
                  />
                </AdminDataState>
              </v-expansion-panel-text>
            </v-expansion-panel>
            <v-expansion-panel value="references" :title="t('sermons.moreReferences')">
              <v-expansion-panel-text eager>
                <SermonReferencesTab
                  :references="editForm.references"
                  :errors="referenceErrors"
                  @add="addReference"
                  @remove="removeReference"
                />
              </v-expansion-panel-text>
            </v-expansion-panel>
            <v-expansion-panel
              v-if="authStore.can('ai:use')"
              value="summary"
              :title="t('ai.sermonSummaryTitle')"
            >
              <v-expansion-panel-text>
                <AdminAiDraftPanel
                  task="sermon_summary"
                  :title="t('ai.sermonSummaryTitle')"
                  :subtitle="t('ai.sermonSummarySubtitle')"
                  :button-label="t('ai.generateSermonSummary')"
                  :apply-label="t('ai.applyToSummary')"
                  :input="sermonSummaryAiInput"
                  :resource="sermonAiResource"
                  :can-use="authStore.can('ai:use')"
                  :disabled="
                    !editForm.title.trim() &&
                    !editForm.transcriptText.trim() &&
                    !editForm.reviewMarkdown.trim() &&
                    !editForm.summary.trim()
                  "
                  @apply="applySermonSummaryDraft"
                />
              </v-expansion-panel-text>
            </v-expansion-panel>
            <v-expansion-panel value="translations" :title="t('localization.title')">
              <v-expansion-panel-text eager>
                <!-- Gone with the drawer: what fails later is told in a toast. -->
                <ContentLocalizationCard
                  v-if="detailDrawer"
                  class="mt-0"
                  inset
                  untitled
                  :key="selectedSermon.id"
                  v-model:drafts="translationDrafts"
                  resource-type="sermon"
                  :resource-id="selectedSermon.id"
                  :revision="selectedSermon.revision"
                  :fields="{ title: editForm.title, ...(editForm.summary ? { summary: editForm.summary } : {}), ...(editForm.transcriptText ? { transcriptText: editForm.transcriptText } : {}) }"
                  :can-edit="authStore.can(selectedSermon.status === 'published' ? 'sermons:publish' : 'sermons:update')"
                  :can-use-ai="authStore.can('ai:use')"
                  :source-locale="editForm.sourceLocale"
                  @update:source-locale="editForm.sourceLocale = $event"
                />
              </v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
          <SermonEditorActions
            class="admin-drawer-footer sermon-editor__footer"
            :sermon="selectedSermon"
            :error-message="sermonMutationErrorMessage"
            :missing="missing"
            :can-update="authStore.can('sermons:update')"
            :can-publish="authStore.can('sermons:publish')"
            :saving="updateMutation.isPending.value"
            :publishing="saveAndPublishMutation.isPending.value"
            :submitting="saveAndReviewMutation.isPending.value"
            :command-pending="sermonWritePending"
            @save="saveCurrentSermon"
            @publish="publishCurrentSermon"
            @submit-review="submitCurrentSermonReview"
            @return-draft="returnCurrentSermonDraft"
            @archive="archiveCurrentSermon"
            @delete="deleteCurrentSermon"
            @go-to="goToPart"
          />
        </v-form>
      </div>
    </AdminResponsiveDrawer>
    <AdminUnsavedChangesDialog :guard="editor" />
  </div>
</template>

<style scoped>
.sermon-editor__count,
.sermon-editor__hint {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}

.sermon-editor__hint {
  margin: 0 0 var(--mbc-space-md);
}

.sermon-editor__count {
  margin-left: var(--mbc-space-sm);
}

/* Edge to edge at the drawer's foot, as in the create drawer. */
.sermon-editor__footer {
  margin-top: var(--mbc-space-xl);
  margin-inline: calc(-1 * var(--mbc-space-xl));
  padding: var(--mbc-space-md) var(--mbc-space-xl) var(--mbc-space-xl);
}
</style>
