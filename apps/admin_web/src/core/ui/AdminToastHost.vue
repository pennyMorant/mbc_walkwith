<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "./use_admin_toast";

const { t } = useI18n();
const { dismiss, state } = useAdminToast();

const open = computed({
  get: () => state.value.open,
  set: (value: boolean) => {
    if (!value) dismiss();
  }
});

const icon = computed(() => {
  switch (state.value.tone) {
    case "error":
      return "mdi-alert-circle-outline";
    case "warning":
      return "mdi-alert-outline";
    case "info":
      return "mdi-information-outline";
    default:
      return "mdi-check-circle-outline";
  }
});
</script>

<template>
  <v-snackbar
    :key="state.id"
    v-model="open"
    color="surface"
    :timeout="state.timeout"
    location="bottom right"
    variant="flat"
    class="admin-toast"
  >
    <div class="d-flex align-center ga-2" role="status" aria-live="polite">
      <v-icon :icon="icon" :color="state.tone" size="18" aria-hidden="true" />
      <span>{{ state.message }}</span>
    </div>
    <template #actions>
      <v-btn
        icon="mdi-close"
        size="x-small"
        variant="text"
        :aria-label="t('common.close')"
        @click="dismiss"
      />
    </template>
  </v-snackbar>
</template>

<style scoped>
/* A quiet surface with the tone on its icon, so the message reads first. */
.admin-toast :deep(.v-snackbar__wrapper) {
  border: 1px solid var(--mbc-line);
  color: var(--mbc-text);
}
</style>
