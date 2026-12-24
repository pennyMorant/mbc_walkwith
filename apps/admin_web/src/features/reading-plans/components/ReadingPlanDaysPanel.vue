<script setup lang="ts">
import type { ReadingPlanDay } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import type { FormErrors } from "@/core/ui/use_form_check";

type DayForm = {
  dayNumber: number;
  title: string;
  description: string;
  bookId: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
  referenceLabel: string;
};

defineProps<{
  canManage: boolean;
  /** The plan is a draft or paused and nobody is assigned to it yet. */
  daysEditable: boolean;
  errors: FormErrors<
    "dayNumber" | "bookId" | "chapter" | "startVerse" | "endVerse"
  >;
  commandErrorMessage: string;
  days: ReadingPlanDay[];
  dayForm: DayForm;
  errorMessage: string;
  hasSelectedPlan: boolean;
  loading: boolean;
  pending: boolean;
  refreshErrorMessage: string;
  saving: boolean;
}>();

defineEmits<{
  retry: [];
  saveDay: [];
}>();

const { t } = useI18n();
</script>

<template>
  <div>
    <AdminRefreshAlert
      class="mb-4"
      :message="refreshErrorMessage"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    />
    <v-alert
      v-if="commandErrorMessage"
      type="error"
      variant="tonal"
      class="mb-4"
    >
      {{ commandErrorMessage }}
    </v-alert>
    <AdminDataState
      :pending="pending"
      :error-message="errorMessage"
      :empty="false"
      empty-title=""
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <v-progress-linear v-if="loading" indeterminate color="primary" />
      <div class="plan-days">
        <p v-if="!hasSelectedPlan" class="plan-days__empty">
          {{ t("No reading plan selected.") }}
        </p>
        <p v-else-if="!loading && days.length === 0" class="plan-days__empty">
          {{ t("No plan days yet.") }}
        </p>
        <div v-for="day in days" :key="day.id" class="plan-days__row">
          <span class="plan-days__number admin-tabular">{{ t("Day") }} {{ day.dayNumber }}</span>
          <span class="plan-days__copy">
            <span class="plan-days__title">{{ day.title || t("common.notSet") }}</span>
            <span class="plan-days__refs">
              <span
                v-for="reference in day.references"
                :key="`${reference.bookId}-${reference.chapter}-${reference.startVerse}`"
              >
                {{
                  reference.referenceLabel ||
                  `${reference.bookId} ${reference.chapter}:${reference.startVerse}-${reference.endVerse}`
                }}
              </span>
            </span>
          </span>
        </div>
      </div>

      <div v-if="canManage && hasSelectedPlan" class="plan-days__form mt-4">
      <v-row dense>
      <v-col cols="4" md="3">
        <v-text-field
          v-model.number="dayForm.dayNumber"
          :label="t('Day')"
          :error-messages="errors.dayNumber"
          :disabled="saving"
          type="number"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="8" md="9">
        <v-text-field
          v-model="dayForm.title"
          :label="t('Day title')"
          :disabled="saving"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" sm="6" md="3">
        <v-text-field
          v-model="dayForm.bookId"
          :label="t('Book ID')"
          :error-messages="errors.bookId"
          :disabled="saving"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="4" sm="2" md="3">
        <v-text-field
          v-model.number="dayForm.chapter"
          :label="t('Chapter')"
          :error-messages="errors.chapter"
          :disabled="saving"
          type="number"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="4" sm="2" md="3">
        <v-text-field
          v-model.number="dayForm.startVerse"
          :label="t('Start verse')"
          :error-messages="errors.startVerse"
          :disabled="saving"
          type="number"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="4" sm="2" md="3">
        <v-text-field
          v-model.number="dayForm.endVerse"
          :label="t('End verse')"
          :error-messages="errors.endVerse"
          :disabled="saving"
          type="number"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="9">
        <v-text-field
          v-model="dayForm.referenceLabel"
          :label="t('Reference label')"
          :disabled="saving"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="3">
        <v-btn
          block
          variant="outlined"
          :disabled="!daysEditable || saving"
          :loading="saving"
          @click="$emit('saveDay')"
        >
          {{ t("Save day") }}
        </v-btn>
      </v-col>
      </v-row>
      </div>
    </AdminDataState>
  </div>
</template>

<style scoped>
/* Days read as rows between hairlines; the editor below is an inset group. */
.plan-days__row {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: var(--mbc-space-md);
  align-items: baseline;
  padding: var(--mbc-space-sm) 0;
  border-bottom: 1px solid var(--mbc-line);
}

.plan-days__number {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
}

.plan-days__copy {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.plan-days__title {
  font-size: var(--mbc-size-table);
  font-weight: 500;
  line-height: var(--mbc-leading-table);
}

.plan-days__refs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--mbc-space-xs) var(--mbc-space-md);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.plan-days__empty {
  margin: 0;
  padding: var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  color: var(--mbc-text-2);
  background: var(--mbc-surface-subtle);
  font-size: var(--mbc-size-table);
}

.plan-days__form {
  padding: var(--mbc-space-lg) var(--mbc-space-lg) var(--mbc-space-xs);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}
</style>
