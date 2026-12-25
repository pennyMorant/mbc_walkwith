<script setup lang="ts">
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";

import MediaAssetEditDialog from "../components/MediaAssetEditDialog.vue";
import MediaCleanupCard from "../components/MediaCleanupCard.vue";
import MediaLibraryCard from "../components/MediaLibraryCard.vue";
import MediaUploadButton from "../components/MediaUploadButton.vue";
import { useMediaPageController } from "../composables/use_media_page_controller";

const {
  assetPages,
  assets,
  assetsQuery,
  canManage,
  canRead,
  cleanupErrorMessage,
  cleanupQuery,
  cleanupRefreshErrorMessage,
  cleanupRetryErrorMessage,
  cleanupStatus,
  cleanupPages,
  cleanupTasks,
  libraryFilterState,
  edit,
  editDialog,
  libraryErrorMessage,
  libraryFilters,
  libraryRefreshErrorMessage,
  refreshCleanup,
  refreshLibrary,
  retryCleanup,
  retryingTaskId,
  save,
  selectedAsset,
  t,
  updateErrorMessage,
  updateMutation,
  upload,
  uploadErrorMessage,
  uploadMutation,
  usageQuery,
  usages,
  usagesErrorMessage,
  usagesRefreshErrorMessage
} = useMediaPageController();
</script>

<template>
  <div>
    <AdminPageHeader :title="t('media.title')" :subtitle="t('media.subtitle')">
      <template v-if="canManage" #actions>
        <MediaUploadButton :loading="uploadMutation.isPending.value" @upload="upload" />
      </template>
    </AdminPageHeader>
    <MediaLibraryCard
      v-model:filters="libraryFilters"
      class="mt-6"
      :assets="assets"
      :can-manage="canManage"
      :pending="assetsQuery.isPending.value"
      :error-message="libraryErrorMessage"
      :refresh-error-message="libraryRefreshErrorMessage"
      :upload-error-message="uploadErrorMessage"
      :filter-state="libraryFilterState"
      :has-more="assetPages.hasMore.value"
      :loading-more="assetPages.loadingMore.value"
      @load-more="assetPages.loadMore"
      @edit="edit"
      @retry="refreshLibrary"
    />
    <MediaCleanupCard
      v-model:status="cleanupStatus"
      :tasks="cleanupTasks"
      :can-read="canRead"
      :can-retry="canManage"
      :pending="cleanupQuery.isPending.value"
      :fetching="cleanupQuery.isFetching.value"
      :error-message="cleanupErrorMessage"
      :refresh-error-message="cleanupRefreshErrorMessage"
      :retry-error-message="cleanupRetryErrorMessage"
      :retrying-task-id="retryingTaskId"
      :has-more="cleanupPages.hasMore.value"
      :loading-more="cleanupPages.loadingMore.value"
      @load-more="cleanupPages.loadMore"
      @retry-query="refreshCleanup"
      @retry-task="retryCleanup"
    />
    <MediaAssetEditDialog
      v-model="editDialog"
      :asset="selectedAsset"
      :saving="updateMutation.isPending.value"
      :error="updateErrorMessage"
      :usages="usages"
      :usages-loading="usageQuery.isPending.value"
      :usages-error="usagesErrorMessage"
      :usages-refresh-error="usagesRefreshErrorMessage"
      @retry-usages="usageQuery.refetch()"
      @save="save"
    />
  </div>
</template>
