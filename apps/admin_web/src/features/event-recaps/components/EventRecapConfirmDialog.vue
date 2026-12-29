<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminDialogActions from "@/core/ui/AdminDialogActions.vue";
import AdminDialogHeader from "@/core/ui/AdminDialogHeader.vue";

// Asked before photos go on the website: their people have to agree.
defineProps<{
  purpose: "publish" | "save" | null;
  hasPhotos: boolean;
  loading: boolean;
  errorMessage: string;
}>();
const consent = defineModel<boolean>("consent", { required: true });
defineEmits<{ close: []; confirm: [] }>();
const { t } = useI18n();
</script>

<template>
  <v-dialog
    :model-value="purpose !== null"
    :aria-label="t('eventRecap.confirmTitle')"
    max-width="480"
    :persistent="loading"
    @update:model-value="$emit('close')"
  >
    <v-card>
      <AdminDialogHeader
        :title="t('eventRecap.confirmTitle')"
        :close-label="t('common.close')"
        :close-disabled="loading"
        @close="$emit('close')"
      />
      <v-card-text>
        <p class="mb-3">{{ t("eventRecap.confirmMessage") }}</p>
        <v-checkbox
          v-if="hasPhotos"
          v-model="consent"
          :label="t('eventRecap.consent')"
          :disabled="loading"
          hide-details
        />
      </v-card-text>
      <AdminDialogActions
        :cancel-label="t('common.cancel')"
        :confirm-label="t(purpose === 'save' ? 'common.save' : 'eventRecap.publish')"
        :confirm-disabled="hasPhotos && !consent"
        :loading="loading"
        :error-message="errorMessage"
        @cancel="$emit('close')"
        @confirm="$emit('confirm')"
      />
    </v-card>
  </v-dialog>
</template>
