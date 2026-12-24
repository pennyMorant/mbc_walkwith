<script setup lang="ts">
import type {
  ServingAvailabilityRecord,
  ServingMemberOption
} from "@mbc/api-contracts";
import { computed } from "vue";

import type { ServingAvailabilityFilters } from "@/core/api/serving";
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import ServingFeedbackAlerts from "./ServingFeedbackAlerts.vue";
import {
  formatServingDateTime,
  servingMemberLabel,
  servingMemberLabelById
} from "../serving_presenters";
import type { ServingAvailabilityForm } from "../serving_workspace_models";
import { servingLabel, servingLabelItems } from "../serving_presenters";

const form = defineModel<ServingAvailabilityForm>("form", { required: true });
const filters = defineModel<ServingAvailabilityFilters>("filters", {
  required: true
});
const props = defineProps<{
  filterState: AdminFilterBarState;
  records: ServingAvailabilityRecord[];
  members: ServingMemberOption[];
  selectableMembers: ServingMemberOption[];
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
  loading: boolean;
  canManage: boolean;
  canCreate: boolean;
  createPending: boolean;
}>();
const emit = defineEmits<{ create: []; retry: [] }>();
const { locale, t } = useI18n();

const memberItems = computed(() =>
  props.selectableMembers.map((member) => ({
    title: servingMemberLabel(member),
    value: member.id
  }))
);
const filterMemberItems = computed(() =>
  props.members.map((member) => ({
    title: servingMemberLabel(member),
    value: member.id
  }))
);
</script>

<template>
  <div>
    <ServingFeedbackAlerts
      :refresh-error-message="refreshErrorMessage"
      :command-error-message="commandErrorMessage"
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
      <v-row v-if="canManage" dense>
      <v-col cols="12" md="4">
        <v-select
          v-model="form.userId"
          :items="memberItems"
          :label="t('Member')"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col cols="12" md="4">
        <v-text-field
          v-model="form.startsAt"
          :label="t('Starts at')"
          type="datetime-local"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col cols="12" md="4">
        <v-text-field
          v-model="form.endsAt"
          :label="t('Ends at')"
          type="datetime-local"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col cols="12" md="4">
        <v-select
          v-model="form.status"
          :items="servingLabelItems(t, 'availability', ['available', 'unavailable', 'preferred'])"
          :label="t('Status')"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col cols="12" md="6">
        <v-text-field
          v-model="form.note"
          :label="t('Note')"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col cols="12" md="2">
        <v-btn
          block
          color="primary"
          :disabled="!canCreate || createPending"
          :loading="createPending"
          @click="emit('create')"
        >
          {{ t("Save") }}
        </v-btn>
      </v-col>
      </v-row>

      <v-divider v-if="canManage" class="mb-4" />
      <AdminFilterBar class="mb-3" :state="filterState">
        <v-autocomplete
          v-model="filters.userId"
          class="admin-filter-control"
          :items="[{ title: t('common.all'), value: '' }, ...filterMemberItems]"
          :label="t('Member')"
          :no-data-text="t('filters.noMatches')"
          variant="outlined"
          density="compact"
          hide-details
        />
        <v-select
          v-model="filters.status"
          class="admin-filter-control"
          :items="servingLabelItems(t, 'availability', ['available', 'unavailable', 'preferred'], t('common.all'))"
          :label="t('Status')"
          variant="outlined"
          density="compact"
          hide-details
        />
      </AdminFilterBar>

      <AdminResponsiveTable>
        <template #desktop>
          <v-table density="compact" hover>
            <thead>
              <tr>
                <th>{{ t("Member") }}</th>
                <th>{{ t("Time") }}</th>
                <th>{{ t("Status") }}</th>
                <th>{{ t("Note") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!loading && records.length === 0">
                <td colspan="4" class="text-medium-emphasis py-6">
                  {{ t("No availability records match the current filters.") }}
                </td>
              </tr>
              <tr v-for="record in records" :key="record.id">
                <td>{{ servingMemberLabelById(members, record.userId) }}</td>
                <td>
                  {{ formatServingDateTime(record.startsAt, locale) }}
                  <div class="text-caption text-medium-emphasis">
                    {{ formatServingDateTime(record.endsAt, locale) }}
                  </div>
                </td>
                <td>{{ servingLabel(t, "availability", record.status) }}</td>
                <td>{{ record.note || t("common.notSet") }}</td>
              </tr>
            </tbody>
          </v-table>
        </template>
        <template #mobile>
          <div v-if="!loading && records.length === 0" class="text-medium-emphasis py-6">
            {{ t("No availability records match the current filters.") }}
          </div>
          <AdminMobileDataRow v-for="record in records" :key="record.id">
            <strong>{{ servingMemberLabelById(members, record.userId) }}</strong>
            <span>{{ record.note || t("common.notSet") }}</span>
            <template #trailing>
              <v-chip size="small">{{ servingLabel(t, "availability", record.status) }}</v-chip>
            </template>
            <template #meta>
              <span>{{ formatServingDateTime(record.startsAt, locale) }}</span>
              <span>{{ formatServingDateTime(record.endsAt, locale) }}</span>
            </template>
          </AdminMobileDataRow>
        </template>
      </AdminResponsiveTable>
    </AdminDataState>
  </div>
</template>
