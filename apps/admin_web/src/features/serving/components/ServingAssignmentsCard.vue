<script setup lang="ts">
import type {
  ServingAssignment,
  ServingAssignmentStatus
} from "@mbc/api-contracts";

import type { ServingAssignmentFilters } from "@/core/api/serving";
import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import ServingAssignmentResults from "./ServingAssignmentResults.vue";
import ServingFeedbackAlerts from "./ServingFeedbackAlerts.vue";
import { servingLabelItems } from "../serving_presenters";

const filters = defineModel<ServingAssignmentFilters>("filters", {
  required: true
});
defineProps<{
  filterState: AdminFilterBarState;
  assignments: ServingAssignment[];
  pages: ListPages;
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
  loading: boolean;
  canManage: boolean;
  updatePending: boolean;
}>();
const emit = defineEmits<{
  retry: [];
  updateStatus: [
    assignment: ServingAssignment,
    status: ServingAssignmentStatus
  ];
}>();
const { t } = useI18n();
</script>

<template>
  <v-card>
    <div class="px-4 pt-5 pb-3">
      <AdminPanelHeader :title="t('Assignments')" />
    </div>
    <ServingFeedbackAlerts
      :refresh-error-message="refreshErrorMessage"
      :command-error-message="commandErrorMessage"
      inset
      @retry="emit('retry')"
    />
    <AdminDataState
      :pending="loading"
      :error-message="errorMessage"
      :empty="false"
      empty-title=""
      :retry-label="t('common.refresh')"
      @retry="emit('retry')"
    >
      <AdminFilterBar class="pa-4" :state="filterState">
        <template #search>
          <v-text-field
            v-model="filters.query"
            :placeholder="t('Search')"
            :aria-label="t('Search')"
            prepend-inner-icon="mdi-magnify"
            density="compact"
            variant="outlined"
            hide-details
          />
        </template>
        <AdminFilterSelect
          v-model="filters.status"
          :items="
            servingLabelItems(
              t,
              'assignmentStatus',
              ['scheduled', 'confirmed', 'declined', 'swap_requested', 'covered', 'cancelled'],
              t('common.all')
            )
          "
          :label="t('Status')"
        />
      </AdminFilterBar>
      <v-divider />
      <ServingAssignmentResults
        :filter-state="filterState"
        :assignments="assignments"
        :loading="loading"
        :can-manage="canManage"
        :update-pending="updatePending"
        @update-status="(assignment, status) => emit('updateStatus', assignment, status)"
      />
      <AdminLoadMore :pages="pages" />
    </AdminDataState>
  </v-card>
</template>
