<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminDialogActions from "@/core/ui/AdminDialogActions.vue";
import AdminDialogHeader from "@/core/ui/AdminDialogHeader.vue";

// The frame of the serving page's forms. Closing asks the page, which keeps
// it open while something typed would be lost.
defineProps<{
  open: boolean;
  title: string;
  confirmLabel: string;
  pending: boolean;
  errorMessage: string;
}>();
const emit = defineEmits<{ close: []; save: [] }>();
const { t } = useI18n();
</script>

<template>
  <v-dialog
    :model-value="open"
    :aria-label="title"
    max-width="640"
    scrollable
    :persistent="pending"
    @update:model-value="$event || emit('close')"
  >
    <v-card>
      <AdminDialogHeader
        :title="title"
        :close-label="t('common.close')"
        :close-disabled="pending"
        @close="emit('close')"
      />
      <v-card-text>
        <v-row>
          <slot />
        </v-row>
      </v-card-text>
      <AdminDialogActions
        :cancel-label="t('Cancel')"
        :confirm-label="confirmLabel"
        :loading="pending"
        :error-message="errorMessage"
        @cancel="emit('close')"
        @confirm="emit('save')"
      />
    </v-card>
  </v-dialog>
</template>
