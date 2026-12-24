<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { lifePostReadinessTone } from "../life_post_presenters";

defineProps<{
  ready: boolean;
  checks: Array<{ label: string; detail: string; ok: boolean }>;
}>();

const { t } = useI18n();
</script>

<template>
  <AdminSection
    class="mb-6"
    :level="3"
    :title="t('Publish checklist')"
    :description="t('Review required fields before sending content to the app.')"
  >
    <template #actions>
      <AdminStatusBadge
        :label="ready ? t('Ready to publish') : t('Incomplete')"
        :tone="lifePostReadinessTone(ready)"
      />
    </template>
    <ul class="life-publish-checklist">
      <li v-for="check in checks" :key="check.label" class="life-publish-checklist__row">
        <v-icon
          class="life-publish-checklist__icon"
          size="18"
          :color="check.ok ? 'success' : 'warning'"
          :icon="check.ok ? 'mdi-check-circle-outline' : 'mdi-alert-circle-outline'"
        />
        <div>
          <div class="life-publish-checklist__label">{{ check.label }}</div>
          <div class="life-publish-checklist__detail">{{ check.detail }}</div>
        </div>
      </li>
    </ul>
  </AdminSection>
</template>

<style scoped>
.life-publish-checklist {
  display: grid;
  gap: var(--mbc-space-md);
  margin: 0;
  padding: 0;
  list-style: none;
}

.life-publish-checklist__row {
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr);
  gap: var(--mbc-space-md);
  align-items: start;
}

.life-publish-checklist__icon {
  margin-top: 1px;
}

.life-publish-checklist__label {
  font-size: var(--mbc-size-table);
  font-weight: 500;
  line-height: var(--mbc-leading-table);
}

.life-publish-checklist__detail {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}
</style>
