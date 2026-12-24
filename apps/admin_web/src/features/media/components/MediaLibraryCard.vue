<script setup lang="ts">
import type { MediaAsset } from "@mbc/api-contracts";
import { ref } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import type { MediaLibraryFilterForm } from "../media_workspace_models";
import MediaAssetTable from "./MediaAssetTable.vue";

const filters = defineModel<MediaLibraryFilterForm>("filters", {
  required: true
});
defineProps<{
  assets: MediaAsset[];
  canManage: boolean;
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  uploading: boolean;
  uploadErrorMessage: string;
  filterState: AdminFilterBarState;
}>();
const emit = defineEmits<{
  edit: [asset: MediaAsset];
  retry: [];
  upload: [file: File];
}>();
const fileInput = ref<HTMLInputElement | null>(null);
const visibilities = ["", "public", "private"] as const;
const consentStatuses = ["", "pending", "approved", "restricted"] as const;
const { optionItems, t } = useI18n();

function selectFile() {
  fileInput.value?.click();
}

function onFileChange(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (file) emit("upload", file);
  target.value = "";
}
</script>

<template>
  <v-card variant="outlined">
    <div class="pa-5">
      <AdminPanelHeader
        :title="t('media.libraryTitle')"
        :subtitle="t('media.librarySubtitle')"
      >
        <template #actions>
          <input
            ref="fileInput"
            hidden
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            @change="onFileChange"
          />
          <v-btn
            v-if="canManage"
            color="primary"
            prepend-icon="mdi-cloud-upload-outline"
            :loading="uploading"
            @click="selectFile"
          >
            {{ t("media.upload") }}
          </v-btn>
        </template>
      </AdminPanelHeader>
      <AdminFilterBar class="mt-4" :state="filterState">
        <v-select
          v-model="filters.visibility"
          class="admin-filter-control"
          :items="optionItems(visibilities)"
          :label="t('media.visibility')"
          density="compact"
          variant="outlined"
          hide-details
        />
        <v-select
          v-model="filters.consentStatus"
          class="admin-filter-control"
          :items="optionItems(consentStatuses)"
          :label="t('media.consentStatus')"
          density="compact"
          variant="outlined"
          hide-details
        />
      </AdminFilterBar>
    </div>
    <v-divider />
    <v-alert
      v-if="uploadErrorMessage"
      type="error"
      variant="tonal"
      class="ma-4 mb-0"
    >
      {{ uploadErrorMessage }}
    </v-alert>
    <AdminRefreshAlert
      class="ma-4 mb-0"
      :message="refreshErrorMessage"
      :retry-label="t('common.refresh')"
      @retry="emit('retry')"
    />
    <AdminDataState
      :pending="pending"
      :error-message="errorMessage"
      :empty="assets.length === 0"
      :empty-title="t('media.libraryEmpty')"
      empty-icon="mdi-image-off-outline"
      :retry-label="t('common.refresh')"
      @retry="emit('retry')"
    >
      <MediaAssetTable
        :assets="assets"
        :can-manage="canManage"
        @edit="emit('edit', $event)"
      />
    </AdminDataState>
  </v-card>
</template>
