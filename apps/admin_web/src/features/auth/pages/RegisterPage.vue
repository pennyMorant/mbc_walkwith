<script setup lang="ts">
import { useMutation, useQuery } from "@tanstack/vue-query";
import { reactive, ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { getAdminRegistration, registerAdmin } from "@/core/api/auth";
import { useI18n } from "@/core/i18n/i18n";
import AdminPasswordReveal from "@/core/ui/AdminPasswordReveal.vue";
import AdminRegistrationCode from "@/core/ui/AdminRegistrationCode.vue";
import { useFormCheck } from "@/core/ui/use_form_check";
import {
  adminNewPasswordProblem,
  adminPasswordConfirmationProblem,
  isValidAdminEmail
} from "@/features/users/admin_user_workspace_models";

import AuthPageFrame from "../components/AuthPageFrame.vue";

const { t } = useI18n();
const form = reactive({ name: "", email: "", password: "", confirmPassword: "" });
const passwordVisible = ref(false);

const registrationQuery = useQuery({
  queryKey: ["admin-registration"],
  queryFn: getAdminRegistration
});

const registerMutation = useMutation({
  mutationFn: () =>
    registerAdmin({
      name: form.name.trim(),
      email: form.email.trim(),
      password: form.password
    }),
  onSuccess: () => {
    form.password = "";
    form.confirmPassword = "";
  }
});

const { errors, check } = useFormCheck(() => ({
  name: form.name.trim() ? null : t("form.required"),
  email: !form.email.trim()
    ? t("form.required")
    : isValidAdminEmail(form.email)
      ? null
      : t("auth.invalidEmail"),
  password: message(adminNewPasswordProblem(form.password)),
  confirmPassword: message(
    adminPasswordConfirmationProblem(form.password, form.confirmPassword)
  )
}));

function message(key: string | null) {
  return key ? t(key) : null;
}

function submit() {
  if (!registerMutation.isPending.value && check()) {
    registerMutation.mutate();
  }
}
</script>

<template>
  <AuthPageFrame
    v-if="registerMutation.isSuccess.value"
    :title="t('auth.registerSentTitle')"
    :body="t('auth.registerSentBody')"
  >
    <AdminRegistrationCode
      class="mt-6"
      :code="registerMutation.data.value?.registrationCode ?? ''"
    />
    <v-btn color="primary" block size="large" class="mt-6" :to="{ name: 'login' }">
      {{ t("auth.backToSignIn") }}
    </v-btn>
  </AuthPageFrame>

  <AuthPageFrame
    v-else
    :title="t('auth.registerTitle')"
    :body="
      registrationQuery.data.value?.open === false
        ? t('auth.registerClosedBody')
        : t('auth.registerBody')
    "
  >
    <v-form
      v-if="registrationQuery.data.value?.open !== false"
      class="mt-6"
      @submit.prevent="submit"
    >
      <v-text-field
        v-model="form.name"
        :label="t('auth.registerName')"
        autocomplete="name"
        maxlength="120"
        :hint="t('auth.registerRealName')"
        persistent-hint
        :error-messages="errors.name"
        hide-details="auto"
        :disabled="registerMutation.isPending.value"
      />
      <v-text-field
        v-model="form.email"
        :label="t('auth.email')"
        type="email"
        autocomplete="username"
        maxlength="254"
        class="mt-4"
        :error-messages="errors.email"
        hide-details="auto"
        :disabled="registerMutation.isPending.value"
      />
      <v-text-field
        v-model="form.password"
        :label="t('auth.password')"
        :type="passwordVisible ? 'text' : 'password'"
        autocomplete="new-password"
        maxlength="200"
        class="mt-4"
        :hint="t('auth.passwordMinimum')"
        persistent-hint
        :error-messages="errors.password"
        :disabled="registerMutation.isPending.value"
      >
        <template #append-inner>
          <AdminPasswordReveal
            v-model="passwordVisible"
            :label="t('auth.showPassword')"
            :disabled="registerMutation.isPending.value"
          />
        </template>
      </v-text-field>
      <v-text-field
        v-model="form.confirmPassword"
        :label="t('auth.registerPasswordAgain')"
        :type="passwordVisible ? 'text' : 'password'"
        autocomplete="new-password"
        maxlength="200"
        class="mt-2"
        :error-messages="errors.confirmPassword"
        hide-details="auto"
        :disabled="registerMutation.isPending.value"
      />

      <v-alert
        v-if="registerMutation.error.value"
        type="error"
        variant="tonal"
        class="mt-4"
      >
        {{ formatApiErrorMessage(registerMutation.error.value, t) }}
      </v-alert>

      <v-btn
        type="submit"
        color="primary"
        block
        size="large"
        class="mt-6"
        :loading="registerMutation.isPending.value"
      >
        {{ t("auth.registerSend") }}
      </v-btn>
    </v-form>
    <v-btn
      variant="text"
      color="primary"
      block
      class="mt-3"
      :disabled="registerMutation.isPending.value"
      :to="{ name: 'login' }"
    >
      {{ t("auth.backToSignIn") }}
    </v-btn>
  </AuthPageFrame>
</template>
