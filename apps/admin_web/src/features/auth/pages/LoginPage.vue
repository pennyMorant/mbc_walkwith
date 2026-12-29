<script setup lang="ts">
import { useMutation, useQuery } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { getAdminRegistration, loginAdmin } from "@/core/api/auth";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import AdminPasswordReveal from "@/core/ui/AdminPasswordReveal.vue";

import AuthPageFrame from "../components/AuthPageFrame.vue";

const route = useRoute();
const router = useRouter();
const authStore = useAdminAuthStore();
const { t } = useI18n();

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

// Without an answer the page just offers no registration.
const registrationQuery = useQuery({
  queryKey: ["admin-registration"],
  queryFn: getAdminRegistration
});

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
  <AuthPageFrame :title="t('auth.welcomeTitle')" :body="t('auth.welcomeBody')">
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
          <AdminPasswordReveal
            v-model="passwordVisible"
            :label="t('auth.showPassword')"
            :disabled="loginMutation.isPending.value"
          />
        </template>
      </v-text-field>

      <v-alert
        v-if="loginMutation.error.value"
        type="error"
        variant="tonal"
        class="mt-2"
      >
        {{ formatApiErrorMessage(loginMutation.error.value, t) }}
        <template v-if="registrationQuery.data.value?.open">
          {{ t("auth.newAccountWaits") }}
        </template>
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
    <v-btn
      v-if="registrationQuery.data.value?.open"
      variant="text"
      color="primary"
      block
      class="mt-3"
      :to="{ name: 'register' }"
    >
      {{ t("auth.register") }}
    </v-btn>
  </AuthPageFrame>
</template>
