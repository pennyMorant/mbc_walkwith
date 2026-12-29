<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminSection from "@/core/ui/AdminSection.vue";
import type { FormErrors } from "@/core/ui/use_form_check";

import type {
  AdminUserEditForm,
  AdminUserPasswordField
} from "../admin_user_workspace_models";

const passwordVisible = defineModel<boolean>("passwordVisible", {
  required: true
});
defineProps<{
  form: AdminUserEditForm;
  /** What Reset password found missing, shown after a press. */
  errors: FormErrors<AdminUserPasswordField>;
  busy: boolean;
  pending: boolean;
  errorMessage: string;
}>();

const emit = defineEmits<{ requestReset: [] }>();
const { t } = useI18n();
</script>

<template>
  <AdminSection
    class="mt-2"
    :title="t('users.passwordResetTitle')"
    :description="t('users.passwordResetHelp')"
    :level="3"
  >
    <v-text-field
      v-model="form.password"
      :label="t('New password')"
      :type="passwordVisible ? 'text' : 'password'"
      autocomplete="new-password"
      density="comfortable"
      variant="outlined"
      :hint="t('auth.passwordMinimum')"
      persistent-hint
      :error-messages="errors.password"
      :disabled="busy"
    />
    <v-text-field
      v-model="form.confirmPassword"
      :label="t('users.confirmPassword')"
      :type="passwordVisible ? 'text' : 'password'"
      autocomplete="new-password"
      density="comfortable"
      variant="outlined"
      :error-messages="errors.confirmPassword"
      :disabled="busy"
    />
    <v-checkbox
      v-model="passwordVisible"
      :label="t('auth.showPassword')"
      density="compact"
      hide-details
      class="mt-n2 mb-4"
      :disabled="busy"
    />
    <v-alert
      v-if="errorMessage"
      type="error"
      variant="tonal"
      class="mb-4"
    >
      {{ errorMessage }}
    </v-alert>
    <v-btn
      variant="outlined"
      :disabled="busy"
      :loading="pending"
      @click="emit('requestReset')"
    >
      {{ t("users.passwordResetAction") }}
    </v-btn>
  </AdminSection>
</template>
