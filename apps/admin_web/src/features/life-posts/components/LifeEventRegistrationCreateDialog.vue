<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminDialogActions from "@/core/ui/AdminDialogActions.vue";
import AdminDialogHeader from "@/core/ui/AdminDialogHeader.vue";
import type { RegistrationFormErrors } from "../life_event_registration_workspace";

type RegistrationCreateDialog = {
  show: boolean;
  attendeeName: string;
  attendeeEmail: string;
  partySize: number;
  note: string;
};

defineProps<{
  dialog: RegistrationCreateDialog;
  maxPartySize: number;
  loading: boolean;
  errorMessage: string;
  errors: RegistrationFormErrors["create"];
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
    :aria-label="t('Add registration')"
    max-width="520"
    :persistent="loading"
  >
    <v-card>
      <AdminDialogHeader
        :title="t('Add registration')"
        :close-label="t('common.close')"
        :close-disabled="loading"
        @close="emit('close')"
      />
      <v-card-text>
        <v-text-field
          v-model="dialog.attendeeName"
          :label="t('Name')"
          :error-messages="errors.attendeeName"
          density="comfortable"
          variant="outlined"
          :disabled="loading"
        />
        <v-text-field
          v-model="dialog.attendeeEmail"
          :label="t('Email')"
          type="email"
          :error-messages="errors.attendeeEmail"
          density="comfortable"
          variant="outlined"
          :disabled="loading"
        />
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
        :confirm-label="t('Add')"
        :loading="loading"
        :error-message="errorMessage"
        @cancel="emit('close')"
        @confirm="emit('save')"
      />
    </v-card>
  </v-dialog>
</template>
