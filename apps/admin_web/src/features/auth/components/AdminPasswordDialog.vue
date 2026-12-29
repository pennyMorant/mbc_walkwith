<script setup lang="ts">
import { useMutation } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { changeAdminPassword } from "@/core/api/auth";
import { useI18n } from "@/core/i18n/i18n";
import AdminDialogActions from "@/core/ui/AdminDialogActions.vue";
import AdminDialogHeader from "@/core/ui/AdminDialogHeader.vue";
import AdminPasswordReveal from "@/core/ui/AdminPasswordReveal.vue";
import { useAdminToast } from "@/core/ui/use_admin_toast";

const props = defineProps<{
  modelValue: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  changed: [];
}>();

const { t } = useI18n();
const toast = useAdminToast();
const currentPassword = ref("");
const newPassword = ref("");
const confirmPassword = ref("");
const passwordVisible = ref(false);
// Save stays enabled: pressing it with a field missing marks that field.
const submitted = ref(false);

const passwordMismatch = computed(
  () =>
    confirmPassword.value.length > 0 &&
    newPassword.value !== confirmPassword.value
);
const currentPasswordError = computed(() =>
  submitted.value && !currentPassword.value ? [t("auth.passwordRequired")] : []
);
const newPasswordError = computed(() =>
  submitted.value && newPassword.value.length < 8 ? [t("auth.passwordMinimum")] : []
);
const confirmPasswordError = computed(() =>
  passwordMismatch.value ||
  (submitted.value && newPassword.value.length >= 8 && !confirmPassword.value)
    ? [t("auth.passwordMismatch")]
    : []
);
const canSubmit = computed(
  () =>
    currentPassword.value.length > 0 &&
    newPassword.value.length >= 8 &&
    confirmPassword.value.length >= 8 &&
    !passwordMismatch.value
);

const changePasswordMutation = useMutation({
  mutationFn: () =>
    changeAdminPassword({
      currentPassword: currentPassword.value,
      newPassword: newPassword.value
    }),
  onSuccess: () => {
    toast.success(t("action.saved"));
    emit("update:modelValue", false);
    emit("changed");
    resetForm();
  }
});

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      resetForm();
    }
  }
);

function close() {
  if (changePasswordMutation.isPending.value) {
    return;
  }
  emit("update:modelValue", false);
  resetForm();
}

function handleDialogModelUpdate(open: boolean) {
  if (!open) {
    close();
  }
}

function submit() {
  submitted.value = true;
  if (canSubmit.value && !changePasswordMutation.isPending.value) {
    changePasswordMutation.mutate();
  }
}

function resetForm() {
  currentPassword.value = "";
  newPassword.value = "";
  confirmPassword.value = "";
  passwordVisible.value = false;
  submitted.value = false;
  changePasswordMutation.reset();
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    :aria-label="t('auth.changePassword')"
    max-width="460"
    :persistent="changePasswordMutation.isPending.value"
    @update:model-value="handleDialogModelUpdate"
  >
    <v-card>
      <AdminDialogHeader
        :title="t('auth.changePassword')"
        :close-label="t('common.close')"
        :close-disabled="changePasswordMutation.isPending.value"
        @close="close"
      />

      <v-card-text class="admin-password-dialog__body">
        <v-form @submit.prevent="submit">
          <v-text-field
            v-model="currentPassword"
            :label="t('auth.currentPassword')"
            :type="passwordVisible ? 'text' : 'password'"
            autocomplete="current-password"
            density="comfortable"
            variant="outlined"
            :error-messages="currentPasswordError"
            hide-details="auto"
            :disabled="changePasswordMutation.isPending.value"
          >
            <template #append-inner>
              <AdminPasswordReveal
                v-model="passwordVisible"
                :label="t('auth.showPassword')"
                :disabled="changePasswordMutation.isPending.value"
              />
            </template>
          </v-text-field>
          <v-text-field
            v-model="newPassword"
            :label="t('auth.newPassword')"
            :type="passwordVisible ? 'text' : 'password'"
            autocomplete="new-password"
            density="comfortable"
            variant="outlined"
            class="mt-4"
            :hint="t('auth.passwordMinimum')"
            persistent-hint
            :error-messages="newPasswordError"
            :disabled="changePasswordMutation.isPending.value"
          >
            <template #append-inner>
              <AdminPasswordReveal
                v-model="passwordVisible"
                :label="t('auth.showPassword')"
                :disabled="changePasswordMutation.isPending.value"
              />
            </template>
          </v-text-field>
          <v-text-field
            v-model="confirmPassword"
            :label="t('auth.confirmPassword')"
            :type="passwordVisible ? 'text' : 'password'"
            autocomplete="new-password"
            density="comfortable"
            variant="outlined"
            class="mt-2"
            :error-messages="confirmPasswordError"
            hide-details="auto"
            :disabled="changePasswordMutation.isPending.value"
          >
            <template #append-inner>
              <AdminPasswordReveal
                v-model="passwordVisible"
                :label="t('auth.showPassword')"
                :disabled="changePasswordMutation.isPending.value"
              />
            </template>
          </v-text-field>
        </v-form>
      </v-card-text>

      <AdminDialogActions
        :error-message="
          formatApiErrorMessage(changePasswordMutation.error.value, t)
        "
        :cancel-label="t('common.cancel')"
        :confirm-label="t('common.save')"
        :loading="changePasswordMutation.isPending.value"
        @cancel="close"
        @confirm="submit"
      />
    </v-card>
  </v-dialog>
</template>

<style scoped>
/* The fields share the inset of the dialog's header and actions. */
.admin-password-dialog__body {
  padding: var(--mbc-space-xl) var(--mbc-space-xl) 0;
}

@media (max-width: 420px) {
  .admin-password-dialog__body {
    padding-inline: 20px;
  }
}
</style>
