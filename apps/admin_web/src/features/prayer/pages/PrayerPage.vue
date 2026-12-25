<script setup lang="ts">
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";

import PrayerModerationDrawer from "../components/PrayerModerationDrawer.vue";
import PrayerRequestsTable from "../components/PrayerRequestsTable.vue";
import { usePrayerPage } from "../composables/use_prayer_page";

const {
  approve,
  approveMutation,
  archive,
  archiveMutation,
  canModerate,
  canReadGroups,
  commandPending,
  deleteMutation,
  deleteSelected,
  drawer,
  editor,
  filterState,
  filters,
  form,
  groupOptions,
  hide,
  hideMutation,
  listErrorMessage,
  listRefreshErrorMessage,
  moderationErrors,
  mutationErrorMessage,
  openRequest,
  pages,
  requests,
  requestsQuery,
  refreshList,
  save,
  selectedRequest,
  successMessage,
  successVisible,
  t,
  updateMutation
} = usePrayerPage();
</script>

<template>
  <div>
    <AdminPageHeader :title="t('nav.prayer')" :subtitle="t('prayer.pageSubtitle')">
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="requestsQuery.isFetching.value"
          @refresh="refreshList"
        />
      </template>
    </AdminPageHeader>

    <PrayerRequestsTable
      v-model:filters="filters"
      :requests="requests"
      :pages="pages"
      :pending="requestsQuery.isPending.value"
      :error-message="listErrorMessage"
      :refresh-error-message="listRefreshErrorMessage"
      :filter-state="filterState"
      :group-options="groupOptions"
      :can-pick-group="canReadGroups"
      @open="openRequest"
      @retry="refreshList"
    />
    <PrayerModerationDrawer
      v-model="drawer"
      v-model:form="form"
      :request="selectedRequest"
      :can-moderate="canModerate"
      :errors="moderationErrors"
      :command-pending="commandPending"
      :error-message="mutationErrorMessage"
      :save-pending="updateMutation.isPending.value"
      :approve-pending="approveMutation.isPending.value"
      :hide-pending="hideMutation.isPending.value"
      :archive-pending="archiveMutation.isPending.value"
      :delete-pending="deleteMutation.isPending.value"
      :group-options="groupOptions"
      :can-pick-group="canReadGroups"
      @save="save"
      @approve="approve"
      @hide="hide"
      @archive="archive"
      @delete="deleteSelected"
    />
    <AdminUnsavedChangesDialog :guard="editor" />

    <v-snackbar v-model="successVisible" color="success" timeout="2600">
      {{ successMessage }}
    </v-snackbar>
  </div>
</template>
