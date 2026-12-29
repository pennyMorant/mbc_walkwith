<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";

withDefaults(
  defineProps<{
    refreshErrorMessage: string;
    /** For commands sent from the list; a dialog shows its own. */
    commandErrorMessage?: string;
    inset?: boolean;
  }>(),
  { commandErrorMessage: "" }
);
const emit = defineEmits<{ retry: [] }>();
const { t } = useI18n();
</script>

<template>
  <!-- Inset alerts sit inside an unpadded panel, so each keeps the panel's edge. -->
  <div>
    <AdminRefreshAlert
      :class="inset ? 'mx-4 mt-4' : 'mb-3'"
      :message="refreshErrorMessage"
      :retry-label="t('common.retry')"
      @retry="emit('retry')"
    />
    <v-alert
      v-if="commandErrorMessage"
      type="error"
      variant="tonal"
      density="compact"
      :class="inset ? 'mx-4 mt-4' : 'mb-3'"
    >
      {{ commandErrorMessage }}
    </v-alert>
  </div>
</template>
