<script setup lang="ts">
import type { CareRequestAdmin } from "@mbc/api-contracts";

import AdminNextContact from "@/core/contact/AdminNextContact.vue";
import { formatAdminDateTime } from "@/core/i18n/date_time";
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
  carePrivacyLabel,
  carePrivacyTone,
  careStatusLabel,
  careStatusTone
} from "../care_presenters";

defineProps<{
  filterState: AdminFilterBarState;
  requests: CareRequestAdmin[];
  pages: ListPages;
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
}>();
defineEmits<{ open: [request: CareRequestAdmin]; retry: [] }>();

const { locale, t } = useI18n();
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
    :empty="requests.length === 0"
    :empty-title="emptyListText(t, filterState, 'care.empty', 'empty.care')"
    empty-icon="mdi-hand-heart-outline"
    :retry-label="t('common.refresh')"
    @retry="$emit('retry')"
  >
    <AdminResponsiveTable>
      <template #desktop>
    <v-table density="comfortable" hover>
      <thead>
        <tr>
          <th>{{ t("Member") }}</th>
          <th>{{ t("Status") }}</th>
          <th>{{ t("Privacy") }}</th>
          <th>{{ t("Assignee") }}</th>
          <th>{{ t("Next follow-up") }}</th>
          <th>{{ t("Updated") }}</th>
        </tr>
      </thead>
      <tbody>
        <AdminTableActionRow
          v-for="request in requests"
          :key="request.id"
          @activate="$emit('open', request)"
        >
          <td>
            <div class="font-weight-medium">{{ request.title }}</div>
            <div class="text-caption text-medium-emphasis">
              {{ request.memberDisplayName }} · {{ request.memberEmail }}
            </div>
          </td>
          <td>
            <AdminStatusBadge
              :label="careStatusLabel(t, request.status)"
              :tone="careStatusTone(request.status)"
            />
          </td>
          <td>
            <AdminStatusBadge
              :label="carePrivacyLabel(t, request.privacyLevel)"
              :tone="carePrivacyTone(request.privacyLevel)"
            />
          </td>
          <td>
            <template v-if="request.assigneeName">{{ request.assigneeName }}</template>
            <span v-else class="text-disabled" :title="t('common.notSet')">—</span>
          </td>
          <td class="text-no-wrap">
            <AdminNextContact :value="request.nextFollowUpAt" :open="request.status !== 'resolved'" />
          </td>
          <td class="text-no-wrap">{{ formatAdminDateTime(request.updatedAt, locale) }}</td>
        </AdminTableActionRow>
      </tbody>
    </v-table>

      </template>
      <template #mobile>
    <div>
      <AdminMobileRecord
        v-for="request in requests"
        :key="request.id"
        @activate="$emit('open', request)"
      >
        <strong class="font-weight-medium">{{ request.title }}</strong>
        <span>{{ request.memberDisplayName }} · {{ request.memberEmail }}</span>
        <span v-if="request.assigneeName">{{ request.assigneeName }}</span>
        <span v-if="request.nextFollowUpAt">
          <AdminNextContact :value="request.nextFollowUpAt" :open="request.status !== 'resolved'" />
        </span>
        <span>{{ formatAdminDateTime(request.updatedAt, locale) }}</span>
        <template #trailing>
          <div class="d-flex flex-wrap ga-1">
            <AdminStatusBadge
              :label="careStatusLabel(t, request.status)"
              :tone="careStatusTone(request.status)"
            />
            <AdminStatusBadge
              :label="carePrivacyLabel(t, request.privacyLevel)"
              :tone="carePrivacyTone(request.privacyLevel)"
            />
          </div>
        </template>
      </AdminMobileRecord>
    </div>
      </template>
    </AdminResponsiveTable>
    <AdminLoadMore :pages="pages" />
  </AdminDataState>
</template>
