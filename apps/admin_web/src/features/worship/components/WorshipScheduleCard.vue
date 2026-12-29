<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";

import { weekdayItems } from "../worship_presenters";

// The day and time of every week, set once.
defineProps<{
  form: {
    weekday: number;
    startTime: string;
    durationMinutes: number;
    channelUrl: string;
    isShown: boolean;
  };
  errors: Record<"startTime" | "durationMinutes" | "channelUrl", string[]>;
  errorMessage: string;
  clearsLinks: boolean;
  timeZone: string;
  disabled: boolean;
  saving: boolean;
}>();
const emit = defineEmits<{ save: [] }>();
const { locale, t } = useI18n();
const days = computed(() => weekdayItems(locale.value));
</script>

<template>
  <v-card class="mt-4 pa-4">
    <AdminPanelHeader
      :title="t('worship.scheduleTitle')"
      :subtitle="t('worship.scheduleHint').replace('{zone}', timeZone)"
    />
    <v-form class="mt-4" @submit.prevent="emit('save')">
      <v-row dense>
        <v-col cols="12" sm="4">
          <v-select
            v-model="form.weekday"
            :label="t('worship.weekday')"
            :items="days"
            :disabled="disabled || saving"
            density="comfortable"
            variant="outlined"
          />
        </v-col>
        <v-col cols="12" sm="4">
          <v-text-field
            v-model="form.startTime"
            :label="t('worship.startTime')"
            :error-messages="errors.startTime"
            :disabled="disabled || saving"
            type="time"
            density="comfortable"
            variant="outlined"
          />
        </v-col>
        <v-col cols="12" sm="4">
          <v-text-field
            v-model.number="form.durationMinutes"
            :label="t('worship.duration')"
            :error-messages="errors.durationMinutes"
            :disabled="disabled || saving"
            type="number"
            min="15"
            max="480"
            density="comfortable"
            variant="outlined"
          />
        </v-col>
      </v-row>
      <v-text-field
        v-model="form.channelUrl"
        :label="t('worship.channel')"
        :hint="t('worship.channelHint')"
        :error-messages="errors.channelUrl"
        :disabled="disabled || saving"
        persistent-hint
        type="url"
        density="comfortable"
        variant="outlined"
      />
      <v-switch
        v-model="form.isShown"
        :label="t('worship.isShown')"
        :disabled="disabled || saving"
        class="mt-2"
        color="primary"
        hide-details
      />
      <v-alert v-if="clearsLinks" type="warning" variant="tonal" class="mt-4">
        {{ t("worship.clearsLinks") }}
      </v-alert>
      <v-alert v-if="errorMessage" type="error" variant="tonal" class="mt-4" role="alert">
        {{ errorMessage }}
      </v-alert>
      <div v-if="!disabled" class="d-flex justify-end mt-4">
        <v-btn type="submit" color="primary" :loading="saving">{{ t("common.save") }}</v-btn>
      </div>
    </v-form>
  </v-card>
</template>
