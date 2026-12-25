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
import type { FormErrors } from "@/core/ui/use_form_check";
import ServingFeedbackAlerts from "./ServingFeedbackAlerts.vue";
import {
  formatServingDateTime,
  servingAssignmentLabel,
  servingMemberLabelById
} from "../serving_presenters";
import type { ServingCheckInForm } from "../serving_workspace_models";
import {
  servingCheckInTone,
  servingLabel,
  servingLabelItems
} from "../serving_presenters";

const form = defineModel<ServingCheckInForm>("form", { required: true });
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
  commandErrorMessage: string;
  loading: boolean;
  canManage: boolean;
  errors: FormErrors<"assignmentId" | "note">;
  needsReason: boolean;
  savePending: boolean;
}>();
const emit = defineEmits<{ save: []; retry: [] }>();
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
      <div v-if="canManage" class="serving-inline-form ma-4">
        <v-row dense>
        <v-col cols="12" md="5">
          <v-select
            v-model="form.assignmentId"
            :disabled="savePending"
            :items="assignmentItems"
            :label="t('Assignment')"
            :error-messages="errors.assignmentId"
            variant="outlined"
            hide-details="auto"
            density="compact"
          />
        </v-col>
        <v-col cols="12" md="3">
          <v-select
            v-model="form.status"
            :disabled="savePending"
            :items="servingLabelItems(t, 'checkIn', ['pending', 'checked_in', 'missed'])"
            :label="t('Arrival status')"
            variant="outlined"
            hide-details="auto"
            density="compact"
          />
        </v-col>
        <v-col cols="12" md="4">
          <v-text-field
            v-model="form.note"
            :disabled="savePending"
            :label="needsReason ? t('Correction reason') : t('Note')"
            :hint="needsReason ? t('A correction reason is required.') : ''"
            :persistent-hint="needsReason"
            :error-messages="errors.note"
            variant="outlined"
            hide-details="auto"
            density="compact"
          />
        </v-col>
        <v-col cols="12" class="d-flex justify-end">
          <v-btn
            color="primary"
            prepend-icon="mdi-account-check-outline"
            :disabled="savePending"
            :loading="savePending"
            @click="emit('save')"
          >
            {{ t("Save arrival status") }}
          </v-btn>
        </v-col>
        </v-row>
      </div>

      <v-divider v-if="canManage" />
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
                  {{ t("No arrival records match the current filters.") }}
                </td>
              </tr>
              <tr v-for="record in records" :key="record.id">
                <td class="font-weight-medium">
                  {{ assignmentById(record.assignmentId)?.title ?? record.assignmentId }}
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
              {{ t("No arrival records match the current filters.") }}
            </div>
            <AdminMobileDataRow v-for="record in records" :key="record.id">
              <span class="font-weight-medium">{{ assignmentById(record.assignmentId)?.title ?? record.assignmentId }}</span>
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

<style scoped>
/* The create form is an inset group above the list. */
.serving-inline-form {
  padding: var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}
</style>
