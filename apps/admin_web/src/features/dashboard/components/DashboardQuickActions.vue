<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminSection from "@/core/ui/AdminSection.vue";

// One quiet style for every action: the page's filled primary action is the
// header's, so these do not compete with it or with each other.
export type DashboardQuickAction = { titleKey: string; icon: string; path: string };
defineProps<{ actions: DashboardQuickAction[] }>();
defineEmits<{ open: [path: string] }>();
const { t } = useI18n();
</script>

<template>
  <AdminSection :title="t('dashboard.quickActions')">
    <div class="dashboard-actions">
      <v-btn
        v-for="action in actions"
        :key="action.path"
        class="dashboard-action"
        variant="outlined"
        :prepend-icon="action.icon"
        @click="$emit('open', action.path)"
      >
        {{ t(action.titleKey) }}
      </v-btn>
    </div>
  </AdminSection>
</template>

<style scoped>
.dashboard-actions { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: var(--mbc-space-sm); }
.dashboard-action { justify-content: flex-start; }
.dashboard-action :deep(.v-btn__prepend) { color: var(--mbc-text-2); }
</style>
