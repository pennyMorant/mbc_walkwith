<script setup lang="ts">
import type { AiBudgetPolicy } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";

const budget = defineModel<AiBudgetPolicy>({ required: true });
defineProps<{
  canManage: boolean;
  commandBusy: boolean;
  pending: boolean;
  errorMessage: string;
}>();
defineEmits<{ save: [] }>();

const { t } = useI18n();
</script>

<template>
  <v-card class="ai-budget-panel">
    <AdminPanelHeader :title="t('ai.tokenLimits')" :subtitle="t('ai.tokenLimitsHelp')" />

    <v-alert
      v-if="errorMessage"
      type="error"
      variant="tonal"
      class="mt-4"
    >
      {{ errorMessage }}
    </v-alert>
    <div class="ai-budget-panel__fields">
      <v-text-field
        v-model.number="budget.dailyTokenLimit"
        type="number"
        min="0"
        clearable
        :label="t('ai.dailyTokenLimit')"
        :disabled="!canManage"
      />
      <v-text-field
        v-model.number="budget.monthlyTokenLimit"
        type="number"
        min="0"
        clearable
        :label="t('ai.monthlyTokenLimit')"
        :disabled="!canManage"
      />
    </div>

    <div class="ai-budget-panel__actions">
      <v-btn
        color="primary"
        :loading="pending"
        :disabled="!canManage || commandBusy"
        @click="$emit('save')"
      >
        {{ t("common.save") }}
      </v-btn>
    </div>
  </v-card>
</template>

<style scoped>
.ai-budget-panel {
  max-width: 920px;
  padding: var(--mbc-space-lg);
}

/* The two limits side by side on a wide screen. */
.ai-budget-panel__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 var(--mbc-space-md);
  margin-top: var(--mbc-space-xl);
}

.ai-budget-panel__actions {
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 599px) {
  .ai-budget-panel__fields {
    grid-template-columns: minmax(0, 1fr);
  }

  .ai-budget-panel__actions :deep(.v-btn) {
    width: 100%;
  }
}
</style>
