<script setup lang="ts">
import { computed, ref } from "vue";

import { useAdminAuthStore } from "@/core/auth/auth_store";
import { supportedLocales, useI18n } from "@/core/i18n/i18n";
import { type AdminThemePreference, useAdminTheme } from "@/core/theme/use_admin_theme";
import { useAdminTableDensity } from "@/core/ui/use_admin_table_density";

const emit = defineEmits<{ changePassword: []; logout: [] }>();

const authStore = useAdminAuthStore();
const { locale, setLocale, t } = useI18n();
const { preference, setPreference } = useAdminTheme();
const { isCompact, setDensity } = useAdminTableDensity();

const name = computed(() => authStore.user?.name ?? "");
const initial = computed(() => name.value.slice(0, 1).toUpperCase());
const role = computed(() => (authStore.user?.role ? t(authStore.user.role) : ""));
// Each language is named in itself, so a reader can find theirs.
const currentLanguage = computed(
  () => supportedLocales.find((option) => option.value === locale.value)?.title ?? ""
);

const themeOptions: Array<{ icon: string; titleKey: string; value: AdminThemePreference }> = [
  { value: "light", titleKey: "theme.light", icon: "mdi-weather-sunny" },
  { value: "dark", titleKey: "theme.dark", icon: "mdi-weather-night" },
  { value: "system", titleKey: "theme.system", icon: "mdi-theme-light-dark" }
];

// The menu stays open while settings change; it closes for what leaves it.
const open = ref(false);

function leave(action: "changePassword" | "logout") {
  open.value = false;
  if (action === "changePassword") emit("changePassword");
  else emit("logout");
}

</script>

<template>
  <v-menu v-model="open" location="bottom end" :close-on-content-click="false">
    <template #activator="{ props }">
      <button
        v-bind="props"
        type="button"
        class="admin-account__button"
        :aria-label="t('shell.account').replace('{name}', name)"
      >
        <span class="admin-account__avatar" aria-hidden="true">{{ initial }}</span>
      </button>
    </template>

    <v-card class="admin-account" min-width="272">
      <div class="admin-account__who">
        <span class="admin-account__avatar admin-account__avatar--large" aria-hidden="true">{{ initial }}</span>
        <div class="admin-account__names">
          <div class="admin-account__name">{{ name }}</div>
          <div v-if="role" class="admin-account__role">{{ role }}</div>
        </div>
      </div>

      <div class="admin-account__row">
        <span id="admin-account-theme">{{ t("theme.toggle") }}</span>
        <div class="admin-account__theme" role="radiogroup" aria-labelledby="admin-account-theme">
          <button
            v-for="option in themeOptions"
            :key="option.value"
            type="button"
            role="radio"
            class="admin-account__theme-option"
            :aria-checked="preference === option.value ? 'true' : 'false'"
            :aria-label="t(option.titleKey)"
            :title="t(option.titleKey)"
            @click="setPreference(option.value)"
          >
            <v-icon :icon="option.icon" size="16" />
          </button>
        </div>
      </div>

      <v-list density="compact" class="admin-account__list">
        <v-menu submenu location="start">
          <template #activator="{ props }">
            <v-list-item v-bind="props" prepend-icon="mdi-translate" :title="t('shell.language')">
              <template #append>
                <span class="admin-account__value">{{ currentLanguage }}</span>
                <v-icon icon="mdi-chevron-right" size="16" />
              </template>
            </v-list-item>
          </template>
          <v-list density="compact" min-width="168">
            <v-list-item
              v-for="option in supportedLocales"
              :key="option.value"
              :title="option.title"
              :active="locale === option.value"
              :lang="option.value"
              @click="setLocale(option.value)"
            >
              <template v-if="locale === option.value" #append>
                <v-icon icon="mdi-check" size="16" />
              </template>
            </v-list-item>
          </v-list>
        </v-menu>
        <v-list-item
          prepend-icon="mdi-table-row-height"
          :title="t('shell.compactTables')"
          @click="setDensity(isCompact ? 'comfortable' : 'compact')"
        >
          <template #append>
            <v-switch
              :model-value="isCompact"
              color="primary"
              density="compact"
              hide-details
              inset
              :aria-label="t('shell.compactTables')"
              @click.stop
              @update:model-value="setDensity($event ? 'compact' : 'comfortable')"
            />
          </template>
        </v-list-item>
        <v-divider class="my-1" />
        <v-list-item prepend-icon="mdi-lock-reset" :title="t('auth.changePassword')" @click="leave('changePassword')" />
        <v-list-item prepend-icon="mdi-logout" :title="t('auth.logout')" @click="leave('logout')" />
      </v-list>
    </v-card>
  </v-menu>
</template>

<style scoped>
.admin-account__button {
  display: inline-flex;
  width: 36px;
  height: 36px;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--mbc-radius-full);
  background: none;
  cursor: pointer;
}

.admin-account__avatar {
  display: inline-flex;
  width: 28px;
  height: 28px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  border-radius: var(--mbc-radius-full);
  background: var(--mbc-accent-soft);
  color: var(--mbc-accent);
  font-size: var(--mbc-size-caption);
  font-weight: 600;
}

.admin-account__avatar--large {
  width: 36px;
  height: 36px;
  font-size: var(--mbc-size-body);
}

.admin-account__who {
  display: flex;
  align-items: center;
  gap: var(--mbc-space-md);
  padding: var(--mbc-space-md) var(--mbc-space-md) var(--mbc-space-sm);
}

.admin-account__names {
  min-width: 0;
}

.admin-account__name {
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.admin-account__role,
.admin-account__value {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
}

.admin-account__value {
  margin-inline-end: var(--mbc-space-xs);
}

.admin-account__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-md);
  padding: var(--mbc-space-sm) var(--mbc-space-md);
  font-size: var(--mbc-size-table);
}

.admin-account__theme {
  display: inline-flex;
  padding: 2px;
  border: 1px solid var(--mbc-line);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}

.admin-account__theme-option {
  display: inline-flex;
  width: 32px;
  height: 26px;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--mbc-radius-sm);
  background: none;
  color: var(--mbc-text-2);
  cursor: pointer;
}

.admin-account__theme-option[aria-checked="true"] {
  background: var(--mbc-surface);
  box-shadow: 0 0 0 1px var(--mbc-line);
  color: var(--mbc-text);
}

.admin-account__list :deep(.v-switch .v-switch__track) {
  background: color-mix(in srgb, var(--mbc-line-strong) 55%, var(--mbc-surface));
  opacity: 1;
}

.admin-account__list :deep(.v-selection-control--dirty .v-switch__track) {
  background: var(--mbc-accent);
}

.admin-account__list {
  padding: 0 var(--mbc-space-xs) var(--mbc-space-xs);
  background: transparent;
}

@media (hover: hover) {
  .admin-account__button:hover {
    background: color-mix(in srgb, var(--mbc-text) 6%, transparent);
  }
}
</style>
