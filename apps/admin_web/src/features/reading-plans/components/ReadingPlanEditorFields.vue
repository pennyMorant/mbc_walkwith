<script setup lang="ts">
import type { ReadingPlanCreateRequest } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { FormErrors } from "@/core/ui/use_form_check";

const form = defineModel<ReadingPlanCreateRequest>({ required: true });
defineProps<{
  statusItems: unknown[];
  visibilityItems: unknown[];
  localeItems: Array<{ title: string; value: string }>;
  canManage: boolean;
  errors: FormErrors<"title" | "durationDays">;
  contentLocked: boolean;
  structureLocked: boolean;
  saving: boolean;
}>();
defineEmits<{ save: [] }>();

const { t } = useI18n();
</script>

<template>
  <v-row dense>
    <v-col cols="12" md="6">
      <v-text-field v-model="form.title" :label="t('Title')" :error-messages="errors.title" :disabled="!canManage || contentLocked || saving" density="compact" variant="outlined" />
    </v-col>
    <v-col cols="12" md="3">
      <v-select v-model="form.status" :label="t('Status')" :items="statusItems" :disabled="!canManage || saving" density="compact" variant="outlined" />
    </v-col>
    <v-col cols="12" md="3">
      <v-select v-model="form.visibility" :label="t('Visibility')" :items="visibilityItems" :disabled="!canManage || contentLocked || structureLocked || saving" density="compact" variant="outlined" />
    </v-col>
    <v-col cols="12" md="3">
      <v-select v-model="form.locale" :label="t('Locale')" :items="localeItems" :disabled="!canManage || contentLocked || structureLocked || saving" density="compact" variant="outlined" />
    </v-col>
    <v-col cols="12" md="3">
      <v-text-field v-model.number="form.durationDays" :label="t('Duration days')" :error-messages="errors.durationDays" :disabled="!canManage || contentLocked || structureLocked || saving" type="number" density="compact" variant="outlined" />
    </v-col>
    <v-col cols="12" md="6">
      <v-textarea v-model="form.description" :label="t('Description')" :disabled="!canManage || contentLocked || saving" rows="2" density="compact" variant="outlined" />
    </v-col>
  </v-row>
  <div v-if="canManage" class="d-flex justify-end">
    <v-btn color="primary" :disabled="saving" :loading="saving" @click="$emit('save')">
      {{ t("common.save") }}
    </v-btn>
  </div>
</template>
