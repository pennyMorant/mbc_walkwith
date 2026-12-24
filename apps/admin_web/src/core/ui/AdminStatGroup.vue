<script setup lang="ts">
export type AdminStatItem = {
  id: string;
  label: string;
  value: number | string;
  /** Marks a figure that needs attention; other figures stay neutral. */
  tone?: "error" | "info" | "primary" | "secondary" | "success" | "warning" | undefined;
  /** A route the figure opens, when the number has a page behind it. */
  to?: string | undefined;
  /** The value is words, not a figure ("Not set"): body size in text-2. */
  quiet?: boolean | undefined;
};

defineProps<{ items: AdminStatItem[] }>();

const attention = (item: AdminStatItem) => item.tone === "error" || item.tone === "warning";
</script>

<template>
  <div class="admin-stat-group">
    <component
      :is="item.to ? 'router-link' : 'div'"
      v-for="item in items"
      :key="item.id"
      :to="item.to"
      class="admin-stat"
      :class="{ 'admin-stat--link': item.to }"
    >
      <div class="admin-stat__label">
        <span
          v-if="attention(item)"
          class="admin-stat__dot"
          :class="`admin-stat__dot--${item.tone}`"
          aria-hidden="true"
        />
        {{ item.label }}
      </div>
      <div class="admin-stat__value" :class="{ 'admin-stat__value--quiet': item.quiet }">
        {{ item.value }}
      </div>
    </component>
  </div>
</template>

<style scoped>
/* Figures in one bordered row divided by hairlines; the hairlines are the
   1 px gaps over the line colour, so a wrapped row never leaves a hole. */
.admin-stat-group {
  display: flex;
  flex-wrap: wrap;
  gap: 1px;
  overflow: hidden;
  border: 1px solid var(--mbc-line);
  border-radius: var(--mbc-radius-lg);
  background: var(--mbc-line);
}

.admin-stat {
  display: block;
  min-width: 0;
  flex: 1 1 150px;
  padding: var(--mbc-space-lg) var(--mbc-space-xl);
  background: var(--mbc-surface);
  color: inherit;
  text-decoration: none;
  transition: background-color var(--mbc-duration-fast) var(--mbc-ease-standard);
}

.admin-stat__label {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  font-weight: 500;
}

/* The value has the cell's full width, so an amount such as $175.00 is not
   broken mid-number. */
.admin-stat__value {
  margin-top: var(--mbc-space-xs);
  overflow-wrap: break-word;
  font-size: var(--mbc-size-stat);
  line-height: var(--mbc-leading-stat);
  font-weight: var(--mbc-weight-stat);
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
}

/* Words in a figure's place sit on the figure's baseline, at body size. */
.admin-stat__value--quiet {
  display: flex;
  min-height: var(--mbc-leading-stat);
  align-items: flex-end;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-body);
  line-height: var(--mbc-leading-body);
  font-weight: 500;
  letter-spacing: 0;
}

.admin-stat__dot {
  width: 6px;
  height: 6px;
  flex: 0 0 6px;
  border-radius: var(--mbc-radius-full);
}

.admin-stat__dot--warning { background: var(--mbc-warning); }
.admin-stat__dot--error { background: var(--mbc-danger); }

@media (hover: hover) {
  .admin-stat--link:hover {
    background: var(--mbc-surface-hover);
  }
}

/* Phones: two columns, so a row of totals reads at a glance. */
@media (max-width: 599px) {
  .admin-stat {
    flex-basis: 40%;
    padding: var(--mbc-space-md) var(--mbc-space-lg);
  }

  .admin-stat__value {
    font-size: 20px;
    line-height: 28px;
  }
}
</style>
