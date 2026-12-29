<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";

// Where the open page sits, in the top strip: "Group › Page".
defineProps<{ group: string | null; page: string }>();
const { t } = useI18n();
</script>

<template>
  <nav class="admin-location" :aria-label="t('shell.location')">
    <template v-if="group">
      <span class="admin-location__group">{{ group }}</span>
      <v-icon icon="mdi-chevron-right" size="16" class="admin-location__separator" />
    </template>
    <span class="admin-location__page" aria-current="page">{{ page }}</span>
  </nav>
</template>

<style scoped>
.admin-location {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  align-items: center;
  gap: var(--mbc-space-xs);
  margin-inline-start: var(--mbc-space-xs);
  font-size: var(--mbc-size-table);
}

.admin-location__group,
.admin-location__separator {
  color: var(--mbc-text-3);
}

.admin-location__page {
  overflow: hidden;
  color: var(--mbc-text);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
