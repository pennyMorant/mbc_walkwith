<script setup lang="ts">
import type { PaymentProviderEvent } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { givingEventStatusTone, type GivingLabelGroup } from "../giving_presenters";

defineProps<{
  event: PaymentProviderEvent | null;
  dateTime: (value: string | null | undefined) => string;
  label: (group: GivingLabelGroup, value: string) => string;
}>();

const drawer = defineModel<boolean>({ required: true });
const { t } = useI18n();
</script>

<template>
  <AdminResponsiveDrawer v-model="drawer" :desktop-width="460">
    <div v-if="event" class="pa-5">
      <AdminDrawerHeader
        :title="t('givingDrawer.event.title')"
        :subtitle="label('provider', event.provider)"
        :close-label="t('common.close')"
        @close="drawer = false"
      >
        <template #meta>
          <AdminStatusBadge
            :label="label('eventStatus', event.status)"
            :tone="givingEventStatusTone(event.status)"
          />
        </template>
      </AdminDrawerHeader>

      <div class="giving-drawer-figure mt-5">
        <div class="giving-drawer-figure__label">
          {{ t("givingDrawer.event.type") }}
        </div>
        <div class="giving-drawer-figure__value">
          {{ event.eventType }}
        </div>
      </div>

      <v-list class="detail-list mt-4" density="compact">
        <v-list-item :title="t('givingDrawer.provider')" :subtitle="label('provider', event.provider)" />
        <v-list-item
          :title="t('givingDrawer.event.providerEventId')"
          :subtitle="event.providerEventId"
        />
        <v-list-item :title="t('givingDrawer.event.received')" :subtitle="dateTime(event.receivedAt)" />
        <v-list-item
          :title="t('givingDrawer.event.processed')"
          :subtitle="dateTime(event.processedAt)"
        />
        <v-list-item
          :title="t('givingDrawer.event.errorMessage')"
          :subtitle="event.errorMessage || t('common.notSet')"
        />
      </v-list>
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

.giving-drawer-figure {
  padding: var(--mbc-space-md) var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}

.giving-drawer-figure__label {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.giving-drawer-figure__value {
  margin-top: 2px;
  overflow-wrap: anywhere;
  font-weight: 600;
}
</style>
