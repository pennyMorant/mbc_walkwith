<script setup lang="ts">
export type AdminStatusTone = "accent" | "danger" | "info" | "neutral" | "success" | "warning";

withDefaults(defineProps<{ label: string; tone?: AdminStatusTone }>(), { tone: "neutral" });
</script>

<template>
  <span class="admin-status-badge" :class="`admin-status-badge--${tone}`">
    <span class="admin-status-badge__dot" aria-hidden="true" />
    {{ label }}
  </span>
</template>

<style scoped>
/* A dot and a localized label on the tone's soft colour. Presenters map a
   status to its tone; pages do not pick colours. */
.admin-status-badge {
  display: inline-flex;
  height: 22px;
  align-items: center;
  gap: 6px;
  padding: 0 var(--mbc-space-sm);
  border-radius: var(--mbc-radius-sm);
  background: var(--tone-soft);
  color: var(--tone);
  font-size: var(--mbc-size-caption);
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
}

.admin-status-badge__dot {
  width: 6px;
  height: 6px;
  flex: 0 0 6px;
  border-radius: var(--mbc-radius-full);
  background: currentColor;
}

.admin-status-badge--neutral { --tone: var(--mbc-text-2); --tone-soft: var(--mbc-surface-hover); }
.admin-status-badge--accent { --tone: var(--mbc-accent); --tone-soft: var(--mbc-accent-soft); }
.admin-status-badge--success { --tone: var(--mbc-success); --tone-soft: var(--mbc-success-soft); }
.admin-status-badge--warning { --tone: var(--mbc-warning); --tone-soft: var(--mbc-warning-soft); }
.admin-status-badge--danger { --tone: var(--mbc-danger); --tone-soft: var(--mbc-danger-soft); }
.admin-status-badge--info { --tone: var(--mbc-info); --tone-soft: var(--mbc-info-soft); }
</style>
