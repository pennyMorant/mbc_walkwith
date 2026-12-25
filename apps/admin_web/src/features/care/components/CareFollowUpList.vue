<script setup lang="ts">
import type { CareFollowUp } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import {
  careFollowUpStatusLabel,
  careFollowUpStatusTone
} from "../care_presenters";

defineProps<{
  followUps: CareFollowUp[];
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
}>();
defineEmits<{ retry: [] }>();

const { t } = useI18n();
</script>

<template>
  <div class="mt-4">
    <AdminRefreshAlert
      :message="refreshErrorMessage"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    />
    <AdminDataState
      :pending="pending"
      :error-message="errorMessage"
      :empty="followUps.length === 0"
      :empty-title="t('No follow-ups recorded.')"
      empty-icon="mdi-calendar-check-outline"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <ul class="care-follow-ups">
        <li v-for="followUp in followUps" :key="followUp.id" class="care-follow-ups__row">
          <div class="care-follow-ups__head">
            <span class="font-weight-medium">{{ followUp.authorName || t("Admin") }}</span>
            <AdminStatusBadge
              :label="careFollowUpStatusLabel(t, followUp.status)"
              :tone="careFollowUpStatusTone(followUp.status)"
            />
          </div>
          <p class="care-follow-ups__note">{{ followUp.note }}</p>
        </li>
      </ul>
    </AdminDataState>
  </div>
</template>

<style scoped>
.care-follow-ups {
  margin: 0;
  padding: 0;
  list-style: none;
}

.care-follow-ups__row {
  padding-block: var(--mbc-space-md);
  border-top: 1px solid var(--mbc-line);
}

.care-follow-ups__row:first-child {
  border-top: 0;
}

.care-follow-ups__head {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-md);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
}

.care-follow-ups__note {
  margin: var(--mbc-space-xs) 0 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
