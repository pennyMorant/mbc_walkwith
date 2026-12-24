<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import type { AuditLogFilterForm } from "../audit_log_workspace_models";

defineProps<{
  filters: AuditLogFilterForm;
  shownCount: number;
  hasMore: boolean;
  filterState: AdminFilterBarState;
}>();

const { t } = useI18n();
</script>

<template>
  <v-card>
    <AdminFilterBar class="pa-5" :state="filterState">
      <v-text-field
        v-model="filters.action"
        class="admin-filter-control"
        :label="t('audit.actionFilter')"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-text-field
        v-model="filters.resourceType"
        class="admin-filter-control"
        :label="t('audit.resourceTypeFilter')"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-text-field
        v-model="filters.resourceId"
        class="admin-filter-control"
        :label="t('audit.resourceIdFilter')"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-text-field
        v-model="filters.actorUserId"
        class="admin-filter-control"
        :label="t('audit.actorFilter')"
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
