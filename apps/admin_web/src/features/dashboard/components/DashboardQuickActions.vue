<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminSection from "@/core/ui/AdminSection.vue";

// Shortcuts read as rows between hairlines, like the system status above
// them: icon, name and a chevron. The page's filled primary action is the
// header's, so these do not compete with it or with each other.
export type DashboardQuickAction = { titleKey: string; icon: string; path: string };
defineProps<{ actions: DashboardQuickAction[] }>();
defineEmits<{ open: [path: string] }>();
const { t } = useI18n();
</script>

<template>
  <AdminSection :title="t('dashboard.quickActions')">
    <div class="dashboard-actions">
      <button
        v-for="action in actions"
        :key="action.path"
        type="button"
        class="dashboard-action"
        @click="$emit('open', action.path)"
      >
        <v-icon :icon="action.icon" size="18" class="dashboard-action__icon" />
        <span class="dashboard-action__title">{{ t(action.titleKey) }}</span>
        <v-icon icon="mdi-chevron-right" size="18" class="dashboard-action__chevron" />
      </button>
    </div>
  </AdminSection>
</template>

<style scoped>
.dashboard-actions {
  border-block: 1px solid var(--mbc-line);
}

.dashboard-action {
  display: flex;
  width: 100%;
  min-height: 44px;
  align-items: center;
  gap: var(--mbc-space-md);
  padding-inline: var(--mbc-space-xs);
  border: 0;
  border-top: 1px solid var(--mbc-line);
  color: inherit;
  background: transparent;
  font: inherit;
  text-align: start;
  cursor: pointer;
  transition: background-color var(--mbc-duration-fast) var(--mbc-ease-standard);
}

.dashboard-action:first-child {
  border-top: 0;
}

.dashboard-action:focus-visible {
  outline: 2px solid var(--mbc-accent);
  outline-offset: -2px;
}

.dashboard-action__icon {
  color: var(--mbc-text-2);
}

.dashboard-action__title {
  flex: 1 1 auto;
  min-width: 0;
}

.dashboard-action__chevron {
  color: var(--mbc-text-3);
}

@media (hover: hover) {
  .dashboard-action:hover {
    background: var(--mbc-surface-hover);
  }

  .dashboard-action:hover .dashboard-action__chevron {
    color: var(--mbc-text-2);
  }
}
</style>
