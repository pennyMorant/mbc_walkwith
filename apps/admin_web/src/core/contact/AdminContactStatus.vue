<script setup lang="ts" generic="Status extends string">
import { useI18n } from "@/core/i18n/i18n";

/** Where following someone up stands, one press to change. */
defineProps<{
  items: Array<{ title: string; value: string }>;
  disabled: boolean;
}>();

const status = defineModel<Status>({ required: true });
const { t } = useI18n();
</script>

<template>
  <v-btn-toggle
    v-model="status"
    class="contact-status mb-5"
    density="comfortable"
    mandatory
    variant="outlined"
    :disabled="disabled"
    :aria-label="t('Status')"
  >
    <v-btn v-for="item in items" :key="item.value" :value="item.value">
      {{ item.title }}
    </v-btn>
  </v-btn-toggle>
</template>

<style scoped>
.contact-status {
  max-width: 100%;
  overflow-x: auto;
}
</style>
