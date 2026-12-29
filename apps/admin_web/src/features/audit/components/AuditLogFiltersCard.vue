<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import type { AdminNameOption } from "@/core/query/use_admin_name_options";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterText from "@/core/ui/AdminFilterText.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminMemberPicker from "@/core/ui/AdminMemberPicker.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import { auditActionItems, auditRecordTypeItems } from "../audit_presenters";
import {
  auditChangesFilter,
  type AuditLogFilterForm
} from "../audit_log_workspace_models";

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
  <!-- The filter bar of the audit list panel; the page holds the panel. -->
  <AdminFilterBar class="pa-4" :state="filterState">
    <AdminFilterSelect
      v-model="filters.action"
      picker
      :set="filters.action !== auditChangesFilter"
      :items="actionItems"
      :label="t('audit.filter.action')"
      :no-data-text="t('filters.noMatches')"
    />
    <AdminFilterSelect
      v-model="filters.resourceType"
      picker
      :items="recordTypeItems"
      :label="t('audit.filter.recordType')"
      :no-data-text="t('filters.noMatches')"
    />
    <AdminFilterText
      v-model="filters.resourceId"
      :label="t('audit.filter.recordId')"
    />
    <AdminMemberPicker
      v-model="filters.actorUserId"
      filter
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
</template>
