<script setup lang="ts">
import { ref } from "vue";

import { usePageHeaderVisibility } from "./use_page_header_visibility";

defineProps<{
  subtitle?: string;
  title: string;
}>();

const titleElement = ref<HTMLElement | null>(null);
usePageHeaderVisibility(titleElement);
</script>

<template>
  <header class="admin-page-header" :class="{ 'admin-page-header--tabbed': $slots.tabs }">
    <div class="admin-page-header__row">
      <div class="admin-page-header__copy">
        <h1 ref="titleElement" class="admin-page-header__title">{{ title }}</h1>
        <p v-if="subtitle" class="admin-page-header__subtitle">
          {{ subtitle }}
        </p>
      </div>
      <div v-if="$slots.actions" class="admin-page-header__actions">
        <slot name="actions" />
      </div>
    </div>
    <div v-if="$slots.tabs" class="admin-page-header__tabs">
      <slot name="tabs" />
    </div>
  </header>
</template>

<style scoped>
.admin-page-header {
  padding-bottom: var(--mbc-space-sm);
}

.admin-page-header--tabbed {
  padding-bottom: 0;
}

.admin-page-header__row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--mbc-space-xl);
}

.admin-page-header__copy {
  min-width: 0;
}

.admin-page-header__title {
  margin: 0;
  font-size: var(--mbc-size-title);
  line-height: var(--mbc-leading-title);
  font-weight: var(--mbc-weight-title);
  letter-spacing: -0.01em;
}

.admin-page-header__subtitle {
  max-width: 720px;
  margin: var(--mbc-space-xs) 0 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-body);
  line-height: var(--mbc-leading-body);
}

.admin-page-header__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--mbc-space-sm);
}

/* Tabs sit on the header's hairline, under the title. */
.admin-page-header__tabs {
  margin-top: var(--mbc-space-lg);
  border-bottom: 1px solid var(--mbc-line);
}

@media (max-width: 600px) {
  .admin-page-header__row {
    flex-direction: column;
    gap: var(--mbc-space-md);
  }

  .admin-page-header__actions {
    width: 100%;
    justify-content: flex-start;
  }
}
</style>
