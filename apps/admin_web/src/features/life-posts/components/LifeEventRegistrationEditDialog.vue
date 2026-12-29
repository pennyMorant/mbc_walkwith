<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminDialogActions from "@/core/ui/AdminDialogActions.vue";
import AdminDialogHeader from "@/core/ui/AdminDialogHeader.vue";
import type { RegistrationFormErrors } from "../life_event_registration_workspace";

type RegistrationEditDialog = {
  show: boolean;
  registrationId: string;
  attendeeName: string;
  partySize: number;
  note: string;
};

defineProps<{
  dialog: RegistrationEditDialog;
  maxPartySize: number;
  loading: boolean;
  errorMessage: string;
  errors: RegistrationFormErrors["edit"];
}>();

const emit = defineEmits<{
  close: [];
  save: [];
}>();

const { t } = useI18n();
</script>

<template>
  <v-dialog
    v-model="dialog.show"
    :aria-label="t('Edit registration')"
    max-width="520"
    :persistent="loading"
  >
    <v-card>
      <AdminDialogHeader
        :title="t('Edit registration')"
        :subtitle="dialog.attendeeName"
        :close-label="t('common.close')"
        :close-disabled="loading"
        @close="emit('close')"
      />
      <v-card-text>
        <v-number-input
          v-model="dialog.partySize"
          :label="t('Party size')"
          :min="1"
          :max="maxPartySize"
          :error-messages="errors.partySize"
          density="comfortable"
          variant="outlined"
          :disabled="loading"
        />
        <v-textarea
          v-model="dialog.note"
          :label="t('Note')"
          rows="3"
          maxlength="500"
          counter
          density="comfortable"
          variant="outlined"
          :disabled="loading"
        />
      </v-card-text>
      <AdminDialogActions
        :cancel-label="t('Cancel')"
        :confirm-label="t('Save')"
        :loading="loading"
        :error-message="errorMessage"
        @cancel="emit('close')"
        @confirm="emit('save')"
      />
    </v-card>
  </v-dialog>
</template>
