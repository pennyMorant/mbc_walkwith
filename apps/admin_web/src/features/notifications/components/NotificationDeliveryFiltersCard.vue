<script setup lang="ts">
import type {
  NotificationDeliveryStatus,
  NotificationType
} from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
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
  <!-- The filter bar of the deliveries list panel; the page holds the panel. -->
  <AdminFilterBar class="pa-4" :state="filterState">
    <AdminFilterSelect
      v-model="filters.status"
      :items="statusItems"
      :label="t('notifications.statusFilter')"
    />
    <AdminFilterSelect
      v-model="filters.type"
      :items="typeItems"
      :label="t('notifications.typeFilter')"
    />
    <template #meta>
      <AdminShownCount :count="shownCount" :more="hasMore" />
    </template>
  </AdminFilterBar>
</template>
