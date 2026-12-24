<script setup lang="ts">
import type { NotificationDeliveryTask } from "@mbc/api-contracts";
import { computed, ref, watch } from "vue";

import { formatAdminDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmDialog from "@/core/ui/AdminConfirmDialog.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import {
  notificationAudienceLabel,
  notificationPreferenceLabel,
  notificationStatusLabel,
  notificationStatusTone,
  notificationTypeLabel
} from "../notification_presenters";

const drawer = defineModel<boolean>({ required: true });
const props = defineProps<{
  task: NotificationDeliveryTask | null;
  canManage: boolean;
  canRetry: boolean;
  canCancel: boolean;
  retryPending: boolean;
  cancelPending: boolean;
  commandsDisabled: boolean;
  errorMessage: string;
}>();

const emit = defineEmits<{ retry: []; cancel: [] }>();
const { locale, t } = useI18n();
const confirmCancel = ref(false);
const busy = computed(() => props.retryPending || props.cancelPending);
const commandUnavailable = computed(
  () => busy.value || props.commandsDisabled
);
const drawerProxy = computed({
  get: () => drawer.value,
  set: (open: boolean) => {
    if (open || !busy.value) {
      drawer.value = open;
    }
  }
});

watch(drawer, (open) => {
  if (!open) {
    confirmCancel.value = false;
  }
});

function requestCancel() {
  if (props.canManage && props.canCancel && !commandUnavailable.value) {
    confirmCancel.value = true;
  }
}

function confirmCancellation() {
  confirmCancel.value = false;
  emit("cancel");
}

function json(value: unknown) {
  return JSON.stringify(value ?? null, null, 2);
}

function dateTime(value: string | null) {
  return value ? formatAdminDateTime(value, locale.value) : t("common.notSet");
}
</script>

<template>
  <AdminResponsiveDrawer v-model="drawerProxy" :desktop-width="560">
    <div v-if="task" class="pa-5">
      <AdminDrawerHeader
        :title="task.payload.title || notificationTypeLabel(t, task.type)"
        :subtitle="notificationTypeLabel(t, task.type)"
        :close-label="t('common.close')"
        :close-disabled="busy"
        @close="drawerProxy = false"
      >
        <template #meta>
          <AdminStatusBadge
            :label="notificationStatusLabel(t, task.status)"
            :tone="notificationStatusTone(task.status)"
          />
        </template>
      </AdminDrawerHeader>

      <v-alert v-if="errorMessage" type="error" variant="tonal" class="mt-5">
        {{ errorMessage }}
      </v-alert>

      <v-list density="compact" class="detail-list mt-4">
        <v-list-item
          :title="t('notifications.messageId')"
          :subtitle="task.messageId || t('common.notSet')"
        />
        <v-list-item
          :title="t('notifications.audience')"
          :subtitle="notificationAudienceLabel(t, task.audience)"
        />
        <v-list-item
          :title="t('notifications.preference')"
          :subtitle="notificationPreferenceLabel(t, task.preferenceKey)"
        />
        <v-list-item
          :title="t('notifications.recipients')"
          :subtitle="String(task.recipientCount)"
        />
        <v-list-item
          :title="t('notifications.attempts')"
          :subtitle="String(task.attempts)"
        />
        <v-list-item
          :title="t('notifications.nextAttempt')"
          :subtitle="dateTime(task.nextAttemptAt)"
        />
        <v-list-item
          :title="t('notifications.lastErrorCode')"
          :subtitle="task.lastErrorCode || t('common.notSet')"
        />
        <v-list-item
          :title="t('notifications.lastError')"
          :subtitle="task.lastErrorMessage || t('common.notSet')"
        />
        <v-list-item
          :title="t('notifications.updatedAt')"
          :subtitle="dateTime(task.updatedAt)"
        />
      </v-list>

      <div v-if="canManage" class="d-flex flex-wrap ga-2 mt-5">
        <v-btn
          variant="outlined"
          prepend-icon="mdi-reload"
          :disabled="!canRetry || commandUnavailable"
          :loading="retryPending"
          @click="$emit('retry')"
        >
          {{ t("notifications.retryOne") }}
        </v-btn>
        <v-btn
          color="error"
          variant="outlined"
          prepend-icon="mdi-cancel"
          :disabled="!canCancel || commandUnavailable"
          :loading="cancelPending"
          @click="requestCancel"
        >
          {{ t("notifications.cancel") }}
        </v-btn>
      </div>

      <h3 class="detail-heading mt-8">
        {{ t("notifications.payload") }}
      </h3>
      <div class="detail-help">
        {{ t("notifications.payloadHelp") }}
      </div>
      <pre class="json-block mt-3">{{ json(task.payload) }}</pre>

      <h3 class="detail-heading mt-8">
        {{ t("notifications.providerEvidence") }}
      </h3>
      <div class="detail-help">
        {{ t("notifications.providerEvidenceHelp") }}
      </div>
      <pre class="json-block mt-3">{{ json(task.providerEvidence) }}</pre>
    </div>
  </AdminResponsiveDrawer>

  <AdminConfirmDialog
    v-model="confirmCancel"
    :title="t('notifications.cancelConfirmTitle')"
    :message="t('notifications.cancelConfirmBody')"
    :confirm-label="t('notifications.cancel')"
    :cancel-label="t('common.cancel')"
    color="error"
    icon="mdi-cancel"
    :loading="cancelPending"
    @confirm="confirmCancellation"
  />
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
  max-height: 260px;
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
