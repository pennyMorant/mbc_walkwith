<script setup lang="ts">
defineProps<{
  subtitle?: string;
  title: string;
}>();
</script>

<template>
  <header class="admin-panel-header">
    <div class="admin-panel-header__copy">
      <h2 class="admin-panel-header__title">{{ title }}</h2>
      <div v-if="subtitle" class="admin-panel-header__subtitle">
        {{ subtitle }}
      </div>
    </div>
    <div v-if="$slots.actions" class="admin-panel-header__actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
/* The actions sit at the end of the title row and wrap under the title only
   when they do not fit, so a small icon action stays beside it on a phone. */
.admin-panel-header {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-sm) var(--mbc-space-lg);
}

.admin-panel-header__copy {
  min-width: 0;
  flex: 1 1 200px;
}

.admin-panel-header__title {
  margin: 0;
  font-size: var(--mbc-size-section);
  line-height: var(--mbc-leading-section);
  font-weight: var(--mbc-weight-section);
}

.admin-panel-header__subtitle {
  margin-top: 2px;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
}

.admin-panel-header__actions {
  display: flex;
  min-width: 0;
  flex: 0 1 auto;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--mbc-space-sm);
  margin-inline-start: auto;
}

@media (max-width: 600px) {
  .admin-panel-header__actions {
    justify-content: flex-start;
  }
}
</style>
