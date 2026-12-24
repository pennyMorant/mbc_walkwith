<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminDialogActions from "@/core/ui/AdminDialogActions.vue";
import AdminDialogHeader from "@/core/ui/AdminDialogHeader.vue";

type RegistrationCreateDialog = {
  show: boolean;
  attendeeName: string;
  attendeeEmail: string;
  partySize: number;
  note: string;
};

const props = defineProps<{
  dialog: RegistrationCreateDialog;
  maxPartySize: number;
  loading: boolean;
  errorMessage: string;
}>();

const emit = defineEmits<{
  close: [];
  save: [];
}>();

const { t } = useI18n();
const canSave = computed(() => {
  const email = props.dialog.attendeeEmail.trim();
  return (
    props.dialog.attendeeName.trim().length > 0 &&
    Number.isInteger(props.dialog.partySize) &&
    props.dialog.partySize >= 1 &&
    props.dialog.partySize <= props.maxPartySize &&
    (!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  );
});
</script>

<template>
  <v-dialog v-model="dialog.show" max-width="520" :persistent="loading">
    <v-card>
      <AdminDialogHeader
        :title="t('Add registration')"
        :close-label="t('common.close')"
        icon="mdi-account-plus-outline"
        :close-disabled="loading"
        @close="emit('close')"
      />
      <v-card-text>
        <v-text-field
          v-model="dialog.attendeeName"
          :label="t('Name')"
          density="comfortable"
          variant="outlined"
          :disabled="loading"
        />
        <v-text-field
          v-model="dialog.attendeeEmail"
          :label="t('Email')"
          type="email"
          density="comfortable"
          variant="outlined"
          :disabled="loading"
        />
        <v-number-input
          v-model="dialog.partySize"
          :label="t('Party size')"
          :min="1"
          :max="maxPartySize"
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
        :confirm-disabled="!canSave"
        @cancel="emit('close')"
        @confirm="emit('save')"
      />
    </v-card>
  </v-dialog>
</template>
