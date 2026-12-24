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
      />

      <v-list density="compact" class="detail-list mt-4">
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

      <div class="d-flex align-center justify-space-between mt-8">
        <h3 class="detail-heading">
          {{ t("audit.before") }}
        </h3>
        <AdminCopyButton :value="json(log.beforeJson)" />
      </div>
      <pre class="json-block mt-3">{{ json(log.beforeJson) }}</pre>

      <div class="d-flex align-center justify-space-between mt-8">
        <h3 class="detail-heading">
          {{ t("audit.after") }}
        </h3>
        <AdminCopyButton :value="json(log.afterJson)" />
      </div>
      <pre class="json-block mt-3">{{ json(log.afterJson) }}</pre>
    </div>
  </AdminResponsiveDrawer>
</template>

<style scoped>
/* Details read as a label in the caption size over its value, with a
   hairline between rows. */
.detail-list {
  padding: 0;
  background: transparent;
}

.detail-list :deep(.v-list-item) {
  min-height: 0;
  padding: var(--mbc-space-sm) 0;
  border-radius: 0;
}

.detail-list :deep(.v-list-item + .v-list-item) {
  border-top: 1px solid var(--mbc-line);
}

.detail-list :deep(.v-list-item-title) {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  font-weight: 500;
}

.detail-list :deep(.v-list-item-subtitle) {
  margin-top: 2px;
  color: var(--mbc-text);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  opacity: 1;
  overflow-wrap: anywhere;
  white-space: normal;
  -webkit-line-clamp: unset;
}

.detail-heading {
  margin: 0;
  font-size: var(--mbc-size-section);
  line-height: var(--mbc-leading-section);
  font-weight: var(--mbc-weight-section);
}

.detail-help {
  margin-top: 2px;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

/* Raw JSON on an inset group, in the caption size. */
.json-block {
  max-height: 320px;
  overflow: auto;
  padding: var(--mbc-space-md);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
  color: var(--mbc-text);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
