<script setup lang="ts">
import type { NewcomerProfile } from "@mbc/api-contracts";

import AdminNextContact from "@/core/contact/AdminNextContact.vue";
import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import { emptyListText } from "@/core/ui/empty_list_text";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import {
  newcomerContactLine,
  newcomerIsOpen,
  newcomerSourceLabel,
  newcomerStatusLabel,
  newcomerStatusTone
} from "../newcomer_presenters";

defineProps<{
  filterState: AdminFilterBarState;
  newcomers: NewcomerProfile[];
  pages: ListPages;
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
}>();
defineEmits<{ open: [newcomer: NewcomerProfile]; retry: [] }>();

const { t } = useI18n();
</script>

<template>
  <AdminRefreshAlert
    class="ma-4 mb-0"
    :message="refreshErrorMessage"
    :retry-label="t('common.refresh')"
    @retry="$emit('retry')"
  />
  <AdminDataState
    :pending="pending"
    :error-message="errorMessage"
    :empty="newcomers.length === 0"
    :empty-title="emptyListText(t, filterState, 'No newcomers match the current filters.', 'empty.newcomers')"
    empty-icon="mdi-account-search-outline"
    :retry-label="t('common.refresh')"
    @retry="$emit('retry')"
  >
    <AdminResponsiveTable>
      <template #desktop>
    <v-table density="comfortable" hover>
      <thead>
        <tr>
          <th>{{ t("Display name") }}</th>
          <th>{{ t("Status") }}</th>
          <th>{{ t("Assignee") }}</th>
          <th>{{ t("Source") }}</th>
          <th>{{ t("Next follow-up") }}</th>
        </tr>
      </thead>
      <tbody>
        <AdminTableActionRow
          v-for="newcomer in newcomers"
          :key="newcomer.id"
          @activate="$emit('open', newcomer)"
        >
          <td>
            <div class="font-weight-medium">{{ newcomer.displayName }}</div>
            <div class="text-caption text-medium-emphasis">
              {{ newcomerContactLine(newcomer) || t("common.notSet") }}
            </div>
          </td>
          <td>
            <AdminStatusBadge
              :label="newcomerStatusLabel(t, newcomer.status)"
              :tone="newcomerStatusTone(newcomer.status)"
            />
          </td>
          <td>
            <template v-if="newcomer.assigneeName">{{ newcomer.assigneeName }}</template>
            <span v-else class="text-disabled" :title="t('common.notSet')">—</span>
          </td>
          <td>{{ newcomerSourceLabel(t, newcomer.source) }}</td>
          <td class="text-no-wrap">
            <AdminNextContact :value="newcomer.nextFollowUpAt" :open="newcomerIsOpen(newcomer.status)" />
          </td>
        </AdminTableActionRow>
      </tbody>
    </v-table>

      </template>
      <template #mobile>
    <div>
      <AdminMobileRecord
        v-for="newcomer in newcomers"
        :key="newcomer.id"
        @activate="$emit('open', newcomer)"
      >
        <strong class="font-weight-medium">{{ newcomer.displayName }}</strong>
        <span>{{ newcomerContactLine(newcomer) || t("common.notSet") }}</span>
        <span v-if="newcomer.assigneeName">{{ newcomer.assigneeName }}</span>
        <span>{{ newcomerSourceLabel(t, newcomer.source) }}</span>
        <span v-if="newcomer.nextFollowUpAt">
          <AdminNextContact :value="newcomer.nextFollowUpAt" :open="newcomerIsOpen(newcomer.status)" />
        </span>
        <template #trailing>
          <AdminStatusBadge
            :label="newcomerStatusLabel(t, newcomer.status)"
            :tone="newcomerStatusTone(newcomer.status)"
          />
        </template>
      </AdminMobileRecord>
    </div>
      </template>
    </AdminResponsiveTable>
    <AdminLoadMore :pages="pages" />
  </AdminDataState>
</template>
