<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";

// One quiet style for every tile: the page's filled primary action is the
// header's, so the tiles do not compete with it or with each other.
export type DashboardQuickAction = { titleKey: string; icon: string; path: string };
defineProps<{ actions: DashboardQuickAction[] }>();
defineEmits<{ open: [path: string] }>();
const { t } = useI18n();
</script>

<template>
  <v-card class="dashboard-panel pa-5">
    <div class="section-heading">{{ t("dashboard.quickActions") }}</div>
    <div class="dashboard-actions mt-4">
      <button v-for="action in actions" :key="action.path" type="button" class="dashboard-action" @click="$emit('open', action.path)">
        <v-icon :icon="action.icon" size="22" class="dashboard-action__icon" /><span>{{ t(action.titleKey) }}</span>
      </button>
    </div>
  </v-card>
</template>

<style scoped>
.dashboard-panel { border: 1px solid rgba(var(--v-theme-on-surface), 0.07); }
.dashboard-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.dashboard-action { display: flex; min-height: 84px; flex-direction: column; align-items: center; justify-content: center; gap: 8px; border: 1px solid var(--admin-border-subtle); border-radius: 14px; color: rgb(var(--v-theme-on-surface)); background: transparent; font: inherit; font-weight: 600; cursor: pointer; }
.dashboard-action__icon { color: rgb(var(--v-theme-on-surface-variant)); }
.dashboard-action:hover { background: rgba(var(--v-theme-on-surface), 0.04); }
.dashboard-action:focus-visible { outline: 2px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
</style>
