<script setup lang="ts">
type AdminMetricItem = {
  icon: string;
  id: string;
  label: string;
  tone?: "error" | "info" | "primary" | "secondary" | "success" | "warning";
  value: number | string;
  /** A route the card opens, when the number has a page behind it. */
  to?: string | undefined;
};

defineProps<{ items: AdminMetricItem[] }>();
</script>

<template>
  <div class="admin-metric-grid">
    <v-card
      v-for="item in items"
      :key="item.id"
      class="admin-metric-card"
      :to="item.to"
    >
      <div class="admin-metric-card__copy">
        <div class="admin-metric-card__label">{{ item.label }}</div>
        <div class="admin-metric-card__value">{{ item.value }}</div>
      </div>
      <div
        :class="[
          'admin-metric-card__icon',
          `admin-metric-card__icon--${item.tone ?? 'primary'}`
        ]"
      >
        <v-icon :icon="item.icon" size="22" />
      </div>
    </v-card>
  </div>
</template>

<style scoped>
.admin-metric-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 12px;
  margin-top: 20px;
}

/* The label shares its row with the icon; the value has the card's full
 * width below them, so an amount such as $175.00 is not broken mid-number. */
.admin-metric-card {
  display: grid;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas: "label icon" "value value";
  align-items: center;
  column-gap: 12px;
  padding: 20px;
}

@media (hover: hover) {
  .admin-metric-card:hover {
    border-color: var(--admin-border-hover);
  }
}

.admin-metric-card__copy { display: contents; }
.admin-metric-card__label { grid-area: label; min-width: 0; color: rgb(var(--v-theme-on-surface-variant)); font-size: 13px; font-weight: 600; }
.admin-metric-card__value { grid-area: value; min-width: 0; margin-top: 6px; overflow-wrap: break-word; font-size: 28px; line-height: 1.1; font-weight: 800; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.admin-metric-card__icon { grid-area: icon; display: flex; width: 42px; height: 42px; flex: 0 0 42px; align-items: center; justify-content: center; border-radius: 12px; color: rgb(var(--v-theme-primary)); background: color-mix(in srgb, rgb(var(--v-theme-primary)) 12%, transparent); }
.admin-metric-card__icon--secondary { color: rgb(var(--v-theme-secondary)); background: color-mix(in srgb, rgb(var(--v-theme-secondary)) 12%, transparent); }
.admin-metric-card__icon--info { color: rgb(var(--v-theme-info)); background: color-mix(in srgb, rgb(var(--v-theme-info)) 12%, transparent); }
.admin-metric-card__icon--warning { color: rgb(var(--v-theme-warning)); background: color-mix(in srgb, rgb(var(--v-theme-warning)) 14%, transparent); }
.admin-metric-card__icon--success { color: rgb(var(--v-theme-success)); background: color-mix(in srgb, rgb(var(--v-theme-success)) 12%, transparent); }
.admin-metric-card__icon--error { color: rgb(var(--v-theme-error)); background: color-mix(in srgb, rgb(var(--v-theme-error)) 12%, transparent); }

/* Phones: two compact columns, so a row of totals reads at a glance instead
 * of a stack of full-width cards. */
@media (max-width: 599px) {
  .admin-metric-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .admin-metric-card { padding: 14px; }
  .admin-metric-card__label { font-size: 12px; }
  .admin-metric-card__value { margin-top: 4px; font-size: 20px; }
  .admin-metric-card__icon { display: none; }
}
</style>
