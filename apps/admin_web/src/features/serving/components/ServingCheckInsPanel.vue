<script setup lang="ts">
import type {
  ServingAssignment,
  ServingCheckInRecord,
  ServingMemberOption
} from "@mbc/api-contracts";
import { computed } from "vue";

import type { ServingCheckInFilters } from "@/core/api/serving";
import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import { emptyListText } from "@/core/ui/empty_list_text";
import ServingFeedbackAlerts from "./ServingFeedbackAlerts.vue";
import {
  formatServingDateTime,
  servingAssignmentLabel,
  servingMemberLabelById
} from "../serving_presenters";
import {
  servingCheckInTone,
  servingLabel,
  servingLabelItems
} from "../serving_presenters";

const filters = defineModel<ServingCheckInFilters>("filters", {
  required: true
});
const props = defineProps<{
  filterState: AdminFilterBarState;
  records: ServingCheckInRecord[];
  pages: ListPages;
  assignments: ServingAssignment[];
  members: ServingMemberOption[];
  errorMessage: string;
  refreshErrorMessage: string;
  loading: boolean;
  canManage: boolean;
}>();
const emit = defineEmits<{ create: []; retry: [] }>();
const { locale, t } = useI18n();

const assignmentItems = computed(() =>
  props.assignments.map((assignment) => ({
    title: servingAssignmentLabel(assignment),
    value: assignment.id
  }))
);
const memberItems = computed(() =>
  props.members.map((member) => ({
    title: member.displayName || member.email,
    value: member.id
  }))
);
function assignmentById(assignmentId: string) {
  return props.assignments.find((item) => item.id === assignmentId);
}
</script>

<template>
  <div>
    <ServingFeedbackAlerts
      :refresh-error-message="refreshErrorMessage"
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
        <AdminFilterSelect
          v-model="filters.assignmentId"
          picker
          :items="[{ title: t('common.all'), value: '' }, ...assignmentItems]"
          :label="t('Assignment')"
          :no-data-text="t('filters.noMatches')"
        />
        <AdminFilterSelect
          v-model="filters.userId"
          picker
          :items="[{ title: t('common.all'), value: '' }, ...memberItems]"
          :label="t('Member')"
          :no-data-text="t('filters.noMatches')"
        />
        <AdminFilterSelect
          v-model="filters.status"
          :items="servingLabelItems(t, 'checkIn', ['pending', 'checked_in', 'missed'], t('common.all'))"
          :label="t('Status')"
        />
        <template v-if="canManage" #meta>
          <v-btn variant="outlined" prepend-icon="mdi-plus" @click="emit('create')">
            {{ t("serving.recordArrival") }}
          </v-btn>
        </template>
      </AdminFilterBar>
      <v-divider />

      <AdminResponsiveTable>
        <template #desktop>
          <v-table density="comfortable">
            <thead>
              <tr>
                <th>{{ t("Assignment") }}</th>
                <th>{{ t("Member") }}</th>
                <th>{{ t("Status") }}</th>
                <th>{{ t("Arrival time") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!loading && records.length === 0">
                <td colspan="4" class="text-medium-emphasis py-6">
                  {{ emptyListText(t, filterState, "No arrival records match the current filters.", "empty.checkIns") }}
                </td>
              </tr>
              <tr v-for="record in records" :key="record.id">
                <td class="font-weight-medium">
                  {{ assignmentById(record.assignmentId)?.title ?? t("serving.assignmentNotListed") }}
                </td>
                <td>{{ servingMemberLabelById(members, record.userId) }}</td>
                <td>
                  <AdminStatusBadge
                    :label="servingLabel(t, 'checkIn', record.status)"
                    :tone="servingCheckInTone(record.status)"
                  />
                </td>
                <td class="text-no-wrap">
                  <template v-if="record.checkedInAt">
                    {{ formatServingDateTime(record.checkedInAt, locale) }}
                  </template>
                  <span v-else class="text-disabled" :title="t('common.notSet')">—</span>
                </td>
              </tr>
            </tbody>
          </v-table>
        </template>
        <template #mobile>
          <div class="px-4">
            <div v-if="!loading && records.length === 0" class="text-medium-emphasis py-6">
              {{ emptyListText(t, filterState, "No arrival records match the current filters.", "empty.checkIns") }}
            </div>
            <AdminMobileDataRow v-for="record in records" :key="record.id">
              <span class="font-weight-medium">{{ assignmentById(record.assignmentId)?.title ?? t("serving.assignmentNotListed") }}</span>
              <span class="text-caption text-medium-emphasis">{{ servingMemberLabelById(members, record.userId) }}</span>
              <template #trailing>
                <AdminStatusBadge
                  :label="servingLabel(t, 'checkIn', record.status)"
                  :tone="servingCheckInTone(record.status)"
                />
              </template>
              <template #meta>
                <span>{{ formatServingDateTime(record.checkedInAt, locale) }}</span>
                <span v-if="record.note">{{ record.note }}</span>
              </template>
            </AdminMobileDataRow>
          </div>
        </template>
      </AdminResponsiveTable>
      <AdminLoadMore :pages="pages" />
    </AdminDataState>
  </div>
</template>
