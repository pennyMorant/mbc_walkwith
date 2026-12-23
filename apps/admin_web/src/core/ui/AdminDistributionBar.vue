<script setup lang="ts">
import { computed } from "vue";

export interface AdminDistributionSegment {
  id: string;
  label: string;
  count: number;
  tone: "primary" | "secondary" | "success" | "warning" | "error" | "info";
}

const props = defineProps<{
  segments: AdminDistributionSegment[];
  title?: string;
}>();

const total = computed(() =>
  props.segments.reduce((sum, item) => sum + Math.max(0, item.count), 0)
);

const normalized = computed(() =>
  props.segments.map((item) => {
    const safeCount = Math.max(0, item.count);
    const pct = total.value > 0 ? Math.round((safeCount / total.value) * 100) : 0;
    return { ...item, safeCount, pct };
  })
);
</script>

<template>
  <v-card v-if="total > 0" class="admin-distribution pa-4 mt-4">
    <div v-if="title" class="text-caption font-weight-semibold text-medium-emphasis mb-2">
      {{ title }}
    </div>
    <div class="admin-viz-stacked" role="img" :aria-label="title || 'Distribution'">
      <div
        v-for="segment in normalized"
        :key="segment.id"
        v-show="segment.safeCount > 0"
        class="admin-distribution__segment"
        :class="`admin-distribution__segment--${segment.tone}`"
        :style="{ width: `${Math.max(segment.pct, 2)}%` }"
      />
    </div>
    <div class="admin-distribution__legend mt-3" role="list">
      <div
        v-for="segment in normalized"
        :key="segment.id"
        class="admin-distribution__item"
        role="listitem"
      >
        <span
          class="admin-distribution__dot"
          :class="`admin-distribution__segment--${segment.tone}`"
          aria-hidden="true"
        />
        <span class="text-caption text-medium-emphasis">{{ segment.label }}</span>
        <span class="text-caption font-weight-bold admin-tabular">
          {{ segment.safeCount }} ({{ segment.pct }}%)
        </span>
      </div>
    </div>
  </v-card>
</template>

<style scoped>
.admin-distribution__segment {
  height: 100%;
  border-radius: 999px;
  transition: width 360ms var(--admin-ease-standard);
}

.admin-distribution__segment--primary { background: rgb(var(--v-theme-primary)); }
.admin-distribution__segment--secondary { background: rgb(var(--v-theme-secondary)); }
.admin-distribution__segment--success { background: rgb(var(--v-theme-success)); }
.admin-distribution__segment--warning { background: rgb(var(--v-theme-warning)); }
.admin-distribution__segment--error { background: rgb(var(--v-theme-error)); }
.admin-distribution__segment--info { background: rgb(var(--v-theme-info)); }

.admin-distribution__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
}

.admin-distribution__item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.admin-distribution__dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex: none;
}

@media (prefers-reduced-motion: reduce) {
  .admin-distribution__segment {
    transition: none;
  }
}
</style>
