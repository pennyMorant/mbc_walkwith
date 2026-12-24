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
  <header class="admin-page-header">
    <div class="admin-page-header__copy">
      <h1 ref="titleElement" class="admin-page-header__title">{{ title }}</h1>
      <p v-if="subtitle" class="admin-page-header__subtitle">
        {{ subtitle }}
      </p>
    </div>
    <div v-if="$slots.actions" class="admin-page-header__actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
.admin-page-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--admin-border-subtle);
}

.admin-page-header__copy {
  min-width: 0;
}

.admin-page-header__title {
  margin: 0;
  font-size: clamp(22px, 2.2vw, 28px);
  line-height: 1.2;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.admin-page-header__subtitle {
  max-width: 820px;
  margin: 6px 0 0;
  color: rgb(var(--v-theme-on-surface-variant));
  line-height: 1.55;
}

.admin-page-header__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
}

@media (max-width: 600px) {
  .admin-page-header {
    align-items: flex-start;
    flex-direction: column;
    gap: 14px;
    padding-bottom: 14px;
  }

  .admin-page-header__subtitle {
    font-size: 14px;
  }

  .admin-page-header__actions {
    width: 100%;
    justify-content: flex-start;
  }
}
</style>
