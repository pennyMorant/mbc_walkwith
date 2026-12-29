<script setup lang="ts">
import type {
  AdminCreateUserRequest,
  AdminResetPasswordRequest,
  AdminUpdateUserRequest,
  AdminUser
} from "@mbc/api-contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";

import { formatApiErrorMessage, isApiRequestError } from "@/core/api/api_errors";
import {
  createAdminUser,
  listAdminUsers,
  rejectAdminUser,
  resetAdminUserPassword,
  updateAdminUser
} from "@/core/api/admin_users";
import { getAdminSession } from "@/core/api/auth";
import { adminRefreshFailureDisposition } from "@/core/auth/admin_session_refresh";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { refreshAdminNameOptions } from "@/core/query/use_admin_name_options";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";

import {
  adminNewPasswordProblem,
  adminPasswordConfirmationProblem,
  adminRoleItems,
  adminUserCreatePayloadFromForm,
  adminUserResetPasswordPayloadFromForm,
  adminUserUpdatePayloadFromForm,
  adminUsersPendingFirst,
  createAdminUserCreateForm,
  createAdminUserEditForm,
  isValidAdminEmail,
  loadAdminUserEditForm,
  resetAdminUserCreateForm,
  resetAdminUserPasswordForm,
  type AdminUserCreateField,
  type AdminUserPasswordField
} from "../admin_user_workspace_models";
import AdminUserCreateCard from "../components/AdminUserCreateCard.vue";
import AdminUserEditorDrawer from "../components/AdminUserEditorDrawer.vue";
import AdminUserResults from "../components/AdminUserResults.vue";

type UserCommandContext = {
  userId: string;
  contextVersion: number;
};

type CreateUserIntent = {
  payload: AdminCreateUserRequest;
  contextVersion: number;
};

type UpdateUserIntent = UserCommandContext & {
  payload: AdminUpdateUserRequest;
  approves: boolean;
};

type ResetPasswordIntent = UserCommandContext & {
  payload: AdminResetPasswordRequest;
};

const queryClient = useQueryClient();
const router = useRouter();
const authStore = useAdminAuthStore();
const { t } = useI18n();
const selectedUser = ref<AdminUser | null>(null);
const drawer = ref(false);
const createForm = reactive(createAdminUserCreateForm());
const editForm = reactive(createAdminUserEditForm());
const editor = useDrawerDirtyGuard({
  drawer,
  forms: {
    details: () => ({
      name: editForm.name,
      role: editForm.role,
      status: editForm.status
    }),
    password: () => ({
      password: editForm.password,
      confirmPassword: editForm.confirmPassword
    })
  }
});
const editorDrawer = editor.drawer;
const reportFailure = useCommandFailure(t);
const createErrorMessage = ref("");
const updateErrorMessage = ref("");
const resetErrorMessage = ref("");
const successMessage = ref("");
const successVisible = ref(false);
let createContextVersion = 0;
let editorContextVersion = 0;

const usersQuery = useQuery({
  queryKey: ["admin-users"],
  queryFn: listAdminUsers
});

const createMutation = useMutation({
  onMutate: (intent: CreateUserIntent) => {
    createErrorMessage.value = "";
    return intent;
  },
  mutationFn: (intent: CreateUserIntent) => createAdminUser(intent.payload),
  onSuccess: async (_user, _variables, context) => {
    if (context?.contextVersion === createContextVersion) {
      resetAdminUserCreateForm(createForm);
      createCheck.reset();
      showSuccess(t("users.userCreated"));
    }
    void refreshAdminNameOptions(queryClient);
    await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
  },
  onError: (error, _variables, context) =>
    reportFailure(
      error,
      context?.contextVersion === createContextVersion,
      (message) => (createErrorMessage.value = message)
    )
});

const updateMutation = useMutation({
  onMutate: (intent: UpdateUserIntent) => {
    updateErrorMessage.value = "";
    return intent;
  },
  mutationFn: (intent: UpdateUserIntent) =>
    updateAdminUser(intent.userId, intent.payload),
  onSuccess: async (user, { approves }, context) => {
    if (isCurrentEditorContext(context)) {
      selectedUser.value = user;
      loadAdminUserEditForm(editForm, user);
      editor.markClean("details");
      showSuccess(t(approves ? "users.approved" : "users.userUpdated"));
    }
    void syncCurrentAdminSession(user);
    void refreshAdminNameOptions(queryClient);
    await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
  },
  onError: (error, _variables, context) =>
    reportFailure(
      error,
      isCurrentEditorContext(context),
      (message) => (updateErrorMessage.value = message)
    )
});

// Its failure shows where Approve's does, above the buttons.
const rejectMutation = useMutation({
  onMutate: (intent: UserCommandContext) => {
    updateErrorMessage.value = "";
    return intent;
  },
  mutationFn: (intent: UserCommandContext) => rejectAdminUser(intent.userId),
  onSuccess: async (_answer, _variables, context) => {
    if (isCurrentEditorContext(context)) {
      editor.markClean();
      drawer.value = false;
      showSuccess(t("users.rejected"));
    }
    void refreshAdminNameOptions(queryClient);
    await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
  },
  onError: (error, _variables, context) => {
    rejectConfirmOpen.value = false;
    reportFailure(
      error,
      isCurrentEditorContext(context),
      (message) => (updateErrorMessage.value = message)
    );
  }
});

const resetPasswordMutation = useMutation({
  onMutate: (intent: ResetPasswordIntent) => {
    resetErrorMessage.value = "";
    return intent;
  },
  mutationFn: (intent: ResetPasswordIntent) =>
    resetAdminUserPassword(intent.userId, intent.payload),
  onSuccess: async (user, _variables, context) => {
    if (isCurrentEditorContext(context)) {
      selectedUser.value = user;
      resetAdminUserPasswordForm(editForm);
      editor.markClean("password");
      resetCheck.reset();
      showSuccess(t("users.passwordResetSuccess"));
    }
    if (user.id === authStore.user?.id) {
      authStore.clearSession();
      await router.replace({ name: "login" });
    }
    await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
  },
  onError: (error, _variables, context) =>
    reportFailure(
      error,
      isCurrentEditorContext(context),
      (message) => (resetErrorMessage.value = message)
    )
});

const users = computed(() =>
  adminUsersPendingFirst(usersQuery.data.value ?? [])
);
const canManage = computed(() => authStore.can("users:manage"));
// Create needs an email address, a name and a temporary password of at
// least 8 characters typed twice; Save needs a name; Reset password needs
// a new password the same way.
const createCheck = useFormCheck<AdminUserCreateField>(() => ({
  email: !createForm.email.trim()
    ? t("form.required")
    : isValidAdminEmail(createForm.email)
      ? null
      : t("auth.invalidEmail"),
  name: createForm.name.trim() ? null : t("form.required"),
  password: message(adminNewPasswordProblem(createForm.password)),
  confirmPassword: message(
    adminPasswordConfirmationProblem(
      createForm.password,
      createForm.confirmPassword
    )
  )
}));
const updateCheck = useFormCheck(() => ({
  name: editForm.name.trim() ? null : t("form.required")
}));
const resetCheck = useFormCheck<AdminUserPasswordField>(() => ({
  password: message(adminNewPasswordProblem(editForm.password)),
  confirmPassword: message(
    adminPasswordConfirmationProblem(editForm.password, editForm.confirmPassword)
  )
}));
const createErrors = createCheck.errors;
const updateErrors = updateCheck.errors;
const resetErrors = resetCheck.errors;
const resetConfirmOpen = ref(false);
const rejectConfirmOpen = ref(false);
const queryErrorMessage = computed(() =>
  formatApiErrorMessage(usersQuery.error.value, t)
);
const listErrorMessage = computed(() =>
  usersQuery.data.value === undefined ? queryErrorMessage.value : ""
);
const listRefreshErrorMessage = computed(() =>
  usersQuery.data.value !== undefined ? queryErrorMessage.value : ""
);

function openUser(user: AdminUser) {
  beginEditorContext();
  selectedUser.value = user;
  loadAdminUserEditForm(editForm, user);
  resetAdminUserPasswordForm(editForm);
  editor.markClean();
  drawer.value = true;
}

function beginEditorContext() {
  editorContextVersion += 1;
  updateErrorMessage.value = "";
  resetErrorMessage.value = "";
  updateMutation.reset();
  resetPasswordMutation.reset();
  updateCheck.reset();
  resetCheck.reset();
}

function message(key: string | null) {
  return key ? t(key) : null;
}

function isCurrentEditorContext(context: UserCommandContext | undefined) {
  return Boolean(
    context &&
      context.contextVersion === editorContextVersion &&
      context.userId === selectedUser.value?.id
  );
}

function createUser() {
  if (
    !canManage.value ||
    createMutation.isPending.value ||
    !createCheck.check()
  ) {
    return;
  }
  createContextVersion += 1;
  createMutation.mutate({
    payload: adminUserCreatePayloadFromForm(createForm),
    contextVersion: createContextVersion
  });
}

function saveUser() {
  const user = selectedUser.value;
  if (
    !user ||
    !canManage.value ||
    updateMutation.isPending.value ||
    resetPasswordMutation.isPending.value ||
    rejectMutation.isPending.value ||
    !updateCheck.check()
  ) {
    return;
  }
  updateMutation.mutate({
    userId: user.id,
    contextVersion: editorContextVersion,
    payload: adminUserUpdatePayloadFromForm(editForm),
    approves: user.status === "pending"
  });
}

function rejectUser() {
  const user = selectedUser.value;
  if (
    user?.status === "pending" &&
    canManage.value &&
    !updateMutation.isPending.value &&
    !rejectMutation.isPending.value
  ) {
    rejectMutation.mutate({
      userId: user.id,
      contextVersion: editorContextVersion
    });
  }
}

/** Asks to confirm the reset once both password fields are ready. */
function requestPasswordReset() {
  if (canSendPasswordReset() && resetCheck.check()) {
    resetConfirmOpen.value = true;
  }
}

function resetUserPassword() {
  const user = selectedUser.value;
  if (!user || !canSendPasswordReset() || !resetCheck.check()) {
    return;
  }
  resetPasswordMutation.mutate({
    userId: user.id,
    contextVersion: editorContextVersion,
    payload: adminUserResetPasswordPayloadFromForm(editForm)
  });
}

function canSendPasswordReset() {
  return Boolean(
    selectedUser.value &&
      canManage.value &&
      !updateMutation.isPending.value &&
      !resetPasswordMutation.isPending.value
  );
}

async function syncCurrentAdminSession(user: AdminUser) {
  if (user.id !== authStore.user?.id) {
    return;
  }
  if (user.status !== "active") {
    authStore.clearSession();
    await router.replace({ name: "login" });
    return;
  }
  try {
    const session = await getAdminSession();
    authStore.setCurrentSession(session);
    if (!session.permissions.includes("users:read")) {
      drawer.value = false;
      await router.replace({ name: "dashboard" });
    }
  } catch (error) {
    // Only a refused session signs out. Without an answer the admin stays,
    // and the next token renewal brings the new permissions.
    if (
      isApiRequestError(error) &&
      adminRefreshFailureDisposition(error.statusCode) === "clear_session"
    ) {
      authStore.clearSession();
      await router.replace({ name: "login" });
      return;
    }
    authStore.setCurrentSession({ user, permissions: authStore.permissions });
  }
}

function showSuccess(message: string) {
  successMessage.value = message;
  successVisible.value = true;
}

watch(drawer, (open) => {
  if (!open) {
    editorContextVersion += 1;
    updateErrorMessage.value = "";
    resetErrorMessage.value = "";
  }
});
</script>

<template>
  <div>
    <AdminPageHeader
      :title="t('users.pageTitle')"
      :subtitle="t('users.createSubtitle')"
    >
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="usersQuery.isFetching.value"
          @refresh="usersQuery.refetch()"
        />
      </template>
    </AdminPageHeader>

    <div class="users-page__layout mt-4">
      <div>
        <AdminUserCreateCard
          v-if="canManage"
          :form="createForm"
          :roles="adminRoleItems"
          :errors="createErrors"
          :pending="createMutation.isPending.value"
          :error-message="createErrorMessage"
          @create="createUser"
        />
        <v-alert v-else type="info" variant="tonal">
          {{ t("users.readOnly") }}
        </v-alert>
      </div>

      <v-card class="users-page__list">
        <AdminPanelHeader
          class="px-4 pt-5 pb-4"
          :title="t('users.listTitle')"
          :subtitle="t('users.listHelp')"
        >
          <template #actions>
            <AdminShownCount :count="users.length" />
          </template>
        </AdminPanelHeader>
        <v-divider />
        <AdminUserResults
          :users="users"
          :pending="usersQuery.isPending.value"
          :error-message="listErrorMessage"
          :refresh-error-message="listRefreshErrorMessage"
          @open="openUser"
          @retry="usersQuery.refetch()"
        />
      </v-card>
    </div>

    <AdminUserEditorDrawer
      v-model="editorDrawer"
      v-model:reset-confirm="resetConfirmOpen"
      v-model:reject-confirm="rejectConfirmOpen"
      :user="selectedUser"
      :form="editForm"
      :roles="adminRoleItems"
      :can-manage="canManage"
      :errors="updateErrors"
      :reset-errors="resetErrors"
      :update-pending="updateMutation.isPending.value"
      :reset-pending="resetPasswordMutation.isPending.value"
      :reject-pending="rejectMutation.isPending.value"
      :update-error-message="updateErrorMessage"
      :reset-error-message="resetErrorMessage"
      :current-user-id="authStore.user?.id ?? null"
      @save="saveUser"
      @reject="rejectUser"
      @request-reset-password="requestPasswordReset"
      @reset-password="resetUserPassword"
    />
    <AdminUnsavedChangesDialog :guard="editor" />

    <v-snackbar v-model="successVisible" color="success" timeout="2600">
      {{ successMessage }}
    </v-snackbar>
  </div>
</template>

<style scoped>
/* The create form beside the list on wide screens, above it on narrow ones. */
.users-page__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: var(--mbc-space-2xl) var(--mbc-space-xl);
}

@media (min-width: 1280px) {
  .users-page__layout {
    grid-template-columns: minmax(320px, 1fr) minmax(0, 2fr);
  }
}

.users-page__list {
  min-width: 0;
}
</style>
