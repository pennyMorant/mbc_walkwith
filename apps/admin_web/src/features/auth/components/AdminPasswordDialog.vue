<script setup lang="ts">
import { useMutation } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { changeAdminPassword } from "@/core/api/auth";
import { useI18n } from "@/core/i18n/i18n";
import AdminDialogActions from "@/core/ui/AdminDialogActions.vue";
import AdminDialogHeader from "@/core/ui/AdminDialogHeader.vue";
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

const passwordMismatch = computed(
  () =>
    confirmPassword.value.length > 0 &&
    newPassword.value !== confirmPassword.value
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
  if (canSubmit.value && !changePasswordMutation.isPending.value) {
    changePasswordMutation.mutate();
  }
}

function resetForm() {
  currentPassword.value = "";
  newPassword.value = "";
  confirmPassword.value = "";
  passwordVisible.value = false;
  changePasswordMutation.reset();
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="460"
    :persistent="changePasswordMutation.isPending.value"
    @update:model-value="handleDialogModelUpdate"
  >
    <v-card>
      <AdminDialogHeader
        :title="t('auth.changePassword')"
        :close-label="t('common.close')"
        icon="mdi-lock-reset"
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
            :disabled="changePasswordMutation.isPending.value"
          />
          <v-text-field
            v-model="newPassword"
            :label="t('auth.newPassword')"
            :type="passwordVisible ? 'text' : 'password'"
            autocomplete="new-password"
            density="comfortable"
            variant="outlined"
            :hint="t('auth.passwordMinimum')"
            persistent-hint
            :disabled="changePasswordMutation.isPending.value"
          />
          <v-text-field
            v-model="confirmPassword"
            :label="t('auth.confirmPassword')"
            :type="passwordVisible ? 'text' : 'password'"
            autocomplete="new-password"
            density="comfortable"
            variant="outlined"
            :error-messages="passwordMismatch ? [t('auth.passwordMismatch')] : []"
            :disabled="changePasswordMutation.isPending.value"
          />

          <v-checkbox
            v-model="passwordVisible"
            :label="t('auth.showPassword')"
            density="compact"
            hide-details
            class="mt-n2"
            :disabled="changePasswordMutation.isPending.value"
          />
        </v-form>
      </v-card-text>

      <AdminDialogActions
        :error-message="
          formatApiErrorMessage(changePasswordMutation.error.value, t)
        "
        :cancel-label="t('common.cancel')"
        :confirm-label="t('common.save')"
        :loading="changePasswordMutation.isPending.value"
        :confirm-disabled="!canSubmit"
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

/* A hint keeps the caption line height, so it does not crowd the next field. */
.admin-password-dialog__body :deep(.v-messages__message) {
  line-height: var(--mbc-leading-caption);
}

@media (max-width: 420px) {
  .admin-password-dialog__body {
    padding-inline: 20px;
  }
}
</style>
