<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";

/** The number a new co-worker reads to the owner, who compares it. */
defineProps<{ code: string }>();

const { t } = useI18n();
</script>

<template>
  <div class="registration-code">
    <div class="registration-code__label">{{ t("auth.registrationCode") }}</div>
    <div class="registration-code__value">{{ code }}</div>
  </div>
</template>

<style scoped>
.registration-code {
  padding: var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-background);
  text-align: center;
}

.registration-code__label {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
}

.registration-code__value {
  font-size: var(--mbc-size-title);
  font-weight: 600;
  letter-spacing: 0.15em;
  font-variant-numeric: tabular-nums;
}
</style>
