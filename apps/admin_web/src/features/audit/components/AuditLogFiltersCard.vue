<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import type { AdminNameOption } from "@/core/query/use_admin_name_options";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminMemberPicker from "@/core/ui/AdminMemberPicker.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import { auditActionItems, auditRecordTypeItems } from "../audit_presenters";
import type { AuditLogFilterForm } from "../audit_log_workspace_models";

defineProps<{
  filters: AuditLogFilterForm;
  shownCount: number;
  hasMore: boolean;
  filterState: AdminFilterBarState;
  /** `users:read`: who did it is picked by name; otherwise not offered. */
  canPickActor: boolean;
  /** Admin accounts, offered before the members found. */
  actorAccounts: AdminNameOption[];
}>();

const { t } = useI18n();
const actionItems = computed(() => auditActionItems(t));
const recordTypeItems = computed(() => auditRecordTypeItems(t));
</script>

<template>
  <v-card>
    <AdminFilterBar class="pa-5" :state="filterState">
      <v-autocomplete
        v-model="filters.action"
        class="admin-filter-control"
        :items="actionItems"
        :label="t('audit.filter.action')"
        :no-data-text="t('filters.noMatches')"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-autocomplete
        v-model="filters.resourceType"
        class="admin-filter-control"
        :items="recordTypeItems"
        :label="t('audit.filter.recordType')"
        :no-data-text="t('filters.noMatches')"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-text-field
        v-model="filters.resourceId"
        class="admin-filter-control"
        :label="t('audit.filter.recordId')"
        density="compact"
        variant="outlined"
        hide-details
      />
      <AdminMemberPicker
        v-model="filters.actorUserId"
        class="admin-filter-control"
        :enabled="canPickActor"
        :label="t('audit.filter.actor')"
        :all-title="t('audit.filter.everyone')"
        :extra-items="actorAccounts"
        hide-details
      />
      <template #meta>
        <AdminShownCount :count="shownCount" :more="hasMore" />
      </template>
    </AdminFilterBar>
  </v-card>
</template>
