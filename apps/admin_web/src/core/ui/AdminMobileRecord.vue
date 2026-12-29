<script setup lang="ts">
// `wrap` lets the detail lines run onto more lines instead of being cut
// short (a schedule or note the admin needs to read in full); titles still
// stay on one line.
defineProps<{ wrap?: boolean }>();
defineEmits<{ activate: [] }>();
</script>

<template>
  <button
    class="admin-mobile-record"
    :class="{
      'admin-mobile-record--wrap': wrap,
      'admin-mobile-record--trailing': $slots.trailing
    }"
    type="button"
    @click="$emit('activate')"
  >
    <span class="admin-mobile-record__main">
      <slot />
    </span>
    <span v-if="$slots.trailing" class="admin-mobile-record__trailing">
      <slot name="trailing" />
    </span>
    <span class="admin-mobile-record__chevron" aria-hidden="true">
      <v-icon icon="mdi-chevron-right" size="18" />
    </span>
  </button>
</template>

<style scoped>
.admin-mobile-record {
  display: grid;
  width: 100%;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 12px;
  border: 0;
  border-top: 1px solid var(--mbc-line);
  padding: 16px;
  color: inherit;
  background: transparent;
  text-align: left;
  font: inherit;
  cursor: pointer;
}

.admin-mobile-record:first-child {
  border-top: 0;
}

.admin-mobile-record:hover {
  background: var(--mbc-surface-hover);
}

.admin-mobile-record:active {
  background: var(--mbc-accent-soft);
}

.admin-mobile-record:focus-visible {
  outline: 2px solid var(--mbc-accent);
  outline-offset: -2px;
}

.admin-mobile-record__main,
.admin-mobile-record__trailing {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.admin-mobile-record__main :slotted(span),
.admin-mobile-record__trailing :slotted(span) {
  max-width: 100%;
  overflow: hidden;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.admin-mobile-record--wrap .admin-mobile-record__main :slotted(span) {
  overflow: visible;
  overflow-wrap: anywhere;
  white-space: normal;
}

.admin-mobile-record__main :slotted(strong) {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.admin-mobile-record__chevron {
  display: grid;
  width: 20px;
  place-items: center;
  color: var(--mbc-text-3);
}

/* Narrow phones: a record with a trailing column puts it under the main
   lines; one without keeps a single row, with no empty second row. */
@media (max-width: 420px) {
  .admin-mobile-record {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .admin-mobile-record--trailing .admin-mobile-record__trailing {
    grid-column: 1;
    grid-row: 2;
  }

  .admin-mobile-record--trailing .admin-mobile-record__chevron {
    grid-column: 2;
    grid-row: 1 / span 2;
  }
}
</style>
