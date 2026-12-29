<script setup lang="ts">
import type { WorshipService } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { serviceStatus, serviceWhen } from "../worship_presenters";

// The one thing to do every week: paste the link of the stream.
defineProps<{
  services: WorshipService[];
  timeZone: string;
  links: Record<string, string>;
  errors: Record<string, string[]>;
  errorMessage: string;
  disabled: boolean;
  saving: boolean;
}>();
const emit = defineEmits<{ save: [] }>();
const { locale, t } = useI18n();
</script>

<template>
  <v-card class="mt-4 pa-4">
    <AdminPanelHeader :title="t('worship.linksTitle')" :subtitle="t('worship.linksHint')" />
    <p v-if="!services.length" class="text-body-2 text-medium-emphasis mt-4">
      {{ t("worship.scheduleFirst") }}
    </p>
    <v-form v-else class="mt-4" @submit.prevent="emit('save')">
      <ul class="worship-links">
        <li v-for="service in services" :key="service.date" class="worship-links__row">
          <div class="worship-links__when">
            <span>{{ serviceWhen(service, timeZone, locale) }}</span>
            <AdminStatusBadge
              v-if="serviceStatus(service, services, t)"
              v-bind="serviceStatus(service, services, t)!"
            />
          </div>
          <v-text-field
            v-model="links[service.date]"
            :label="t('worship.link')"
            :error-messages="errors[service.date] ?? []"
            :disabled="disabled || saving"
            type="url"
            density="comfortable"
            hide-details="auto"
            variant="outlined"
          />
        </li>
      </ul>
      <v-alert v-if="errorMessage" type="error" variant="tonal" class="mt-4" role="alert">
        {{ errorMessage }}
      </v-alert>
      <div v-if="!disabled" class="d-flex justify-end mt-4">
        <v-btn type="submit" color="primary" :loading="saving">{{ t("common.save") }}</v-btn>
      </div>
    </v-form>
  </v-card>
</template>

<style scoped>
.worship-links {
  display: grid;
  gap: var(--mbc-space-lg);
  margin: 0;
  padding: 0;
  list-style: none;
}

.worship-links__row {
  display: grid;
  grid-template-columns: minmax(0, 240px) minmax(0, 1fr);
  align-items: center;
  gap: var(--mbc-space-sm) var(--mbc-space-lg);
}

.worship-links__when {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--mbc-space-sm);
  font-size: var(--mbc-size-body);
  font-weight: 500;
}

@media (max-width: 600px) {
  .worship-links__row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
