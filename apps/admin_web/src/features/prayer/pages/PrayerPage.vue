<script setup lang="ts">
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";

import PrayerModerationDrawer from "../components/PrayerModerationDrawer.vue";
import PrayerRequestsTable from "../components/PrayerRequestsTable.vue";
import PrayerSummaryCards from "../components/PrayerSummaryCards.vue";
import { usePrayerPage } from "../composables/use_prayer_page";

const {
  approve,
  approveMutation,
  archive,
  archiveMutation,
  canModerate,
  canReadGroups,
  canUpdate,
  commandPending,
  deleteMutation,
  deleteSelected,
  drawer,
  filterState,
  filters,
  form,
  groupOptions,
  hide,
  hideMutation,
  listErrorMessage,
  listRefreshErrorMessage,
  mutationErrorMessage,
  openRequest,
  pendingCount,
  privateCount,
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

    <PrayerSummaryCards
      :loaded="requests.length"
      :pending="pendingCount"
      :private-count="privateCount"
    />
    <PrayerRequestsTable
      v-model:filters="filters"
      :requests="requests"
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
      :can-update="canUpdate"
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

    <v-snackbar v-model="successVisible" color="success" timeout="2600">
      {{ successMessage }}
    </v-snackbar>
  </div>
</template>
