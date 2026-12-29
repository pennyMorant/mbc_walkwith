<script setup lang="ts">
import type { AdminRole } from "@mbc/api-contracts";
import { ref, watch } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminPasswordReveal from "@/core/ui/AdminPasswordReveal.vue";
import type { FormErrors } from "@/core/ui/use_form_check";

import { adminRoleSelectItems } from "../admin_user_presenters";
import type {
  AdminUserCreateField,
  AdminUserCreateForm
} from "../admin_user_workspace_models";

const props = defineProps<{
  form: AdminUserCreateForm;
  roles: AdminRole[];
  /** What Create found missing, shown under each field after a press. */
  errors: FormErrors<AdminUserCreateField>;
  pending: boolean;
  errorMessage: string;
}>();

const emit = defineEmits<{ create: [] }>();
const { t } = useI18n();
const passwordVisible = ref(false);

// The passwords hide again once an account is made and the form empties.
watch(
  () => props.pending,
  (pending, wasPending) => {
    if (wasPending && !pending && !props.form.email) {
      passwordVisible.value = false;
    }
  }
);
</script>

<template>
  <v-card class="pa-4 pa-sm-5">
    <AdminPanelHeader :title="t('users.createTitle')" :subtitle="t('users.createHelp')" />

    <v-form class="mt-4" @submit.prevent="emit('create')">
      <v-text-field
        v-model="form.email"
        :label="t('Email')"
        type="email"
        autocomplete="off"
        density="comfortable"
        variant="outlined"
        :disabled="pending"
        :error-messages="errors.email"
      />
      <v-text-field
        v-model="form.name"
        :label="t('Name')"
        autocomplete="off"
        :error-messages="errors.name"
        density="comfortable"
        variant="outlined"
        :disabled="pending"
      />
      <v-select
        v-model="form.role"
        :label="t('users.role')"
        :items="adminRoleSelectItems(t, roles)"
        density="comfortable"
        variant="outlined"
        :disabled="pending"
      />
      <v-text-field
        v-model="form.password"
        :label="t('Temporary password')"
        :type="passwordVisible ? 'text' : 'password'"
        autocomplete="new-password"
        density="comfortable"
        variant="outlined"
        :hint="t('auth.passwordMinimum')"
        persistent-hint
        :error-messages="errors.password"
        :disabled="pending"
      >
        <template #append-inner>
          <AdminPasswordReveal
            v-model="passwordVisible"
            :label="t('auth.showPassword')"
            :disabled="pending"
          />
        </template>
      </v-text-field>
      <v-text-field
        v-model="form.confirmPassword"
        :label="t('users.confirmPassword')"
        :type="passwordVisible ? 'text' : 'password'"
        autocomplete="new-password"
        density="comfortable"
        variant="outlined"
        class="mt-2"
        :error-messages="errors.confirmPassword"
        :disabled="pending"
      >
        <template #append-inner>
          <AdminPasswordReveal
            v-model="passwordVisible"
            :label="t('auth.showPassword')"
            :disabled="pending"
          />
        </template>
      </v-text-field>

      <v-alert v-if="errorMessage" type="error" variant="tonal" class="mb-4">
        {{ errorMessage }}
      </v-alert>
      <v-btn
        type="submit"
        color="primary"
        block
        :disabled="pending"
        :loading="pending"
      >
        {{ t("users.createAction") }}
      </v-btn>
    </v-form>
  </v-card>
</template>
