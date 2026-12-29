<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";

import type { DiscussionLine } from "../composables/use_sermon_discussion";

/** Numbered lines, added and taken away one at a time. */
const lines = defineModel<DiscussionLine[]>({ required: true });
defineProps<{
  label: string;
  addLabel: string;
  maxLength: number;
}>();

const { t } = useI18n();

function add() {
  lines.value.push({ id: crypto.randomUUID(), text: "" });
}
</script>

<template>
  <div class="mb-4">
    <div v-for="(line, index) in lines" :key="line.id" class="d-flex align-start ga-1">
      <v-textarea
        v-model="line.text"
        :label="`${label} ${index + 1}`"
        :maxlength="maxLength"
        rows="1"
        auto-grow
        density="comfortable"
        variant="outlined"
      />
      <v-btn
        icon="mdi-close"
        size="small"
        variant="text"
        class="mt-1"
        :aria-label="`${t('Remove')}: ${label} ${index + 1}`"
        @click="lines.splice(index, 1)"
      />
    </div>
    <v-btn
      variant="outlined"
      size="small"
      prepend-icon="mdi-plus"
      :disabled="lines.length >= 50"
      @click="add"
    >
      {{ addLabel }}
    </v-btn>
  </div>
</template>
