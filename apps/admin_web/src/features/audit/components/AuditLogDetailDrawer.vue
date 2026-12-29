<script setup lang="ts">
import type { AuditLog } from "@mbc/api-contracts";
import { computed, ref, watch } from "vue";

import { formatAdminDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminCopyButton from "@/core/ui/AdminCopyButton.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";

import {
  auditChanges,
  auditFieldLabel,
  auditHasBefore,
  auditValueText
} from "../audit_changes";
import {
  auditActionLabel,
  auditRecordId,
  auditRecordTypeLabel
} from "../audit_presenters";

const drawer = defineModel<boolean>({ required: true });
const props = defineProps<{
  log: AuditLog | null;
  /** Who did it, by name when the viewer can read the account. */
  actorName: string;
  /** False when only the account id is known. */
  actorNamed: boolean;
}>();

const { locale, t } = useI18n();

const showsAll = ref(false);
watch(
  () => props.log?.id,
  () => (showsAll.value = false)
);

const changes = computed(() => (props.log ? auditChanges(props.log) : []));
const hasBefore = computed(() => Boolean(props.log && auditHasBefore(props.log)));
// Without the other side every field is new, and all of them are shown.
const shownChanges = computed(() =>
  hasBefore.value && !showsAll.value
    ? changes.value.filter((change) => change.changed)
    : changes.value
);
const unchangedCount = computed(() => changes.value.length - shownChanges.value.length);

const ids = computed(() => {
  const { log, actorNamed } = props;
  if (!log) return [];
  const actorId = log.actorUserId;
  const recordId = auditRecordId(log);
  return [
    ...(recordId ? [{ title: t("audit.recordId"), text: recordId, value: recordId }] : []),
    { title: t("audit.logId"), text: log.id, value: log.id },
    ...(actorId
      ? [
          {
            title: t("audit.actorId"),
            text: actorNamed ? actorId : `${actorId} · ${t("audit.actorAccountHint")}`,
            value: actorId
          }
        ]
      : [])
  ];
});
const sides = computed(() => [
  { title: t("audit.before"), text: json(props.log?.beforeJson) },
  { title: t("audit.after"), text: json(props.log?.afterJson) }
]);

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
        <v-list-item :title="t('audit.column.actor')" :subtitle="actorName" />
        <v-list-item
          :title="t('audit.createdAt')"
          :subtitle="formatAdminDateTime(log.createdAt, locale)"
        />
      </v-list>

      <h3 class="detail-heading mt-8">
        {{ t(hasBefore ? "audit.changes" : "audit.recorded") }}
      </h3>
      <p v-if="changes.length === 0" class="detail-help">{{ t("audit.noChanges") }}</p>
      <dl v-else class="detail-changes mt-3">
        <div v-for="change in shownChanges" :key="change.field" class="detail-changes__row">
          <dt>{{ auditFieldLabel(t, change.field) }}</dt>
          <dd>
            <template v-if="hasBefore && change.changed">
              <span class="detail-changes__before">
                <span class="d-sr-only">{{ t("audit.changedFrom") }}</span>
                {{ auditValueText(t, locale, change.before) }}
              </span>
              <v-icon icon="mdi-arrow-right" size="14" aria-hidden="true" />
              <span class="d-sr-only">{{ t("audit.changedTo") }}</span>
            </template>
            <span>{{ auditValueText(t, locale, change.after) }}</span>
          </dd>
        </div>
      </dl>
      <v-btn
        v-if="unchangedCount > 0 && !showsAll"
        class="mt-2"
        size="small"
        variant="text"
        @click="showsAll = true"
      >
        {{ t("audit.unchanged").replace("{count}", String(unchangedCount)) }}
      </v-btn>

      <details class="detail-technical mt-8">
        <summary>{{ t("audit.technical") }}</summary>
        <v-list density="compact" class="detail-list mt-2">
          <v-list-item
            v-for="item in ids"
            :key="item.title"
            :title="item.title"
            :subtitle="item.text"
          >
            <template #append>
              <AdminCopyButton :value="item.value" />
            </template>
          </v-list-item>
        </v-list>
        <template v-for="side in sides" :key="side.title">
          <div class="d-flex align-center justify-space-between mt-4">
            <h4 class="detail-technical__title">{{ side.title }}</h4>
            <AdminCopyButton :value="side.text" />
          </div>
          <pre class="json-block mt-2">{{ side.text }}</pre>
        </template>
      </details>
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

.detail-changes {
  margin: 0;
}

.detail-changes__row {
  display: grid;
  grid-template-columns: minmax(96px, 30%) minmax(0, 1fr);
  gap: var(--mbc-space-md);
  padding: var(--mbc-space-sm) 0;
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
}

.detail-changes__row + .detail-changes__row {
  border-top: 1px solid var(--mbc-line);
}

.detail-changes__row dt,
.detail-changes__before {
  color: var(--mbc-text-2);
}

.detail-changes__row dd {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--mbc-space-xs) var(--mbc-space-sm);
  margin: 0;
  overflow-wrap: anywhere;
}

.detail-technical > summary {
  width: fit-content;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  cursor: pointer;
}

.detail-technical__title {
  margin: 0;
  font-size: var(--mbc-size-caption);
  font-weight: 500;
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
