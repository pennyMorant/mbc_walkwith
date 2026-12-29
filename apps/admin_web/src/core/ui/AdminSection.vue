<script setup lang="ts">
withDefaults(
  defineProps<{
    description?: string;
    /** The heading level in the page outline; a page's sections are h2. */
    level?: 2 | 3;
    title: string;
  }>(),
  { description: "", level: 2 }
);
</script>

<template>
  <section class="admin-section">
    <header class="admin-section__header">
      <div class="admin-section__copy">
        <component :is="`h${level}`" class="admin-section__title">{{ title }}</component>
        <p v-if="description" class="admin-section__description">{{ description }}</p>
      </div>
      <div v-if="$slots.actions" class="admin-section__actions">
        <slot name="actions" />
      </div>
    </header>
    <slot />
  </section>
</template>

<style scoped>
/* A titled part of a page. It has no border of its own; sections are kept
   apart by space (docs/web_design_system.md §4). */
.admin-section + .admin-section {
  margin-top: var(--mbc-space-2xl);
}

.admin-section__header {
  display: flex;
  min-width: 0;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--mbc-space-lg);
  margin-bottom: var(--mbc-space-md);
}

.admin-section__copy {
  min-width: 0;
}

.admin-section__title {
  margin: 0;
  font-size: var(--mbc-size-section);
  line-height: var(--mbc-leading-section);
  font-weight: var(--mbc-weight-section);
}

.admin-section__description {
  margin: 2px 0 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
}

.admin-section__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: var(--mbc-space-sm);
}

@media (max-width: 600px) {
  .admin-section__header {
    align-items: stretch;
    flex-direction: column;
  }
}
</style>
