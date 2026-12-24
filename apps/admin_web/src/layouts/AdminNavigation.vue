<script setup lang="ts">
import { ref } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import type { AdminNavigationGroup, AdminNavigationItem } from "@/core/navigation/admin_navigation";

const props = defineProps<{
  /** The groups this user may open, already filtered by permission. */
  groups: AdminNavigationGroup[];
  /** The item whose page is open. */
  activeItem: AdminNavigationItem | null;
  /** Icons only: the sidebar is collapsed to its rail. */
  rail: boolean;
}>();
const emit = defineEmits<{ navigate: [] }>();
const { t } = useI18n();

// Folded groups are remembered on this browser; the group of the open page
// always shows, so the current item is never hidden. Until someone folds or
// opens a group, only System is folded: it is opened least.
const storageKey = "mbc_admin_nav_folded";
const foldedAtFirst = ["system"];
const folded = ref<Set<string>>(readFolded());

function readFolded(): Set<string> {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    return new Set(
      Array.isArray(saved) ? saved.filter((id) => typeof id === "string") : foldedAtFirst
    );
  } catch {
    return new Set(foldedAtFirst);
  }
}

function holdsActive(group: AdminNavigationGroup) {
  return props.activeItem !== null && group.items.includes(props.activeItem);
}

function isOpen(group: AdminNavigationGroup) {
  return props.rail || holdsActive(group) || !folded.value.has(group.id);
}

// The open page's group cannot fold, so pressing it changes nothing, now or
// on the next page.
function toggle(group: AdminNavigationGroup) {
  if (holdsActive(group)) return;
  const next = new Set(folded.value);
  if (next.has(group.id)) next.delete(group.id);
  else next.add(group.id);
  folded.value = next;
  try {
    localStorage.setItem(storageKey, JSON.stringify([...next]));
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}
</script>

<template>
  <nav class="admin-nav" :class="{ 'admin-nav--rail': rail }" :aria-label="t('shell.navigation')">
    <section v-for="group in groups" :key="group.id" class="admin-nav__group">
      <button
        v-if="group.titleKey && !rail"
        type="button"
        class="admin-nav__label"
        :aria-expanded="isOpen(group) ? 'true' : 'false'"
        :aria-controls="`admin-nav-${group.id}`"
        :aria-disabled="holdsActive(group) ? 'true' : undefined"
        @click="toggle(group)"
      >
        <span>{{ t(group.titleKey) }}</span>
        <v-icon
          v-if="!holdsActive(group)"
          class="admin-nav__chevron"
          :class="{ 'admin-nav__chevron--open': isOpen(group) }"
          icon="mdi-chevron-down"
          size="16"
        />
      </button>
      <ul v-show="isOpen(group)" :id="`admin-nav-${group.id}`" class="admin-nav__list">
        <li v-for="item in group.items" :key="item.value">
          <router-link
            :to="item.value"
            class="admin-nav__item"
            :class="{ 'admin-nav__item--active': item === activeItem }"
            :aria-current="item === activeItem ? 'page' : undefined"
            :title="rail ? t(item.titleKey) : undefined"
            @click="emit('navigate')"
          >
            <v-icon :icon="item.icon" size="18" class="admin-nav__icon" />
            <span v-if="!rail" class="admin-nav__text">{{ t(item.titleKey) }}</span>
          </router-link>
        </li>
      </ul>
    </section>
  </nav>
</template>

<style scoped>
.admin-nav {
  display: grid;
  gap: var(--mbc-space-md);
  padding: var(--mbc-space-xs) var(--mbc-space-md) var(--mbc-space-xl);
}

.admin-nav--rail {
  gap: var(--mbc-space-md);
  padding-inline: var(--mbc-space-sm);
}

.admin-nav__label {
  display: flex;
  width: 100%;
  height: 28px;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--mbc-space-sm);
  border: 0;
  border-radius: var(--mbc-radius-sm);
  background: none;
  color: var(--mbc-text-3);
  font: inherit;
  font-size: var(--mbc-size-caption);
  font-weight: 500;
  cursor: pointer;
}

.admin-nav__label[aria-disabled="true"] {
  cursor: default;
}

.admin-nav__chevron {
  color: var(--mbc-text-3);
  transform: rotate(-90deg);
  transition:
    transform var(--mbc-duration-fast) var(--mbc-ease-standard),
    opacity var(--mbc-duration-fast) var(--mbc-ease-standard);
}

/* An open group's chevron waits for the pointer or the keyboard; a folded
   group keeps it, so the fold stays visible. */
.admin-nav__chevron--open {
  opacity: 0;
  transform: none;
}

.admin-nav__label:focus-visible .admin-nav__chevron {
  opacity: 1;
}

.admin-nav__list {
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.admin-nav__item {
  display: flex;
  height: 34px;
  align-items: center;
  gap: 10px;
  padding: 0 var(--mbc-space-sm);
  border-radius: var(--mbc-radius-md);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
  font-weight: 500;
  text-decoration: none;
  transition: background-color var(--mbc-duration-fast) var(--mbc-ease-standard);
}

.admin-nav--rail .admin-nav__item {
  justify-content: center;
  padding: 0;
}

.admin-nav__text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.admin-nav__item--active {
  background: var(--mbc-surface);
  box-shadow: 0 0 0 1px var(--mbc-line);
  color: var(--mbc-text);
}

.admin-nav__item--active .admin-nav__icon {
  color: var(--mbc-accent);
}

@media (hover: hover) {
  /* With a pointer the rows are 32, so every group shows at 900 high. */
  .admin-nav__item {
    height: 32px;
  }

  .admin-nav__label:hover {
    color: var(--mbc-text-2);
  }

  .admin-nav__label:hover .admin-nav__chevron {
    opacity: 1;
  }

  .admin-nav__item:not(.admin-nav__item--active):hover {
    background: color-mix(in srgb, var(--mbc-text) 6%, transparent);
    color: var(--mbc-text);
  }
}
/* Touch screens have no hover: the chevron stays. */
@media (hover: none) {
  .admin-nav__chevron--open {
    opacity: 1;
  }
}
</style>
