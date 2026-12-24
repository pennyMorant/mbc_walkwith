<script setup lang="ts">
import type { AdminRole, AdminUser } from "@mbc/api-contracts";
import { computed, ref, watch } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmDialog from "@/core/ui/AdminConfirmDialog.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import type { FormErrors } from "@/core/ui/use_form_check";

import { adminRoleSelectItems, adminUserStatusItems } from "../admin_user_presenters";
import type {
  AdminUserEditForm,
  AdminUserPasswordField
} from "../admin_user_workspace_models";

const drawer = defineModel<boolean>({ required: true });
/** The reset confirmation, opened by the page once both passwords are ready. */
const confirmReset = defineModel<boolean>("resetConfirm", { required: true });
const props = defineProps<{
  user: AdminUser | null;
  form: AdminUserEditForm;
  roles: AdminRole[];
  canManage: boolean;
  /** What Save and Reset password found missing, shown after a press. */
  errors: FormErrors<"name">;
  resetErrors: FormErrors<AdminUserPasswordField>;
  updatePending: boolean;
  resetPending: boolean;
  updateErrorMessage: string;
  resetErrorMessage: string;
  currentUserId: string | null;
}>();

const emit = defineEmits<{
  save: [];
  requestResetPassword: [];
  resetPassword: [];
}>();
const { t } = useI18n();
const passwordVisible = ref(false);
const busy = computed(() => props.updatePending || props.resetPending);
const drawerProxy = computed({
  get: () => drawer.value,
  set: (open: boolean) => {
    if (open || !busy.value) {
      drawer.value = open;
    }
  }
});
const editorDisabled = computed(() => !props.canManage || busy.value);

watch(drawer, (open) => {
  if (!open) {
    passwordVisible.value = false;
    confirmReset.value = false;
  }
});

function confirmPasswordReset() {
  confirmReset.value = false;
  emit("resetPassword");
}
</script>

<template>
  <AdminResponsiveDrawer v-model="drawerProxy" :desktop-width="480">
    <div v-if="user" class="admin-user-drawer d-flex flex-column pa-6">
      <div class="flex-grow-1">
        <AdminDrawerHeader
          :title="user.name"
          :subtitle="user.email"
          :close-label="t('common.close')"
          :close-disabled="busy"
          @close="drawerProxy = false"
        >
          <template v-if="user.id === currentUserId" #meta>
            <v-chip size="small" color="primary" variant="tonal">
              {{ t("users.currentAccount") }}
            </v-chip>
          </template>
        </AdminDrawerHeader>

        <v-alert v-if="!canManage" type="info" variant="tonal" class="mt-6">
          {{ t("users.readOnly") }}
        </v-alert>

        <v-form id="admin-user-editor-form" class="mt-6" @submit.prevent="emit('save')">
          <v-text-field
            v-model="form.name"
            :label="t('Name')"
            :error-messages="errors.name"
            density="comfortable"
            variant="outlined"
            :disabled="editorDisabled"
          />
          <v-row dense>
            <v-col cols="12" sm="6">
              <v-select
                v-model="form.role"
                :label="t('Role')"
                :items="adminRoleSelectItems(t, roles)"
                density="comfortable"
                variant="outlined"
                :disabled="editorDisabled"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select
                v-model="form.status"
                :label="t('Status')"
                :items="adminUserStatusItems(t)"
                density="comfortable"
                variant="outlined"
                :disabled="editorDisabled"
              />
            </v-col>
          </v-row>
          <v-alert
            v-if="updateErrorMessage"
            type="error"
            variant="tonal"
            class="mb-4"
          >
            {{ updateErrorMessage }}
          </v-alert>
        </v-form>

        <AdminSection
          v-if="canManage"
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
            :error-messages="resetErrors.password"
            :disabled="busy"
          />
          <v-text-field
            v-model="form.confirmPassword"
            :label="t('users.confirmPassword')"
            :type="passwordVisible ? 'text' : 'password'"
            autocomplete="new-password"
            density="comfortable"
            variant="outlined"
            :error-messages="resetErrors.confirmPassword"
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
            v-if="resetErrorMessage"
            type="error"
            variant="tonal"
            class="mb-4"
          >
            {{ resetErrorMessage }}
          </v-alert>
          <v-btn
            variant="outlined"
            :disabled="busy"
            :loading="resetPending"
            @click="emit('requestResetPassword')"
          >
            {{ t("users.passwordResetAction") }}
          </v-btn>
        </AdminSection>
      </div>

      <div class="admin-drawer-footer d-flex justify-end ga-2 mt-6 mx-n6 mb-n6 px-6 pb-6">
        <v-btn variant="text" :disabled="busy" @click="drawerProxy = false">
          {{ t("common.cancel") }}
        </v-btn>
        <v-btn
          v-if="canManage"
          type="submit"
          form="admin-user-editor-form"
          color="primary"
          :loading="updatePending"
          :disabled="busy"
        >
          {{ t("users.saveAction") }}
        </v-btn>
      </div>
    </div>
  </AdminResponsiveDrawer>

  <AdminConfirmDialog
    v-model="confirmReset"
    :title="t('users.passwordResetConfirmTitle')"
    :message="t('users.passwordResetConfirmBody')"
    :confirm-label="t('users.passwordResetAction')"
    :cancel-label="t('common.cancel')"
    color="warning"
    icon="mdi-lock-reset"
    :loading="resetPending"
    @confirm="confirmPasswordReset"
  />
</template>

<style scoped>
/* The footer rests at the drawer's foot even when the form is short. */
.admin-user-drawer {
  min-height: 100%;
}
</style>
