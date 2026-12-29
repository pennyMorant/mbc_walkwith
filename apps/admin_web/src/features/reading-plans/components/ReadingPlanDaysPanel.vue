<script setup lang="ts">
import type { ReadingPlanDayRequest } from "@mbc/api-contracts";
import { ref, watch } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";

import { passageName } from "../reading_plan_schedule";
import ReadingPlanDayEditor from "./ReadingPlanDayEditor.vue";

const props = defineProps<{
  days: ReadingPlanDayRequest[];
  editable: boolean;
  /** A day was changed by hand, so the new range waits to be laid out. */
  waiting: boolean;
  errorMessage: string;
  pending: boolean;
  refreshErrorMessage: string;
}>();
defineEmits<{ retry: []; layOut: [] }>();

const { locale, t } = useI18n();
const open = ref<number | null>(null);
// Another plan, or the days laid out again.
watch(
  () => props.days,
  () => (open.value = null)
);
</script>

<template>
  <div>
    <AdminRefreshAlert
      class="mb-4"
      :message="refreshErrorMessage"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    />
    <v-alert v-if="waiting" type="info" variant="tonal" class="mb-4">
      {{ t("readingPlans.layOutHint") }}
      <template #append>
        <v-btn variant="text" @click="$emit('layOut')">
          {{ t("readingPlans.layOut") }}
        </v-btn>
      </template>
    </v-alert>
    <AdminDataState
      :pending="pending"
      :error-message="errorMessage"
      :empty="false"
      empty-title=""
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <p v-if="days.length === 0" class="plan-days__empty">
        {{ t("readingPlans.chooseRange") }}
      </p>
      <ol v-else class="plan-days">
        <li v-for="(day, index) in days" :key="index">
          <div class="plan-days__row">
            <strong class="plan-days__number admin-tabular">
              {{ t("readingPlans.dayNumber").replace("{day}", String(index + 1)) }}
            </strong>
            <span class="plan-days__copy">
              {{ day.references.map((passage) => passageName(passage, locale)).join(locale.startsWith("zh") ? "、" : ", ") }}
              <span v-if="day.title" class="plan-days__title">{{ day.title }}</span>
            </span>
            <v-btn
              v-if="editable"
              variant="text"
              size="small"
              :aria-expanded="open === index"
              @click="open = open === index ? null : index"
            >
              {{ t("common.edit") }}
            </v-btn>
          </div>
          <ReadingPlanDayEditor
            v-if="editable && open === index"
            class="mb-3"
            :day="day"
            @done="open = null"
          />
        </li>
      </ol>
    </AdminDataState>
  </div>
</template>

<style scoped>
.plan-days {
  margin: 0;
  padding: 0;
  list-style: none;
}

.plan-days li {
  border-bottom: 1px solid var(--mbc-line);
}

.plan-days__row {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr) auto;
  gap: var(--mbc-space-md);
  align-items: center;
  min-height: 44px;
  font-size: var(--mbc-size-table);
}

.plan-days__title {
  display: block;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
}

.plan-days__empty {
  margin: 0;
  padding: var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  color: var(--mbc-text-2);
  background: var(--mbc-surface-subtle);
  font-size: var(--mbc-size-table);
}
</style>
