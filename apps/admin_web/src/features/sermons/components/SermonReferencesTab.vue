<script setup lang="ts">
import type { SermonReference } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminVersePicker from "@/core/ui/AdminVersePicker.vue";
import type { FormErrors } from "@/core/ui/use_form_check";

defineProps<{
  references: SermonReference[];
  /** By the reference's place in the list. */
  errors: FormErrors<string>;
}>();

const emit = defineEmits<{
  add: [];
  remove: [index: number];
}>();

const { t } = useI18n();

/** The text follows the chosen verse until a co-worker writes their own. */
function nameReference(reference: SermonReference, before: string, after: string) {
  const text = reference.reference.trim();
  if (!text || text === before) reference.reference = after;
}
</script>

<template>
  <div>
    <div class="d-flex justify-end ga-2 mb-3">
      <v-btn size="small" variant="outlined" prepend-icon="mdi-plus" @click="emit('add')">
        {{ t("Add reference") }}
      </v-btn>
    </div>
    <div
      v-for="(reference, index) in references"
      :key="index"
      class="sermon-repeat-item mb-3"
    >
      <AdminVersePicker
        v-model="reference.verseId"
        :error-messages="errors[index] ?? []"
        @named="(before, after) => nameReference(reference, before, after)"
      />
      <v-text-field
        v-model="reference.reference"
        :label="t('Reference')"
        :hint="t('sermons.referenceHint')"
        persistent-hint
        class="mb-3"
        density="compact"
        variant="outlined"
      />
      <v-text-field
        v-model.number="reference.startSeconds"
        :label="t('Start seconds')"
        type="number"
        density="compact"
        variant="outlined"
      />
      <v-textarea
        v-model="reference.note"
        :label="t('Note')"
        rows="2"
        density="compact"
        variant="outlined"
      />
      <div class="d-flex justify-end">
        <v-btn
          size="small"
          color="error"
          variant="text"
          @click="emit('remove', index)"
        >
          {{ t("Remove") }}
        </v-btn>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Each repeated item is an inset group in the drawer, not a card. */
.sermon-repeat-item {
  padding: var(--mbc-space-md) var(--mbc-space-md) var(--mbc-space-xs);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}
</style>
