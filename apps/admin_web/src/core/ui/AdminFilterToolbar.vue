<script setup lang="ts">
const props = withDefaults(defineProps<{ activeCount?: number }>(), {
  activeCount: 0
});

defineEmits<{ apply: [] }>();
</script>

<template>
  <div class="admin-filter-toolbar">
    <div
      v-if="$slots.heading || props.activeCount > 0"
      class="admin-filter-toolbar__heading d-flex align-center flex-wrap ga-2"
      :class="{ 'admin-filter-toolbar__heading--badge-only': !$slots.heading }"
    >
      <slot name="heading" />
      <v-chip
        v-if="props.activeCount > 0"
        size="x-small"
        color="primary"
        variant="tonal"
        class="admin-tabular font-weight-semibold"
      >
        {{ props.activeCount }}
      </v-chip>
    </div>
    <v-form
      class="admin-filter-toolbar__controls"
      @submit.prevent="$emit('apply')"
    >
      <slot />
      <div v-if="$slots.actions" class="admin-filter-toolbar__actions">
        <slot name="actions" />
      </div>
      <div v-if="$slots.meta" class="admin-filter-toolbar__meta">
        <slot name="meta" />
      </div>
    </v-form>
  </div>
</template>

<style scoped>
.admin-filter-toolbar {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 16px;
}

.admin-filter-toolbar__heading {
  min-width: 0;
}

.admin-filter-toolbar__controls {
  display: flex;
  width: 100%;
  min-width: 0;
  flex-direction: column;
  gap: 8px;
}

.admin-filter-toolbar__controls :deep(.admin-filter-control) {
  width: 100%;
  min-width: 0;
}

.admin-filter-toolbar__actions {
  width: 100%;
  flex: 0 0 auto;
}

.admin-filter-toolbar__meta {
  display: flex;
  width: 100%;
  min-width: 0;
  align-items: center;
}

.admin-filter-toolbar__actions > :deep(.v-btn) {
  width: 100%;
}

@media (min-width: 600px) {
  .admin-filter-toolbar__controls {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
  }

  .admin-filter-toolbar__controls :deep(.admin-filter-control) {
    flex: 1 1 180px;
  }

  .admin-filter-toolbar__actions,
  .admin-filter-toolbar__actions > :deep(.v-btn),
  .admin-filter-toolbar__meta {
    width: auto;
  }
}

@media (min-width: 1280px) {
  .admin-filter-toolbar {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }

  .admin-filter-toolbar__heading {
    flex: 1 1 260px;
  }

  .admin-filter-toolbar__heading--badge-only {
    flex: 0 0 auto;
  }

  .admin-filter-toolbar__controls {
    width: auto;
    flex: 0 1 auto;
    flex-wrap: nowrap;
  }

  .admin-filter-toolbar__controls :deep(.admin-filter-control) {
    width: 180px;
    flex: 0 1 180px;
  }

  .admin-filter-toolbar__meta {
    margin-inline-start: auto;
  }
}
</style>
