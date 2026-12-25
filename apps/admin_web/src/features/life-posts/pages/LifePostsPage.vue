<script setup lang="ts">
import type { ContentLocale } from "@mbc/api-contracts";
import { ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { getLifePost, translateLifePostNotification } from "@/core/api/life_posts";
import { useAdminCreateDeepLink } from "@/core/navigation/use_admin_create_deep_link";
import { useAdminResourceDeepLink } from "@/core/navigation/use_admin_resource_deep_link";
import AdminConfirmDialog from "@/core/ui/AdminConfirmDialog.vue";
import AdminDeepLinkState from "@/core/ui/AdminDeepLinkState.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";

import AdminAiDraftPanel from "../../ai/components/AdminAiDraftPanel.vue";
import ContentLocalizationCard from "../../content-localization/components/ContentLocalizationCard.vue";
import LifeEventRegistrationsCard from "../components/LifeEventRegistrationsCard.vue";
import LifePostDetailsFields from "../components/LifePostDetailsFields.vue";
import LifePostEditorActions from "../components/LifePostEditorActions.vue";
import LifePostLibraryCard from "../components/LifePostLibraryCard.vue";
import LifePostNotificationPanel from "../components/LifePostNotificationPanel.vue";
import LifePostPreviewCard from "../components/LifePostPreviewCard.vue";
import LifePostPublishChecklist from "../components/LifePostPublishChecklist.vue";
import { useLifePostsPageController } from "../composables/use_life_posts_page_controller";
import { lifeLabel, lifePostUpdatedLine } from "../life_post_presenters";

const notificationLocale = ref<ContentLocale>("en");
const translatingNotificationLocale = ref<ContentLocale | null>(null);
const notificationLocaleOptions: Array<{ title: string; value: ContentLocale }> = [
  { title: "English", value: "en" },
  { title: "Español", value: "es" },
  { title: "简体中文", value: "zh-Hans" },
  { title: "繁體中文", value: "zh-Hant" }
];

async function translateNotificationTarget(locale: ContentLocale) {
  if (
    translatingNotificationLocale.value ||
    locale === form.sourceLocale ||
    !selectedPost.value
  ) return;
  const title = form.notificationTitle.trim() || form.title.trim();
  const body = form.notificationBody.trim() || form.body.trim();
  if (!title && !body) return;
  const postId = selectedPost.value.id;
  const targetAtStart = { ...form.notificationTranslations[locale] };
  translatingNotificationLocale.value = locale;
  try {
    const translated = await translateLifePostNotification(postId, {
      targetLocale: locale,
      ...(title ? { title } : {}),
      ...(body ? { body } : {})
    });
    const currentTarget = form.notificationTranslations[locale];
    if (
      selectedPost.value?.id !== postId ||
      (form.notificationTitle.trim() || form.title.trim()) !== title ||
      (form.notificationBody.trim() || form.body.trim()) !== body ||
      currentTarget.title !== targetAtStart.title ||
      currentTarget.body !== targetAtStart.body
    ) {
      return;
    }
    form.notificationTranslations[locale] = {
      title: translated.title ?? "",
      body: translated.body ?? ""
    };
  } catch (error) {
    if (selectedPost.value?.id === postId) {
      showToast(formatApiErrorMessage(error, t), "error");
    }
  } finally {
    translatingNotificationLocale.value = null;
  }
}

const {
  authStore,
  locale,
  t,
  selectedPost,
  drawer,
  editor,
  snackbar,
  confirmDialog,
  lifePostTypes,
  lifePostIcons,
  sortOptions,
  filters,
  postsError,
  postsRefreshError,
  form,
  registrationFilters,
  registrationPage,
  registrationPageCount,
  registrationTotal,
  registrationInitialErrorMessage,
  registrationRefreshErrorMessage,
  registrationCommandErrorMessage,
  registrationDialogErrorMessages,
  registrationFormErrors,
  registrationEditDialog,
  registrationCreateDialog,
  checkInCodeDialog,
  postsQuery,
  postPages,
  registrationsQuery,
  createMutation,
  updateMutation,
  publishMutation,
  submitReviewMutation,
  returnDraftMutation,
  archiveMutation,
  unpublishMutation,
  deleteMutation,
  exportPending,
  createPending,
  checkInCodePending,
  updateStatusPending,
  updatePending,
  registrationCommandPending,
  posts,
  registrations,
  saveErrors,
  previewPost,
  imagePreviewUrl,
  uploadImageMutation,
  imageUploadErrorMessage,
  lifePostMutationErrorMessage,
  lifePostCommandPending,
  translationDrafts,
  showToast,
  lifePostAiInput,
  notificationAiInput,
  lifePostAiResource,
  publishReadinessChecks,
  isPublishReady,
  openPost,
  postFilterState,
  refreshPosts,
  newPost,
  saveLifePost,
  submitCurrentLifePostReview,
  returnLifePostToDraft,
  publishCurrentLifePost,
  unpublishCurrentLifePost,
  openRegistrationEditor,
  openRegistrationCreator,
  registrationFilterState,
  setRegistrationPage,
  closeCheckInCodeDialog,
  exportRegistrations,
  createRegistration,
  createCheckInCode,
  updateRegistrationStatus,
  updateRegistration,
  iconLabel,
  formatSchedule,
  formatDateTime,
  uploadSelectedImage,
  clearImage,
  applyLifePostAiDraft,
  applyNotificationAiDraft,
  requestArchive,
  requestDelete,
  confirmPendingAction
} = useLifePostsPageController();
const deepLink = useAdminResourceDeepLink(getLifePost, (post) =>
  editor.requestLeave(() => openPost(post))
);
useAdminCreateDeepLink(newPost, () => authStore.can("life_posts:update"));
</script>

<template>
  <div>
    <AdminDeepLinkState
      :pending="deepLink.pending.value"
      :error-message="deepLink.error.value ? t('nav.openResourceFailed') : ''"
      :retry-label="t('common.refresh')"
      @retry="deepLink.retry"
    />
    <AdminPageHeader :title="t('nav.lifePosts')" :subtitle="t('life.pageSubtitle')">
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="postsQuery.isFetching.value"
          @refresh="refreshPosts"
        />
        <v-btn
          v-if="authStore.can('life_posts:update')"
          color="primary"
          prepend-icon="mdi-plus"
          @click="newPost"
        >
          {{ t("New post") }}
        </v-btn>
      </template>
    </AdminPageHeader>

    <LifePostLibraryCard
      :filters="filters"
      :posts="posts"
      :pages="postPages"
      :pending="postsQuery.isPending.value"
      :error="postsError"
      :refresh-error="postsRefreshError"
      :format-schedule="formatSchedule"
      :filter-state="postFilterState"
      @open="openPost"
      @retry="refreshPosts"
    />

    <AdminResponsiveDrawer v-model="drawer" :desktop-width="520">
      <div class="pa-5">
        <AdminDrawerHeader
          :title="selectedPost ? selectedPost.title : t('New life post')"
          :subtitle="
            selectedPost
              ? `${lifeLabel(t, 'type', selectedPost.type)} · ${lifePostUpdatedLine(selectedPost, t, locale)}`
              : ''
          "
          :close-label="t('common.close')"
          @close="drawer = false"
        />
        <LifePostPreviewCard
          v-if="previewPost"
          :post="previewPost"
          :icon-label="iconLabel"
          :format-schedule="formatSchedule"
        />
        <LifeEventRegistrationsCard
          v-if="
            selectedPost?.registrationEnabled &&
            authStore.can('life_posts:update')
          "
          :post="selectedPost"
          :filters="registrationFilters"
          :filter-state="registrationFilterState"
          :registrations="registrations"
          :page="registrationPage"
          :page-count="registrationPageCount"
          :total="registrationTotal"
          :pending="registrationsQuery.isPending.value"
          :fetching="registrationsQuery.isFetching.value"
          :initial-error-message="registrationInitialErrorMessage"
          :refresh-error-message="registrationRefreshErrorMessage"
          :command-error-message="registrationCommandErrorMessage"
          :dialog-error-messages="registrationDialogErrorMessages"
          :form-errors="registrationFormErrors"
          :edit-dialog="registrationEditDialog"
          :create-dialog="registrationCreateDialog"
          :check-in-code-dialog="checkInCodeDialog"
          :export-loading="exportPending"
          :update-status-loading="updateStatusPending"
          :update-loading="updatePending"
          :create-loading="createPending"
          :check-in-code-loading="checkInCodePending"
          :command-pending="registrationCommandPending"
          :format-date-time="formatDateTime"
          @add-registration="openRegistrationCreator"
          @create-check-in-code="createCheckInCode(false)"
          @rotate-check-in-code="createCheckInCode(true)"
          @export-csv="exportRegistrations"
          @retry="registrationsQuery.refetch()"
          @update-page="setRegistrationPage"
          @edit-registration="openRegistrationEditor"
          @update-status="updateRegistrationStatus"
          @close-edit="registrationEditDialog.show = false"
          @save-edit="updateRegistration"
          @close-create="registrationCreateDialog.show = false"
          @save-create="createRegistration"
          @close-check-in-code="closeCheckInCodeDialog"
        />
        <v-form
          class="mt-5"
          :disabled="lifePostCommandPending"
          @submit.prevent="saveLifePost"
        >
          <template v-if="authStore.can('life_posts:update')">
            <LifePostDetailsFields
              v-model="form"
              :life-post-types="lifePostTypes"
              :life-post-icons="lifePostIcons"
              :sort-options="sortOptions"
              :image-preview-url="imagePreviewUrl"
              :image-upload-pending="uploadImageMutation.isPending.value"
              :image-upload-error-message="imageUploadErrorMessage"
              :errors="saveErrors"
              @upload-image="uploadSelectedImage"
              @clear-image="clearImage"
            />
            <AdminAiDraftPanel
              task="life_post_draft"
              :title="t('ai.lifePostTitle')"
              :subtitle="t('ai.lifePostSubtitle')"
              :button-label="t('ai.generateLifePost')"
              :apply-label="t('ai.applyToBody')"
              :input="lifePostAiInput"
              :resource="lifePostAiResource"
              :can-use="authStore.can('ai:use')"
              :disabled="!form.title.trim() && !form.body.trim() && !form.meta.trim()"
              @apply="applyLifePostAiDraft"
            />
          </template>

          <LifePostPublishChecklist :ready="isPublishReady" :checks="publishReadinessChecks" />

          <LifePostNotificationPanel
            v-model:form="form"
            v-model:locale="notificationLocale"
            :post="selectedPost"
            :locale-options="notificationLocaleOptions"
            :translating-locale="translatingNotificationLocale"
            :ai-input="notificationAiInput"
            :ai-resource="lifePostAiResource"
            :can-use-ai="authStore.can('ai:use')"
            @translate="translateNotificationTarget"
            @apply-ai="applyNotificationAiDraft"
          />

          <!-- Gone with the drawer: what fails later is told in a toast. -->
          <ContentLocalizationCard
            v-if="selectedPost && drawer"
            :key="selectedPost.id"
            v-model:drafts="translationDrafts"
            class="mb-6"
            resource-type="life_post"
            :resource-id="selectedPost.id"
            :revision="selectedPost.revision"
            :fields="{ title: form.title, body: form.body, meta: form.meta, ...(form.ctaLabel ? { ctaLabel: form.ctaLabel } : {}) }"
            :can-edit="authStore.can('life_posts:update')"
            :can-use-ai="authStore.can('ai:use')"
            :source-locale="form.sourceLocale"
            @update:source-locale="form.sourceLocale = $event"
          />
          <LifePostEditorActions
            :post="selectedPost"
            :error-message="lifePostMutationErrorMessage"
            :publish-ready="isPublishReady"
            :can-update="authStore.can('life_posts:update')"
            :can-publish="authStore.can('life_posts:publish')"
            :submit-review-loading="submitReviewMutation.isPending.value"
            :return-draft-loading="returnDraftMutation.isPending.value"
            :publish-loading="publishMutation.isPending.value"
            :unpublish-loading="unpublishMutation.isPending.value"
            :archive-loading="archiveMutation.isPending.value"
            :delete-loading="deleteMutation.isPending.value"
            :save-loading="
              createMutation.isPending.value || updateMutation.isPending.value
            "
            :command-pending="lifePostCommandPending"
            @submit-review="submitCurrentLifePostReview"
            @return-draft="returnLifePostToDraft"
            @publish="publishCurrentLifePost"
            @unpublish="unpublishCurrentLifePost"
            @archive="requestArchive"
            @delete="requestDelete"
          />
        </v-form>
      </div>
    </AdminResponsiveDrawer>
    <AdminUnsavedChangesDialog :guard="editor" />

    <AdminConfirmDialog
      v-model="confirmDialog.show"
      :title="confirmDialog.title"
      :message="confirmDialog.message"
      :color="confirmDialog.color"
      :confirm-label="confirmDialog.confirmLabel"
      :cancel-label="t('common.cancel')"
      :icon="
        confirmDialog.color === 'error'
          ? 'mdi-delete-outline'
          : 'mdi-archive-outline'
      "
      @confirm="confirmPendingAction"
    />

    <v-snackbar v-model="snackbar.show" :color="snackbar.color" timeout="2500">
      {{ snackbar.message }}
    </v-snackbar>
  </div>
</template>
