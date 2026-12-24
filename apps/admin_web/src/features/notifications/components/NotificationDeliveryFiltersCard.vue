<script setup lang="ts">
import type {
  NotificationDeliveryStatus,
  NotificationType
} from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import type { NotificationDeliveryFilterForm } from "../notification_delivery_workspace_models";
import {
  notificationStatusItems,
  notificationTypeItems
} from "../notification_presenters";

const props = defineProps<{
  filters: NotificationDeliveryFilterForm;
  statuses: Array<NotificationDeliveryStatus | "">;
  types: Array<NotificationType | "">;
  shownCount: number;
  hasMore: boolean;
  filterState: AdminFilterBarState;
}>();

const { t } = useI18n();
const typeItems = computed(() => notificationTypeItems(t, props.types));
const statusItems = computed(() => notificationStatusItems(t, props.statuses));
</script>

<template>
  <v-card>
    <AdminFilterBar class="pa-5" :state="filterState">
      <v-select
        v-model="filters.status"
        class="admin-filter-control"
        :items="statusItems"
        :label="t('notifications.statusFilter')"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-select
        v-model="filters.type"
        class="admin-filter-control"
        :items="typeItems"
        :label="t('notifications.typeFilter')"
        density="compact"
        variant="outlined"
        hide-details
      />
      <template #meta>
        <AdminShownCount :count="shownCount" :more="hasMore" />
      </template>
    </AdminFilterBar>
  </v-card>
</template>
