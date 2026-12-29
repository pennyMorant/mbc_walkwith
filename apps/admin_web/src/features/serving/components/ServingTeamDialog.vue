<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import type { FormErrors } from "@/core/ui/use_form_check";

import type { ServingTeamForm } from "../serving_workspace_models";
import ServingFormDialog from "./ServingFormDialog.vue";

const form = defineModel<ServingTeamForm>({ required: true });
defineProps<{
  open: boolean;
  pending: boolean;
  errors: FormErrors<"name">;
  errorMessage: string;
}>();
const emit = defineEmits<{ close: []; save: [] }>();
const { t } = useI18n();
</script>

<template>
  <ServingFormDialog
    :open="open"
    :title="t('Create team')"
    :confirm-label="t('Create team')"
    :pending="pending"
    :error-message="errorMessage"
    @close="emit('close')"
    @save="emit('save')"
  >
    <v-col cols="12">
      <v-text-field
        v-model="form.name"
        :disabled="pending"
        :label="t('Team name')"
        :error-messages="errors.name"
        variant="outlined"
        density="comfortable"
        hide-details="auto"
      />
    </v-col>
    <v-col cols="12">
      <v-textarea
        v-model="form.description"
        :disabled="pending"
        rows="2"
        :label="t('Description')"
        variant="outlined"
        density="comfortable"
        hide-details="auto"
      />
    </v-col>
  </ServingFormDialog>
</template>
