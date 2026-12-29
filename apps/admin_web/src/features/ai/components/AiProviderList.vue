<script setup lang="ts">
import type { AiProviderConfig } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { aiProviderTone } from "../ai_management_presenters";

defineProps<{
  providers: AiProviderConfig[];
  selectedProviderId: string;
  canManage: boolean;
}>();

defineEmits<{ select: [id: string]; create: [] }>();

const { t } = useI18n();
</script>

<template>
  <v-card class="ai-provider-list">
    <AdminPanelHeader class="px-4 pt-4 pb-4" :title="t('ai.providers')">
      <template v-if="canManage" #actions>
        <v-btn
          class="ai-provider-list__add"
          icon="mdi-plus"
          size="small"
          variant="text"
          :aria-label="t('ai.addProvider')"
          :title="t('ai.addProvider')"
          @click="$emit('create')"
        />
      </template>
    </AdminPanelHeader>

    <ul v-if="providers.length > 0" class="ai-provider-list__rows">
      <li v-for="provider in providers" :key="provider.id">
        <button
          type="button"
          class="ai-provider-row"
          :class="{ 'ai-provider-row--active': provider.id === selectedProviderId }"
          :aria-pressed="provider.id === selectedProviderId"
          @click="$emit('select', provider.id)"
        >
          <span class="ai-provider-row__main">
            <span class="ai-provider-row__name">{{ provider.label }}</span>
            <span class="ai-provider-row__meta">{{ provider.type }} · {{ provider.defaultModel }}</span>
          </span>
          <AdminStatusBadge
            :label="provider.enabled ? t('common.enabled') : t('common.disabled')"
            :tone="aiProviderTone(provider.enabled)"
          />
        </button>
      </li>
    </ul>
    <p v-else class="ai-provider-list__empty">{{ t("ai.notConfigured") }}</p>
  </v-card>
</template>

<style scoped>
/* A quiet 32 px add button, so the title row keeps the editor's height. */
.ai-provider-list__add {
  --v-btn-height: 32px;
  width: 32px;
  height: 32px;
  color: var(--mbc-text-2);
}

/* One hairline row per provider; the chosen one is tinted. */
.ai-provider-list__rows {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--mbc-line);
}

.ai-provider-list__rows li + li {
  border-top: 1px solid var(--mbc-line);
}

.ai-provider-row {
  display: flex;
  width: 100%;
  min-height: 48px;
  align-items: center;
  gap: var(--mbc-space-md);
  padding: var(--mbc-space-sm) var(--mbc-space-lg);
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--mbc-duration-fast) var(--mbc-ease-standard);
}

@media (hover: hover) {
  .ai-provider-row:hover {
    background: var(--mbc-surface-hover);
  }
}

.ai-provider-row:focus-visible {
  outline: 2px solid var(--mbc-accent);
  outline-offset: -2px;
}

.ai-provider-row--active,
.ai-provider-row--active:hover {
  background: var(--mbc-accent-soft);
}

.ai-provider-row__main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
}

.ai-provider-row__name {
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  font-weight: 500;
}

.ai-provider-row__meta,
.ai-provider-list__empty {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  overflow-wrap: anywhere;
}

.ai-provider-list__empty {
  margin: 0;
  padding: var(--mbc-space-lg);
  border-top: 1px solid var(--mbc-line);
}
</style>
