<script setup lang="ts">
import type { AppSetting } from "@mbc/api-contracts";

import AdminStatusBadge, { type AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

defineProps<{
  groups: Array<{ category: string; items: AppSetting[] }>;
  categoryTitle: (category: string) => string;
  categoryDescription: (category: string) => string;
  settingTitle: (setting: AppSetting) => string;
  settingDescription: (setting: AppSetting) => string;
  settingPreview: (setting: AppSetting) => string;
  settingPreviewTone: (setting: AppSetting) => AdminStatusTone | null;
  editLabel: string;
  disabled: boolean;
}>();

defineEmits<{ open: [setting: AppSetting] }>();
</script>

<template>
  <div class="settings-groups">
    <v-card v-for="group in groups" :key="group.category" class="settings-group">
      <div class="settings-group__head">
        <h2 class="settings-group__title">{{ categoryTitle(group.category) }}</h2>
        <p v-if="categoryDescription(group.category)" class="settings-group__description">
          {{ categoryDescription(group.category) }}
        </p>
      </div>

      <ul class="settings-group__rows">
        <li v-for="setting in group.items" :key="setting.key">
          <button
            type="button"
            class="settings-row"
            :disabled="disabled"
            :title="editLabel"
            @click="$emit('open', setting)"
          >
            <span class="settings-row__main">
              <span class="settings-row__title">{{ settingTitle(setting) }}</span>
              <span class="settings-row__description">{{ settingDescription(setting) }}</span>
            </span>
            <AdminStatusBadge
              v-if="settingPreviewTone(setting)"
              class="settings-row__value"
              :label="settingPreview(setting)"
              :tone="settingPreviewTone(setting) ?? 'neutral'"
            />
            <span v-else class="settings-row__value settings-row__text">
              {{ settingPreview(setting) }}
            </span>
            <v-icon class="settings-row__chevron" icon="mdi-chevron-right" size="16" aria-hidden="true" />
          </button>
        </li>
      </ul>
      <slot name="group-end" :category="group.category" />
    </v-card>
  </div>
</template>

<style scoped>
/* One group under another, each a card with its title row and one hairline
   row per setting; a row opens the setting's editor. */
.settings-groups {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--mbc-space-lg);
}

.settings-group__head {
  padding: var(--mbc-space-lg) var(--mbc-space-lg) var(--mbc-space-md);
}

.settings-group__title {
  margin: 0;
  font-size: var(--mbc-size-section);
  line-height: var(--mbc-leading-section);
  font-weight: var(--mbc-weight-section);
}

.settings-group__description {
  margin: 2px 0 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.settings-group__rows {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--mbc-line);
}

.settings-group__rows li + li {
  border-top: 1px solid var(--mbc-line);
}

.settings-row {
  display: flex;
  width: 100%;
  min-height: 48px;
  align-items: center;
  gap: var(--mbc-space-md);
  padding: var(--mbc-space-sm) var(--mbc-space-md) var(--mbc-space-sm) var(--mbc-space-lg);
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--mbc-duration-fast) var(--mbc-ease-standard);
}

.settings-row:disabled {
  cursor: default;
  opacity: 0.6;
}

@media (hover: hover) {
  .settings-row:not(:disabled):hover {
    background: var(--mbc-surface-hover);
  }
}

.settings-row:focus-visible {
  outline: 2px solid var(--mbc-accent);
  outline-offset: -2px;
}

.settings-row__main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
}

.settings-row__title {
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  font-weight: 500;
}

.settings-row__description,
.settings-row__text {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.settings-row__description {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.settings-row__value {
  flex: none;
  max-width: 36%;
}

.settings-row__text {
  overflow: hidden;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.settings-row__chevron {
  flex: none;
  color: var(--mbc-text-3);
}
</style>
