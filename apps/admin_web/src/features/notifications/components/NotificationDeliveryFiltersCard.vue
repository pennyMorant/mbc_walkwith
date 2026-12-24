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

const props = defineProps<{
  filters: NotificationDeliveryFilterForm;
  statuses: Array<NotificationDeliveryStatus | "">;
  types: Array<NotificationType | "">;
  shownCount: number;
  hasMore: boolean;
  filterState: AdminFilterBarState;
}>();

const { optionItems, t } = useI18n();
const typeItems = computed(() =>
  props.types.map((type) => ({
    title: type ? t(`notifications.type.${type}`) : t("common.all"),
    value: type
  }))
);
</script>

<template>
  <v-card>
    <AdminFilterBar class="pa-5" :state="filterState">
      <v-select
        v-model="filters.status"
        class="admin-filter-control"
        :items="optionItems(statuses)"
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
