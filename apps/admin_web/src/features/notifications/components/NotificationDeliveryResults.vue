<script setup lang="ts">
import type { NotificationDeliveryTask } from "@mbc/api-contracts";

import { formatAdminDateTime, formatAdminShortDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import { emptyListText } from "@/core/ui/empty_list_text";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import {
  notificationAudienceLabel,
  notificationStatusLabel,
  notificationStatusTone,
  notificationTypeLabel
} from "../notification_presenters";

defineProps<{
  filterState: AdminFilterBarState;
  deliveries: NotificationDeliveryTask[];
  pending: boolean;
  errorMessage: string;
}>();
defineEmits<{ open: [delivery: NotificationDeliveryTask]; retry: [] }>();

const { locale, t } = useI18n();
</script>

<template>
  <AdminDataState
    :pending="pending"
    :error-message="errorMessage"
    :empty="deliveries.length === 0"
    :empty-title="emptyListText(t, filterState, 'notifications.empty', 'empty.notifications')"
    empty-icon="mdi-bell-off-outline"
    :retry-label="t('Retry')"
    @retry="$emit('retry')"
  >
    <AdminResponsiveTable>
      <template #desktop>
        <v-table hover>
          <thead>
            <tr>
              <th>{{ t("notifications.column.notification") }}</th>
              <th>{{ t("Status") }}</th>
              <th>{{ t("Audience") }}</th>
              <th class="text-right">{{ t("Attempts") }}</th>
              <th>{{ t("Updated") }}</th>
            </tr>
          </thead>
          <tbody>
            <AdminTableActionRow
              v-for="delivery in deliveries"
              :key="delivery.id"
              @activate="$emit('open', delivery)"
            >
              <td>
                <div class="font-weight-medium">{{ delivery.payload.title }}</div>
                <div class="text-caption text-medium-emphasis">
                  {{ notificationTypeLabel(t, delivery.type) }}
                </div>
              </td>
              <td>
                <AdminStatusBadge
                  :label="notificationStatusLabel(t, delivery.status)"
                  :tone="notificationStatusTone(delivery.status)"
                />
              </td>
              <td>{{ notificationAudienceLabel(t, delivery.audience) }}</td>
              <td class="admin-num">{{ delivery.attempts }}</td>
              <td class="text-no-wrap" :title="formatAdminDateTime(delivery.updatedAt, locale)">
                {{ formatAdminShortDateTime(delivery.updatedAt, locale) }}
              </td>
            </AdminTableActionRow>
          </tbody>
        </v-table>
      </template>
      <template #mobile>
        <AdminMobileRecord
          v-for="delivery in deliveries"
          :key="delivery.id"
          @activate="$emit('open', delivery)"
        >
          <strong>{{ delivery.payload.title }}</strong>
          <span>
            {{ notificationTypeLabel(t, delivery.type) }} ·
            {{ notificationAudienceLabel(t, delivery.audience) }}
          </span>
          <span>{{ formatAdminShortDateTime(delivery.updatedAt, locale) }}</span>
          <template #trailing>
            <AdminStatusBadge
              :label="notificationStatusLabel(t, delivery.status)"
              :tone="notificationStatusTone(delivery.status)"
            />
            <span>{{ t("Attempts") }}: {{ delivery.attempts }}</span>
          </template>
        </AdminMobileRecord>
      </template>
    </AdminResponsiveTable>
  </AdminDataState>
</template>
