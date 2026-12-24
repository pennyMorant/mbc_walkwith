<script setup lang="ts">
import { useMutation } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { loginAdmin } from "@/core/api/auth";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { supportedLocales, useI18n } from "@/core/i18n/i18n";

const route = useRoute();
const router = useRouter();
const authStore = useAdminAuthStore();
const { locale, setLocale, t } = useI18n();
// Each language is named in itself, so a reader can find theirs.
const currentLanguage = computed(
  () => supportedLocales.find((option) => option.value === locale.value)?.title ?? ""
);

const email = ref("");
const password = ref("");
const emailTouched = ref(false);
const submitted = ref(false);
const passwordVisible = ref(false);

const normalizedEmail = computed(() => email.value.trim());
const emailValid = computed(() =>
  /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalizedEmail.value)
);
const canSubmit = computed(
  () => emailValid.value && password.value.length > 0
);
const redirectPath = computed(() => safeInternalRedirect(route.query.redirect));

const loginMutation = useMutation({
  mutationFn: () =>
    loginAdmin({
      email: normalizedEmail.value,
      password: password.value
    }),
  onSuccess: async (session) => {
    authStore.setSession(session);
    await router.replace(redirectPath.value);
  }
});

function safeInternalRedirect(value: unknown) {
  if (typeof value !== "string") {
    return "/";
  }
  return value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

// The button stays enabled: pressing it with a field missing says which.
function submit() {
  emailTouched.value = true;
  submitted.value = true;
  if (canSubmit.value && !loginMutation.isPending.value) {
    loginMutation.mutate();
  }
}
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
            <div class="login-brand__name">{{ t("app.brand") }}</div>
            <div class="login-brand__console">{{ t("auth.subtitle") }}</div>
          </div>
        </div>

        <v-card class="login-card">
          <h1 class="login-card__title">{{ t("auth.welcomeTitle") }}</h1>
          <p class="login-card__body">{{ t("auth.welcomeBody") }}</p>

          <v-form class="mt-6" @submit.prevent="submit">
            <v-text-field
              v-model="email"
              :label="t('auth.email')"
              type="email"
              autocomplete="username"
              :error-messages="emailTouched && !emailValid ? [t('auth.invalidEmail')] : []"
              hide-details="auto"
              :disabled="loginMutation.isPending.value"
              @blur="emailTouched = true"
            />
            <v-text-field
              v-model="password"
              :label="t('auth.password')"
              :type="passwordVisible ? 'text' : 'password'"
              autocomplete="current-password"
              class="mt-4"
              :error-messages="submitted && !password ? [t('auth.passwordRequired')] : []"
              hide-details="auto"
              :disabled="loginMutation.isPending.value"
            >
              <template #append-inner>
                <button
                  type="button"
                  class="login-reveal"
                  :aria-label="t('auth.showPassword')"
                  :aria-pressed="passwordVisible ? 'true' : 'false'"
                  :disabled="loginMutation.isPending.value"
                  @click="passwordVisible = !passwordVisible"
                >
                  <v-icon :icon="passwordVisible ? 'mdi-eye-off-outline' : 'mdi-eye-outline'" />
                </button>
              </template>
            </v-text-field>

            <v-alert
              v-if="loginMutation.error.value"
              type="error"
              variant="tonal"
              class="mt-2"
            >
              {{ formatApiErrorMessage(loginMutation.error.value, t) }}
            </v-alert>

            <v-btn
              type="submit"
              color="primary"
              block
              size="large"
              class="mt-6"
              :loading="loginMutation.isPending.value"
            >
              {{ t("auth.signIn") }}
            </v-btn>
          </v-form>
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

.login-reveal {
  display: grid;
  width: 32px;
  height: 32px;
  margin-inline-end: -6px;
  place-items: center;
  border: 0;
  border-radius: var(--mbc-radius-sm);
  color: var(--mbc-text-2);
  background: transparent;
  cursor: pointer;
}

.login-reveal:hover {
  color: var(--mbc-text);
  background: var(--mbc-surface-hover);
}

.login-reveal:focus-visible {
  outline: 2px solid var(--mbc-accent);
  outline-offset: 0;
}
</style>
