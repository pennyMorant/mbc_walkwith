<script setup lang="ts">
import type { MediaAsset } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import { emptyListText } from "@/core/ui/empty_list_text";

import { mediaLabelItems } from "../media_presenters";
import type { MediaLibraryFilterForm } from "../media_workspace_models";
import MediaAssetTable from "./MediaAssetTable.vue";

// Upload is the page's primary action and lives in the page header.
const filters = defineModel<MediaLibraryFilterForm>("filters", {
  required: true
});
defineProps<{
  pages: ListPages;
  assets: MediaAsset[];
  canManage: boolean;
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  uploadErrorMessage: string;
  filterState: AdminFilterBarState;
}>();
const emit = defineEmits<{
  edit: [asset: MediaAsset];
  retry: [];
}>();
const visibilities = ["", "public", "private"] as const;
const consentStatuses = ["", "pending", "approved", "restricted"] as const;
const { t } = useI18n();
</script>

<template>
  <AdminSection :title="t('media.libraryTitle')" :description="t('media.librarySubtitle')">
    <v-card>
      <AdminFilterBar class="pa-4" :state="filterState">
        <AdminFilterSelect
          v-model="filters.visibility"
          :items="mediaLabelItems(t, 'visibility', visibilities)"
          :label="t('media.visibility')"
        />
        <AdminFilterSelect
          v-model="filters.consentStatus"
          :items="mediaLabelItems(t, 'consentStatus', consentStatuses)"
          :label="t('media.consentStatus')"
        />
        <template #meta>
          <AdminShownCount :count="assets.length" :more="pages.more" />
        </template>
      </AdminFilterBar>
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
        :empty-title="emptyListText(t, filterState, 'media.libraryEmpty', 'empty.media')"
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
      <AdminLoadMore :pages="pages" />
    </v-card>
  </AdminSection>
</template>
