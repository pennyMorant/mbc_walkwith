<script setup lang="ts">
import AdminRetryAlert from "./AdminRetryAlert.vue";

withDefaults(
  defineProps<{
    pending: boolean;
    errorMessage: string;
    empty: boolean;
    emptyTitle: string;
    emptyIcon?: string;
    retryLabel?: string;
  }>(),
  {
    emptyIcon: "mdi-database-off-outline",
    retryLabel: ""
  }
);

defineEmits<{ retry: [] }>();
</script>

<template>
  <div
    v-if="pending"
    class="admin-data-state__pending"
    aria-busy="true"
    role="status"
  >
    <div class="admin-data-state__skeleton" aria-hidden="true">
      <div class="admin-skeleton-bar admin-data-state__skeleton-line admin-data-state__skeleton-line--title" />
      <div class="admin-skeleton-bar admin-data-state__skeleton-line" />
      <div class="admin-skeleton-bar admin-data-state__skeleton-line admin-data-state__skeleton-line--short" />
    </div>
    <v-progress-circular
      class="admin-data-state__spinner"
      indeterminate
      color="primary"
      size="24"
      width="2.5"
    />
  </div>
  <AdminRetryAlert
    v-else-if="errorMessage && retryLabel"
    class="admin-data-state__alert ma-4"
    :message="errorMessage"
    :retry-label="retryLabel"
    @retry="$emit('retry')"
  />
  <v-alert
    v-else-if="errorMessage"
    type="error"
    variant="tonal"
    class="admin-data-state__alert ma-4"
  >
    {{ errorMessage }}
  </v-alert>
  <v-empty-state
    v-else-if="empty"
    :icon="emptyIcon"
    :title="emptyTitle"
    class="admin-data-state__empty py-10 px-4"
  />
  <slot v-else />
</template>

<style scoped>
.admin-data-state__pending {
  position: relative;
  display: grid;
  min-height: 132px;
  padding: 20px;
  align-content: center;
  gap: 12px;
}

.admin-data-state__skeleton {
  display: grid;
  gap: 10px;
}

.admin-data-state__skeleton-line {
  height: 14px;
  width: 100%;
}

.admin-data-state__skeleton-line--title {
  height: 18px;
  width: 38%;
}

.admin-data-state__skeleton-line--short {
  width: 68%;
}

.admin-data-state__spinner {
  position: absolute;
  top: 18px;
  right: 18px;
  opacity: 0;
  animation: admin-spinner-delay 180ms ease 180ms forwards;
}

@keyframes admin-spinner-delay {
  to {
    opacity: 1;
  }
}

.admin-data-state__alert {
  min-width: 0;
}

.admin-data-state__empty {
  min-height: 180px;
}

@media (max-width: 600px) {
  .admin-data-state__pending {
    min-height: 112px;
    padding: 16px;
  }

  .admin-data-state__empty {
    min-height: 150px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .admin-data-state__spinner {
    animation: none;
    opacity: 1;
  }
}
</style>
