<script setup lang="ts">
import { density } from "@mbc/ui-tokens";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useDisplay } from "vuetify";

import { logoutAdmin } from "@/core/api/auth";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import AdminCommandPalette from "@/core/navigation/AdminCommandPalette.vue";
import AdminCommandSearch from "@/core/navigation/AdminCommandSearch.vue";
import { adminNavigationGroups } from "@/core/navigation/admin_navigation";
import AdminToastHost from "@/core/ui/AdminToastHost.vue";
import { pageHeaderInView } from "@/core/ui/use_page_header_visibility";
import AdminPasswordDialog from "@/features/auth/components/AdminPasswordDialog.vue";

import AdminAccountMenu from "./AdminAccountMenu.vue";
import AdminNavigation from "./AdminNavigation.vue";

const router = useRouter();
const route = useRoute();
const authStore = useAdminAuthStore();
const { t } = useI18n();
// Below 1024 the sidebar becomes a drawer behind the menu button
// (docs/web_design_system.md §3).
const { width } = useDisplay();
const mobile = computed(() => width.value < 1024);
const navigationDrawer = ref(false);
const passwordDialog = ref(false);
const railStorageKey = "mbc_admin_rail";
const rail = ref(readRailPreference());

function readRailPreference(): boolean {
  try {
    return localStorage.getItem(railStorageKey) === "1";
  } catch {
    return false;
  }
}

function toggleRail() {
  rail.value = !rail.value;
  try {
    localStorage.setItem(railStorageKey, rail.value ? "1" : "0");
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

const visibleGroups = computed(() =>
  adminNavigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => authStore.can(item.permission))
    }))
    .filter((group) => group.items.length > 0)
);

const visibleItems = computed(() => visibleGroups.value.flatMap((group) => group.items));

// The open page's item: its own path, or the longest path the route sits under.
const activeItem = computed(() => {
  const path = route.path;
  const exact = visibleItems.value.find((item) => item.value === path);
  if (exact) return exact;
  return (
    visibleItems.value
      .filter((item) => item.value !== "/" && path.startsWith(`${item.value}/`))
      .sort((a, b) => b.value.length - a.value.length)[0] ?? null
  );
});

const activeGroup = computed(
  () => visibleGroups.value.find((group) => activeItem.value && group.items.includes(activeItem.value)) ?? null
);

const currentTitle = computed(() =>
  activeItem.value ? t(activeItem.value.titleKey) : t("app.console")
);

// The page header says the title. On a phone the bar shows it again only once
// the header has scrolled under the bar; on wider screens the bar says where
// the page sits (group › page) and holds search and the account.
const barTitleVisible = computed(() => mobile.value && !pageHeaderInView.value);

watch(
  mobile,
  (isMobile) => {
    navigationDrawer.value = !isMobile;
  },
  { immediate: true }
);

function closeDrawerOnPhone() {
  if (mobile.value) {
    navigationDrawer.value = false;
  }
}

async function navigateTo(path: string) {
  await router.push(path);
  closeDrawerOnPhone();
}

async function logout() {
  try {
    await logoutAdmin(null);
  } catch {
    // Local session clearing must still happen if the server session is already gone.
  }
  authStore.clearSession();
  await router.replace("/login");
}

async function handlePasswordChanged() {
  authStore.clearSession();
  await router.replace("/login");
}
</script>

<template>
  <v-app class="admin-app">
    <a class="admin-skip-link" href="#admin-main">{{ t("shell.skipToContent") }}</a>

    <v-navigation-drawer
      v-model="navigationDrawer"
      class="admin-shell-drawer"
      color="background"
      floating
      :permanent="!mobile"
      :temporary="mobile"
      :rail="!mobile && rail"
      :rail-width="density.navRailWidth"
      :width="mobile ? 300 : density.navWidth"
    >
      <div class="admin-brand" :class="{ 'admin-brand--rail': rail && !mobile }">
        <div class="admin-brand__mark" aria-hidden="true">
          <v-icon icon="mdi-church" size="18" />
        </div>
        <div v-if="mobile || !rail" class="admin-brand__copy">
          <div class="admin-brand__name">{{ t("app.brand") }}</div>
          <div class="admin-brand__console">{{ t("app.console") }}</div>
        </div>
      </div>
      <div v-if="mobile" class="px-4 pb-4">
        <AdminCommandSearch :items="visibleItems" @navigate="navigateTo" />
      </div>
      <AdminNavigation
        :groups="visibleGroups"
        :active-item="activeItem"
        :rail="!mobile && rail"
        @navigate="closeDrawerOnPhone"
      />
    </v-navigation-drawer>

    <v-app-bar class="admin-app-bar" color="background" flat :height="density.toolbarHeight">
      <template #prepend>
        <v-app-bar-nav-icon
          v-if="mobile"
          :aria-label="t('Open navigation')"
          @click="navigationDrawer = !navigationDrawer"
        />
        <v-btn
          v-else
          :icon="rail ? 'mdi-dock-left' : 'mdi-menu-open'"
          variant="text"
          size="small"
          :aria-label="rail ? t('nav.expandRail') : t('nav.collapseRail')"
          :title="rail ? t('nav.expandRail') : t('nav.collapseRail')"
          @click="toggleRail"
        />
      </template>
      <v-app-bar-title
        v-if="mobile"
        class="admin-app-bar__title text-truncate"
        :class="{ 'admin-app-bar__title--visible': barTitleVisible }"
        :aria-hidden="!barTitleVisible"
      >
        {{ currentTitle }}
      </v-app-bar-title>
      <nav v-else class="admin-location" :aria-label="t('shell.location')">
        <template v-if="activeGroup?.titleKey">
          <span class="admin-location__group">{{ t(activeGroup.titleKey) }}</span>
          <v-icon icon="mdi-chevron-right" size="16" class="admin-location__separator" />
        </template>
        <span class="admin-location__page" aria-current="page">{{ currentTitle }}</span>
      </nav>
      <template #append>
        <div class="admin-app-bar__end">
          <AdminCommandPalette v-if="!mobile" :items="visibleItems" @navigate="navigateTo" />
          <AdminAccountMenu @change-password="passwordDialog = true" @logout="logout" />
        </div>
      </template>
    </v-app-bar>

    <v-main id="admin-main" class="admin-main" tabindex="-1">
      <div class="admin-panel">
        <v-container fluid class="admin-shell__content">
          <slot />
        </v-container>
      </div>
    </v-main>

    <AdminPasswordDialog
      v-model="passwordDialog"
      @changed="handlePasswordChanged"
    />
    <AdminToastHost />
  </v-app>
</template>

<style scoped>
.admin-shell-drawer :deep(.v-navigation-drawer__content) {
  scrollbar-width: thin;
  scrollbar-color: var(--mbc-line) transparent;
}

.admin-brand {
  display: flex;
  height: var(--mbc-toolbar-height);
  align-items: center;
  gap: 10px;
  padding: 0 var(--mbc-space-lg);
}

.admin-brand--rail {
  justify-content: center;
  padding: 0;
}

.admin-brand__mark {
  display: flex;
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  align-items: center;
  justify-content: center;
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-accent);
  color: var(--mbc-on-accent);
}

.admin-brand__copy {
  min-width: 0;
  line-height: 18px;
}

.admin-brand__name {
  overflow: hidden;
  font-size: var(--mbc-size-table);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.admin-brand__console {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
}

.admin-app-bar__end {
  display: flex;
  align-items: center;
  gap: var(--mbc-space-sm);
  padding-inline-end: var(--mbc-space-md);
}

.admin-location {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  align-items: center;
  gap: var(--mbc-space-xs);
  margin-inline-start: var(--mbc-space-xs);
  font-size: var(--mbc-size-table);
}

.admin-location__group,
.admin-location__separator {
  color: var(--mbc-text-3);
}

.admin-location__page {
  overflow: hidden;
  color: var(--mbc-text);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* At opacity 0 alone some paths still paint a faint title behind the page's
   own; visibility switches after the fade out and at once on the fade in. */
.admin-app-bar__title { font-size: var(--mbc-size-section); font-weight: 600; opacity: 0; visibility: hidden; transition: opacity 150ms var(--mbc-ease-standard), visibility 0s linear 150ms; }
.admin-app-bar__title--visible { opacity: 1; visibility: visible; transition: opacity 150ms var(--mbc-ease-standard), visibility 0s; }

.admin-main {
  background: var(--mbc-background);
}

.admin-main:focus {
  outline: none;
}

/* The page sits in one white panel inset from the window; on a phone the
   panel is the whole page. */
.admin-panel {
  min-height: calc(100dvh - var(--mbc-toolbar-height) - var(--mbc-panel-inset));
  margin: 0 var(--mbc-panel-inset) var(--mbc-panel-inset) 0;
  border: 1px solid var(--mbc-line);
  border-radius: var(--mbc-radius-lg);
  background: var(--mbc-surface);
}

.admin-shell__content {
  width: 100%;
  max-width: 1440px;
  margin-inline: auto;
  padding: var(--mbc-page-padding);
}

@media (max-width: 1023px) {
  .admin-panel {
    min-height: calc(100dvh - var(--mbc-toolbar-height));
    margin: 0;
    border-width: 1px 0 0;
    border-radius: 0;
  }
}

@media (max-width: 599px) {
  .admin-shell__content {
    padding: var(--mbc-page-padding-phone);
  }
}

@media (prefers-reduced-motion: reduce) { .admin-app-bar__title { transition: none; } }
</style>
