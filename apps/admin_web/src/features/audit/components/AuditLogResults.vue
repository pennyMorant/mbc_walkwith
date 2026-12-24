<script setup lang="ts">
import type { AuditLog } from "@mbc/api-contracts";

import { formatAdminDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";

import {
  auditActionLabel,
  auditActorLabel,
  auditRecordId,
  auditRecordTypeLabel
} from "../audit_presenters";

defineProps<{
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
    :empty-title="t('audit.empty')"
    empty-icon="mdi-file-document-off-outline"
    :retry-label="t('Retry')"
    @retry="$emit('retry')"
  >
    <AdminResponsiveTable>
      <template #desktop>
    <v-table density="comfortable" hover>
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
          <td class="font-weight-bold">{{ auditActionLabel(t, log.action) }}</td>
          <td>
            <div>{{ auditRecordTypeLabel(t, log.resourceType) }}</div>
            <div
              v-if="auditRecordId(log)"
              class="audit-record-id text-caption text-medium-emphasis"
            >
              {{ auditRecordId(log) }}
            </div>
          </td>
          <td>{{ auditActorLabel(t, log, actorNames) }}</td>
          <td>{{ formatAdminDateTime(log.createdAt, locale) }}</td>
        </AdminTableActionRow>
      </tbody>
    </v-table>

      </template>
      <template #mobile>
    <div>
      <AdminMobileRecord
        v-for="log in logs"
        :key="log.id"
        @activate="$emit('open', log)"
      >
        <strong>{{ auditActionLabel(t, log.action) }} · {{ auditRecordTypeLabel(t, log.resourceType) }}</strong>
        <span>{{ auditActorLabel(t, log, actorNames) }} · {{ formatAdminDateTime(log.createdAt, locale) }}</span>
      </AdminMobileRecord>
    </div>
      </template>
    </AdminResponsiveTable>
  </AdminDataState>
</template>

<style scoped>
.audit-record-id {
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
