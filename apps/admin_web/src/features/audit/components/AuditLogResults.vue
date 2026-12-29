<script setup lang="ts">
import type { AuditLog } from "@mbc/api-contracts";

import { formatAdminDateTime, formatAdminShortDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import { emptyListText } from "@/core/ui/empty_list_text";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import {
  auditActionLabel,
  auditActorLabel,
  auditRecordTypeLabel
} from "../audit_presenters";

defineProps<{
  filterState: AdminFilterBarState;
  logs: AuditLog[];
  pending: boolean;
  errorMessage: string;
  /** Names of the accounts the viewer can read, by id. */
  actorNames: ReadonlyMap<string, string>;
}>();
defineEmits<{ open: [log: AuditLog]; retry: [] }>();

const { locale, t } = useI18n();
</script>

<template>
  <AdminDataState
    :pending="pending"
    :error-message="errorMessage"
    :empty="logs.length === 0"
    :empty-title="emptyListText(t, filterState, 'audit.empty', 'empty.audit')"
    empty-icon="mdi-file-document-remove-outline"
    :retry-label="t('Retry')"
    @retry="$emit('retry')"
  >
    <AdminResponsiveTable>
      <template #desktop>
        <v-table hover>
          <thead>
            <tr>
              <th>{{ t("audit.column.action") }}</th>
              <th>{{ t("audit.column.record") }}</th>
              <th>{{ t("audit.column.actor") }}</th>
              <th>{{ t("audit.column.time") }}</th>
            </tr>
          </thead>
          <tbody>
            <AdminTableActionRow
              v-for="log in logs"
              :key="log.id"
              @activate="$emit('open', log)"
            >
              <td class="font-weight-medium">{{ auditActionLabel(t, log.action) }}</td>
              <td>{{ auditRecordTypeLabel(t, log.resourceType) }}</td>
              <td>{{ auditActorLabel(t, log, actorNames) }}</td>
              <td class="text-no-wrap" :title="formatAdminDateTime(log.createdAt, locale)">
                {{ formatAdminShortDateTime(log.createdAt, locale) }}
              </td>
            </AdminTableActionRow>
          </tbody>
        </v-table>
      </template>
      <template #mobile>
        <AdminMobileRecord
          v-for="log in logs"
          :key="log.id"
          @activate="$emit('open', log)"
        >
          <strong>{{ auditActionLabel(t, log.action) }} · {{ auditRecordTypeLabel(t, log.resourceType) }}</strong>
          <span>{{ auditActorLabel(t, log, actorNames) }} · {{ formatAdminShortDateTime(log.createdAt, locale) }}</span>
        </AdminMobileRecord>
      </template>
    </AdminResponsiveTable>
  </AdminDataState>
</template>
