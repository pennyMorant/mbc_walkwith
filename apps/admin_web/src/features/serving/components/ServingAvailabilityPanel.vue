<script setup lang="ts">
import type {
  ServingAvailabilityRecord,
  ServingMemberOption
} from "@mbc/api-contracts";
import { computed } from "vue";

import type { ServingAvailabilityFilters } from "@/core/api/serving";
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
  servingMemberLabel,
  servingMemberLabelById
} from "../serving_presenters";
import {
  servingAvailabilityTone,
  servingLabel,
  servingLabelItems
} from "../serving_presenters";

const filters = defineModel<ServingAvailabilityFilters>("filters", {
  required: true
});
const props = defineProps<{
  filterState: AdminFilterBarState;
  records: ServingAvailabilityRecord[];
  pages: ListPages;
  members: ServingMemberOption[];
  errorMessage: string;
  refreshErrorMessage: string;
  loading: boolean;
  canManage: boolean;
}>();
const emit = defineEmits<{ create: []; retry: [] }>();
const { locale, t } = useI18n();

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
          v-model="filters.userId"
          picker
          :items="[{ title: t('common.all'), value: '' }, ...filterMemberItems]"
          :label="t('Member')"
          :no-data-text="t('filters.noMatches')"
        />
        <AdminFilterSelect
          v-model="filters.status"
          :items="servingLabelItems(t, 'availability', ['available', 'unavailable', 'preferred'], t('common.all'))"
          :label="t('Status')"
        />
        <template v-if="canManage" #meta>
          <v-btn variant="outlined" prepend-icon="mdi-plus" @click="emit('create')">
            {{ t("serving.addAvailability") }}
          </v-btn>
        </template>
      </AdminFilterBar>
      <v-divider />

      <AdminResponsiveTable>
        <template #desktop>
          <v-table density="comfortable">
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
                  {{ emptyListText(t, filterState, "No availability records match the current filters.", "empty.availability") }}
                </td>
              </tr>
              <tr v-for="record in records" :key="record.id">
                <td class="font-weight-medium">{{ servingMemberLabelById(members, record.userId) }}</td>
                <td class="text-no-wrap">
                  {{ formatServingDateTime(record.startsAt, locale) }}
                  <div class="text-caption text-medium-emphasis">
                    {{ formatServingDateTime(record.endsAt, locale) }}
                  </div>
                </td>
                <td>
                  <AdminStatusBadge
                    :label="servingLabel(t, 'availability', record.status)"
                    :tone="servingAvailabilityTone(record.status)"
                  />
                </td>
                <td>
                  <template v-if="record.note">{{ record.note }}</template>
                  <span v-else class="text-disabled" :title="t('common.notSet')">—</span>
                </td>
              </tr>
            </tbody>
          </v-table>
        </template>
        <template #mobile>
          <div class="px-4">
            <div v-if="!loading && records.length === 0" class="text-medium-emphasis py-6">
              {{ emptyListText(t, filterState, "No availability records match the current filters.", "empty.availability") }}
            </div>
            <AdminMobileDataRow v-for="record in records" :key="record.id">
              <span class="font-weight-medium">{{ servingMemberLabelById(members, record.userId) }}</span>
              <span v-if="record.note" class="text-caption text-medium-emphasis">{{ record.note }}</span>
              <template #trailing>
                <AdminStatusBadge
                  :label="servingLabel(t, 'availability', record.status)"
                  :tone="servingAvailabilityTone(record.status)"
                />
              </template>
              <template #meta>
                <span>{{ formatServingDateTime(record.startsAt, locale) }}</span>
                <span>{{ formatServingDateTime(record.endsAt, locale) }}</span>
              </template>
            </AdminMobileDataRow>
          </div>
        </template>
      </AdminResponsiveTable>
      <AdminLoadMore :pages="pages" />
    </AdminDataState>
  </div>
</template>
