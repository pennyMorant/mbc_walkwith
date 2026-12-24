<script setup lang="ts">
import type {
  PaymentProviderEvent,
  PaymentProviderEventStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";

import type { GivingLabelGroup } from "../giving_presenters";

defineProps<{
  event: PaymentProviderEvent | null;
  dateTime: (value: string | null | undefined) => string;
  label: (group: GivingLabelGroup, value: string) => string;
  eventStatusColor: (status: PaymentProviderEventStatus) => string;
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
          <v-chip size="small" :color="eventStatusColor(event.status)">
            {{ label("eventStatus", event.status) }}
          </v-chip>
        </template>
      </AdminDrawerHeader>

      <v-card class="pa-4 mt-5" variant="outlined">
        <div>
          <div class="text-caption text-medium-emphasis">
            {{ t("givingDrawer.event.type") }}
          </div>
          <div class="font-weight-bold">
            {{ event.eventType }}
          </div>
        </div>
      </v-card>

      <v-list class="mt-4" density="compact">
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
