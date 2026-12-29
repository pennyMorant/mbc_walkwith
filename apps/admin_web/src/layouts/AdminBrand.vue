<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import { useChurchName } from "@/core/query/use_church_name";

// The sidebar's first row: the mark, then the name and "Admin Console"
// unless the sidebar is a rail.
defineProps<{ rail: boolean }>();
const { t } = useI18n();
const churchName = useChurchName();
</script>

<template>
  <div class="admin-brand" :class="{ 'admin-brand--rail': rail }">
    <div class="admin-brand__mark" aria-hidden="true">
      <v-icon icon="mdi-church" size="18" />
    </div>
    <div v-if="!rail" class="admin-brand__copy">
      <div class="admin-brand__name" translate="no">{{ churchName }}</div>
      <div class="admin-brand__console">{{ t("app.console") }}</div>
    </div>
  </div>
</template>

<style scoped>
.admin-brand {
  display: flex;
  height: var(--mbc-toolbar-height);
  align-items: center;
  gap: 10px;
  padding: 0 var(--mbc-space-lg);
}

.admin-brand--rail {
  justify-content: center;
  padding: 0;
}

.admin-brand__mark {
  display: flex;
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  align-items: center;
  justify-content: center;
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-accent);
  color: var(--mbc-on-accent);
}

.admin-brand__copy {
  min-width: 0;
  line-height: 18px;
}

.admin-brand__name {
  overflow: hidden;
  font-size: var(--mbc-size-table);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.admin-brand__console {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
}
</style>
