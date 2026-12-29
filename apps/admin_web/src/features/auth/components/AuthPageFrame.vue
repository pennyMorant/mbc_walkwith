<script setup lang="ts">
import { computed } from "vue";

import { supportedLocales, useI18n } from "@/core/i18n/i18n";
import { useChurchName } from "@/core/query/use_church_name";

/** The page around the sign-in and register forms: language, brand, card. */
defineProps<{ title: string; body: string }>();

const { locale, setLocale, t } = useI18n();
const churchName = useChurchName();
// Each language is named in itself, so a reader can find theirs.
const currentLanguage = computed(
  () => supportedLocales.find((option) => option.value === locale.value)?.title ?? ""
);
</script>

<template>
  <v-app>
    <v-main class="login-main">
      <div class="login-top">
        <v-menu location="bottom end">
          <template #activator="{ props }">
            <v-btn
              v-bind="props"
              variant="text"
              size="small"
              prepend-icon="mdi-translate"
              append-icon="mdi-chevron-down"
              :aria-label="t('Change language')"
            >
              {{ currentLanguage }}
            </v-btn>
          </template>
          <v-list density="compact" min-width="168">
            <v-list-item
              v-for="option in supportedLocales"
              :key="option.value"
              :title="option.title"
              :active="locale === option.value"
              :lang="option.value"
              @click="setLocale(option.value)"
            />
          </v-list>
        </v-menu>
      </div>

      <div class="login-shell">
        <div class="login-brand">
          <div class="login-brand__mark" aria-hidden="true">
            <v-icon icon="mdi-church" size="20" />
          </div>
          <div>
            <div class="login-brand__name" translate="no">{{ churchName }}</div>
            <div class="login-brand__console">{{ t("auth.subtitle") }}</div>
          </div>
        </div>

        <v-card class="login-card">
          <h1 class="login-card__title">{{ title }}</h1>
          <p class="login-card__body">{{ body }}</p>

          <slot />
        </v-card>
      </div>
    </v-main>
  </v-app>
</template>

<style scoped>
.login-main {
  background: var(--mbc-background);
}

.login-top {
  position: absolute;
  top: var(--mbc-space-md);
  right: var(--mbc-space-lg);
}

.login-shell {
  display: grid;
  min-height: 100vh;
  min-height: 100dvh;
  align-content: center;
  justify-items: center;
  gap: var(--mbc-space-xl);
  padding: var(--mbc-space-3xl) var(--mbc-space-xl);
}

.login-brand {
  display: flex;
  align-items: center;
  gap: var(--mbc-space-md);
}

.login-brand__mark {
  display: flex;
  width: 36px;
  height: 36px;
  align-items: center;
  justify-content: center;
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-accent);
  color: var(--mbc-on-accent);
}

.login-brand__name {
  font-weight: 600;
}

.login-brand__console {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
}

.v-card.login-card {
  width: min(100%, 400px);
  padding: var(--mbc-space-2xl);
}

.login-card__title {
  margin: 0;
  font-size: 20px;
  line-height: 28px;
  font-weight: 600;
}

.login-card__body {
  margin: var(--mbc-space-xs) 0 0;
  color: var(--mbc-text-2);
}

@media (max-width: 420px) {
  .login-shell {
    align-content: start;
    padding: 72px var(--mbc-space-lg) var(--mbc-space-lg);
  }

  .v-card.login-card {
    padding: var(--mbc-space-xl);
  }
}

</style>
