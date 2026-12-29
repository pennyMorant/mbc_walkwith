<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    title: string;
    closeLabel: string;
    subtitle?: string;
    closeDisabled?: boolean;
  }>(),
  {
    subtitle: "",
    closeDisabled: false
  }
);

defineEmits<{ close: [] }>();

const closeButtonDisabled = computed(() => props.closeDisabled ?? false);
</script>

<template>
  <header class="admin-dialog-header">
    <div class="admin-dialog-header__copy">
      <h2 class="admin-dialog-header__title">{{ title }}</h2>
      <div v-if="subtitle" class="admin-dialog-header__subtitle">
        {{ subtitle }}
      </div>
    </div>

    <v-btn
      class="admin-dialog-header__close"
      icon="mdi-close"
      variant="text"
      size="small"
      :aria-label="closeLabel"
      :title="closeLabel"
      :disabled="closeButtonDisabled"
      @click="$emit('close')"
    />
  </header>
</template>

<style scoped>
/* A dialog opens on its title: no icon tile, the close button at the end. */
.admin-dialog-header {
  display: grid;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: var(--mbc-space-md);
  padding: 24px 24px 0;
}

.admin-dialog-header__copy {
  min-width: 0;
}

.admin-dialog-header__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  line-height: 26px;
  overflow-wrap: anywhere;
}

.admin-dialog-header__subtitle {
  margin-top: 2px;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  overflow-wrap: anywhere;
}

.admin-dialog-header__close {
  margin: -4px -8px 0 0;
}

@media (max-width: 420px) {
  .admin-dialog-header {
    padding: 20px 20px 0;
  }
}
</style>
