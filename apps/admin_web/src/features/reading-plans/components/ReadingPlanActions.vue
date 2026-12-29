<script setup lang="ts">
import type { ReadingPlan, ReadingPlanStatus } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";

/** The foot of the plan editor: how long the plan is, and the next step. */
defineProps<{
  plan: ReadingPlan | null;
  dayCount: number;
  errorMessage: string;
  canManage: boolean;
  ready: boolean;
  saving: boolean;
}>();
const emit = defineEmits<{
  save: [];
  publish: [];
  changeStatus: [status: ReadingPlanStatus];
}>();

const { t } = useI18n();
</script>

<template>
  <div class="plan-actions">
    <v-alert v-if="errorMessage" type="error" variant="tonal" class="mb-3">
      {{ errorMessage }}
    </v-alert>
    <p v-if="canManage && plan?.status === 'published'" class="plan-actions__note mb-2">
      {{ t("readingPlans.pauseToEdit") }}
    </p>
    <div class="d-flex align-center flex-wrap ga-2">
      <span class="plan-actions__note">
        {{ t("readingPlans.totalDays").replace("{count}", String(dayCount)) }}
      </span>
      <v-btn
        v-if="canManage && plan && plan.status !== 'archived'"
        variant="text"
        :disabled="saving"
        @click="emit('changeStatus', 'archived')"
      >
        {{ t("Archive") }}
      </v-btn>
      <v-spacer />
      <template v-if="canManage">
        <v-btn
          v-if="plan?.status === 'archived'"
          color="primary"
          :loading="saving"
          @click="emit('changeStatus', 'draft')"
        >
          {{ t("action.returnDraft") }}
        </v-btn>
        <v-btn
          v-else-if="plan?.status === 'published'"
          variant="outlined"
          :loading="saving"
          @click="emit('changeStatus', 'paused')"
        >
          {{ t("readingPlans.pause") }}
        </v-btn>
        <template v-else>
          <v-btn variant="outlined" :disabled="!ready || saving" @click="emit('save')">
            {{ plan?.status === "paused" ? t("Save changes") : t("action.saveDraft") }}
          </v-btn>
          <v-btn
            color="primary"
            :disabled="!ready"
            :loading="saving"
            @click="emit('publish')"
          >
            {{ t("Publish") }}
          </v-btn>
        </template>
      </template>
    </div>
  </div>
</template>

<style scoped>
.plan-actions {
  padding-top: var(--mbc-space-lg);
}

.plan-actions__note {
  margin: 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}
</style>
