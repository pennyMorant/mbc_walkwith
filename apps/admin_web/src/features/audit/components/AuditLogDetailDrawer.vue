<script setup lang="ts">
import type { AuditLog } from "@mbc/api-contracts";

import { formatAdminDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminCopyButton from "@/core/ui/AdminCopyButton.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";

import {
  auditActionLabel,
  auditRecordId,
  auditRecordTypeLabel
} from "../audit_presenters";

const drawer = defineModel<boolean>({ required: true });
defineProps<{
  log: AuditLog | null;
  /** Who did it, by name when the viewer can read the account. */
  actorName: string;
  /** False when only the account id is known. */
  actorNamed: boolean;
}>();

const { locale, t } = useI18n();

function json(value: unknown) {
  return JSON.stringify(value ?? null, null, 2);
}
</script>

<template>
  <AdminResponsiveDrawer v-model="drawer" :desktop-width="620">
    <div v-if="log" class="pa-5">
      <AdminDrawerHeader
        :title="auditActionLabel(t, log.action)"
        :subtitle="auditRecordTypeLabel(t, log.resourceType)"
        :close-label="t('common.close')"
        @close="drawer = false"
      >
      </AdminDrawerHeader>

      <v-list density="compact" class="mt-4 detail-list">
        <v-list-item
          v-if="auditRecordId(log)"
          :title="t('audit.recordId')"
          :subtitle="auditRecordId(log)"
        >
          <template #append>
            <AdminCopyButton :value="log.resourceId" />
          </template>
        </v-list-item>
        <v-list-item
          :title="t('audit.logId')"
          :subtitle="log.id"
        >
          <template #append>
            <AdminCopyButton :value="log.id" />
          </template>
        </v-list-item>
        <v-list-item :title="t('audit.column.actor')" :subtitle="actorName" />
        <v-list-item
          v-if="log.actorUserId"
          :title="t('audit.actorId')"
          :subtitle="actorNamed ? log.actorUserId : `${log.actorUserId} · ${t('audit.actorAccountHint')}`"
        >
          <template #append>
            <AdminCopyButton :value="log.actorUserId" />
          </template>
        </v-list-item>
        <v-list-item
          :title="t('audit.createdAt')"
          :subtitle="formatAdminDateTime(log.createdAt, locale)"
        />
      </v-list>

      <div class="d-flex align-center justify-space-between mt-6">
        <div class="text-subtitle-2 font-weight-bold">
          {{ t("audit.before") }}
        </div>
        <AdminCopyButton :value="json(log.beforeJson)" />
      </div>
      <pre class="json-block mt-3">{{ json(log.beforeJson) }}</pre>

      <div class="d-flex align-center justify-space-between mt-6">
        <div class="text-subtitle-2 font-weight-bold">
          {{ t("audit.after") }}
        </div>
        <AdminCopyButton :value="json(log.afterJson)" />
      </div>
      <pre class="json-block mt-3">{{ json(log.afterJson) }}</pre>
    </div>
  </AdminResponsiveDrawer>
</template>

<style scoped>
.detail-list :deep(.v-list-item-subtitle) {
  overflow-wrap: anywhere;
  white-space: normal;
}

.json-block {
  max-height: 320px;
  overflow: auto;
  border-radius: 8px;
  background: rgb(var(--v-theme-surface-variant));
  color: rgb(var(--v-theme-on-surface-variant));
  padding: 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
