<script setup lang="ts">
import { computed } from "vue";

import { bibleBooks } from "@/core/i18n/bible_books";
import { useI18n } from "@/core/i18n/i18n";
import type { FormErrors } from "@/core/ui/use_form_check";

import type { ReadingPlanForm } from "../reading_plan_form";
import { chaptersIn, type ReadingPlanRange } from "../reading_plan_schedule";

defineProps<{
  form: ReadingPlanForm;
  range: ReadingPlanRange;
  visibilityItems: unknown[];
  localeItems: Array<{ title: string; value: string }>;
  errors: FormErrors<"title" | "range" | "days">;
  disabled: boolean;
  /** Somebody already reads the plan, so only its words can change. */
  structureLocked: boolean;
}>();
const emit = defineEmits<{ changeRange: [change: Partial<ReadingPlanRange>] }>();

const { locale, t } = useI18n();
const bookItems = computed(() =>
  bibleBooks(locale.value).map((book) => ({ title: book.name, value: book.id }))
);

function chapterItems(bookId: string) {
  return Array.from({ length: chaptersIn(bookId) }, (_, index) => index + 1);
}
</script>

<template>
  <div>
    <v-text-field
      v-model="form.title"
      :label="`${t('Title')} *`"
      :error-messages="errors.title"
      :disabled="disabled"
      density="comfortable"
      variant="outlined"
    />
    <div class="plan-range">
      <v-autocomplete
        :model-value="range.fromBook || null"
        class="plan-range__book"
        :label="`${t('readingPlans.from')} *`"
        :items="bookItems"
        :no-data-text="t('filters.noMatches')"
        :error-messages="errors.range"
        :disabled="disabled || structureLocked"
        auto-select-first
        density="comfortable"
        variant="outlined"
        @update:model-value="$event && emit('changeRange', { fromBook: $event })"
      />
      <v-select
        :model-value="range.fromBook ? range.fromChapter : null"
        :label="t('bible.chapter')"
        :items="chapterItems(range.fromBook)"
        :disabled="disabled || structureLocked || !range.fromBook"
        density="comfortable"
        variant="outlined"
        @update:model-value="$event && emit('changeRange', { fromChapter: $event })"
      />
      <v-autocomplete
        :model-value="range.toBook || null"
        class="plan-range__book"
        :label="`${t('readingPlans.to')} *`"
        :items="bookItems"
        :no-data-text="t('filters.noMatches')"
        :disabled="disabled || structureLocked"
        auto-select-first
        density="comfortable"
        variant="outlined"
        @update:model-value="$event && emit('changeRange', { toBook: $event })"
      />
      <v-select
        :model-value="range.toBook ? range.toChapter : null"
        :label="t('bible.chapter')"
        :items="chapterItems(range.toBook)"
        :disabled="disabled || structureLocked || !range.toBook"
        density="comfortable"
        variant="outlined"
        @update:model-value="$event && emit('changeRange', { toChapter: $event })"
      />
      <v-text-field
        :model-value="range.days"
        class="plan-range__days"
        :label="t('Duration days')"
        :error-messages="errors.days"
        :disabled="disabled || structureLocked || !range.fromBook"
        type="number"
        min="1"
        density="comfortable"
        variant="outlined"
        @update:model-value="emit('changeRange', { days: Number($event) })"
      />
    </div>
    <v-expansion-panels variant="accordion" elevation="0">
      <v-expansion-panel :title="t('readingPlans.moreSettings')">
        <v-expansion-panel-text eager>
          <v-row dense>
            <v-col cols="12" sm="6">
              <v-select v-model="form.visibility" :label="t('Visibility')" :items="visibilityItems" :disabled="disabled || structureLocked" density="comfortable" variant="outlined" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select v-model="form.locale" :label="t('Locale')" :items="localeItems" :disabled="disabled || structureLocked" density="comfortable" variant="outlined" />
            </v-col>
          </v-row>
          <v-textarea v-model="form.description" :label="t('Description')" :disabled="disabled" rows="2" auto-grow density="comfortable" variant="outlined" />
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </div>
</template>

<style scoped>
.plan-range {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(88px, 1fr) minmax(0, 2fr) minmax(88px, 1fr) minmax(96px, 1fr);
  gap: 0 var(--mbc-space-sm);
}

@media (max-width: 767px) {
  .plan-range {
    grid-template-columns: minmax(0, 2fr) minmax(88px, 1fr);
  }

  .plan-range__days {
    grid-column: 1 / -1;
  }
}
</style>
