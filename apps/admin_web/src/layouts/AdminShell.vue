<script setup lang="ts">
import { density } from "@mbc/ui-tokens";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useDisplay } from "vuetify";

import { logoutAdmin } from "@/core/api/auth";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import AdminCommandSearch from "@/core/navigation/AdminCommandSearch.vue";
import { adminNavigationGroups } from "@/core/navigation/admin_navigation";
import AdminThemeMenu from "@/core/theme/AdminThemeMenu.vue";
import AdminDensityToggle from "@/core/ui/AdminDensityToggle.vue";
import AdminToastHost from "@/core/ui/AdminToastHost.vue";
import { pageHeaderInView } from "@/core/ui/use_page_header_visibility";
import AdminPasswordDialog from "@/features/auth/components/AdminPasswordDialog.vue";

const router = useRouter();
const route = useRoute();
const authStore = useAdminAuthStore();
const { locale, localeOptions, setLocale, t } = useI18n();
const { mobile } = useDisplay();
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

const currentTitle = computed(() => {
  const active = visibleItems.value.find((item) => item.value === route.path);
  return active ? t(active.titleKey) : t("app.console");
});

// The page header says the title. On a phone the bar shows it again only once
// the header has scrolled under the bar; on wider screens the navigation keeps
// the current page highlighted, so the bar holds search, tools and the account.
const barTitleVisible = computed(() => mobile.value && !pageHeaderInView.value);

watch(
  mobile,
  (isMobile) => {
    navigationDrawer.value = !isMobile;
  },
  { immediate: true }
);

async function navigateTo(path: string) {
  await router.push(path);
  if (mobile.value) {
    navigationDrawer.value = false;
  }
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
  <v-app>
    <v-navigation-drawer
      v-model="navigationDrawer"
      class="admin-shell-drawer"
      color="surface"
      :permanent="!mobile"
      :temporary="mobile"
      :rail="!mobile && rail"
      :rail-width="density.navRailWidth"
      :width="mobile ? 300 : density.navWidth"
    >
      <div
        class="admin-brand d-flex align-center ga-3"
        :class="rail && !mobile ? 'justify-center px-2 py-5' : 'pa-5'"
      >
        <div class="admin-brand__mark d-flex align-center justify-center">
          <v-icon icon="mdi-church" size="24" />
        </div>
        <div v-if="mobile || !rail" class="admin-brand__copy">
          <div class="text-subtitle-1 font-weight-bold text-truncate">{{ t("app.brand") }}</div>
          <div class="text-caption text-medium-emphasis text-truncate">
            {{ t("app.console") }}
          </div>
        </div>
      </div>
      <div v-if="mobile" class="px-4 pb-4">
        <AdminCommandSearch
          fluid
          :items="visibleItems"
          @navigate="navigateTo"
        />
      </div>
      <div class="admin-navigation px-3 pb-5">
        <section v-for="group in visibleGroups" :key="group.id" class="admin-navigation__group">
          <div
            v-if="group.titleKey && (mobile || !rail)"
            class="admin-navigation__label px-3 mb-1"
          >
            {{ t(group.titleKey) }}
          </div>
          <v-list nav density="compact" class="pa-0">
            <v-list-item
              v-for="item in group.items"
              :key="item.value"
              :title="t(item.titleKey)"
              :prepend-icon="item.icon"
              :active="route.path === item.value"
              color="primary"
              class="admin-navigation__item"
              rounded="lg"
              @click="navigateTo(item.value)"
            />
          </v-list>
        </section>
      </div>
    </v-navigation-drawer>

    <v-app-bar class="admin-app-bar" flat :height="density.toolbarHeight">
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
          class="ml-1"
          :aria-label="rail ? t('nav.expandRail') : t('nav.collapseRail')"
          :title="rail ? t('nav.expandRail') : t('nav.collapseRail')"
          @click="toggleRail"
        />
      </template>
      <v-app-bar-title
        v-if="mobile"
        class="admin-app-bar__title font-weight-bold text-truncate"
        :class="{ 'admin-app-bar__title--visible': barTitleVisible }"
        :aria-hidden="!barTitleVisible"
      >
        {{ currentTitle }}
      </v-app-bar-title>
      <AdminCommandSearch
        v-if="!mobile"
        class="ml-2"
        :items="visibleItems"
        @navigate="navigateTo"
      />
      <v-spacer v-if="!mobile" />
      <template #append>
        <div class="d-flex align-center ga-1 ga-sm-2 pr-1 pr-sm-3">
          <AdminDensityToggle class="d-none d-md-inline-flex" />
          <AdminThemeMenu />
          <v-menu location="bottom end">
            <template #activator="{ props }">
              <v-btn
                v-bind="props"
                icon="mdi-translate"
                variant="tonal"
                color="primary"
                size="small"
                :aria-label="t('Change language')"
                :title="t('Change language')"
              />
            </template>
            <v-list density="compact" min-width="156">
              <v-list-item
                v-for="option in localeOptions"
                :key="option.value"
                :title="option.title"
                :active="locale === option.value"
                color="primary"
                @click="setLocale(option.value)"
              />
            </v-list>
          </v-menu>
          <v-menu location="bottom end">
            <template #activator="{ props }">
              <v-btn v-bind="props" variant="text" class="admin-account-button px-2">
                <v-avatar color="primary" size="32">
                  <span class="text-body-2 font-weight-bold">{{ authStore.user?.name?.slice(0, 1) }}</span>
                </v-avatar>
                <div class="text-left d-none d-md-block ml-2">
                  <div class="text-body-2 font-weight-bold">{{ authStore.user?.name }}</div>
                  <div class="text-caption text-medium-emphasis">{{ authStore.user?.role ? t(authStore.user.role) : "" }}</div>
                </div>
                <v-icon icon="mdi-chevron-down" size="18" class="ml-1" />
              </v-btn>
            </template>
            <v-list density="compact" min-width="220">
              <v-list-item prepend-icon="mdi-lock-reset" :title="t('auth.changePassword')" @click="passwordDialog = true" />
              <v-divider class="my-1" />
              <v-list-item prepend-icon="mdi-logout" :title="t('auth.logout')" @click="logout" />
            </v-list>
          </v-menu>
        </div>
      </template>
    </v-app-bar>

    <v-main class="admin-main">
      <v-container fluid class="admin-shell__content pa-3 pa-sm-6 pa-lg-8">
        <slot />
      </v-container>
    </v-main>

    <AdminPasswordDialog
      v-model="passwordDialog"
      @changed="handlePasswordChanged"
    />
    <AdminToastHost />
  </v-app>
</template>

<style scoped>
.admin-brand {
  min-height: 82px;
  border-bottom: 1px solid var(--admin-border-subtle);
}
.admin-brand__copy { min-width: 0; }
.admin-brand__mark {
  width: 42px;
  height: 42px;
  flex: 0 0 42px;
  border-radius: 14px;
  color: rgb(var(--v-theme-on-primary-container));
  background: rgb(var(--v-theme-primary-container));
}
.admin-navigation { padding-top: 16px; }
.admin-navigation__group + .admin-navigation__group { margin-top: 16px; }
.admin-navigation__label {
  color: rgba(var(--v-theme-on-surface), 0.56);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
}
.admin-navigation__item { min-height: 40px; margin-block: 2px; }
.admin-navigation__item.v-list-item--active {
  color: rgb(var(--v-theme-on-primary-container));
  background: color-mix(in srgb, rgb(var(--v-theme-primary-container)) 76%, transparent);
  font-weight: 700;
}
.admin-app-bar {
  background: var(--admin-surface-glass);
  border-bottom: 1px solid var(--admin-border-subtle);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
/* Hidden titles are also visibility: hidden. At opacity 0 alone some
   compositing paths (full-page captures, some phones) still paint a faint
   copy behind the page's own title. Visibility switches after the fade out
   and at once on the fade in. */
.admin-app-bar__title {
  opacity: 0;
  visibility: hidden;
  transition: opacity 150ms var(--admin-ease-standard), visibility 0s linear 150ms;
}
.admin-app-bar__title--visible {
  opacity: 1;
  visibility: visible;
  transition: opacity 150ms var(--admin-ease-standard), visibility 0s;
}
.admin-main { background: rgb(var(--v-theme-background)); }
.admin-shell__content { width: 100%; max-width: 1680px; margin-inline: auto; }
.admin-account-button { height: 44px; }
@media (max-width: 600px) { .admin-brand { min-height: 74px; } }
@media (prefers-reduced-motion: reduce) { .admin-app-bar__title { transition: none; } }
</style>
