<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import type { AdminNameOption } from "@/core/query/use_admin_name_options";
import AdminSection from "@/core/ui/AdminSection.vue";
import type { FormErrors } from "@/core/ui/use_form_check";

import {
  memberGroupItems,
  memberLanguageItems,
  memberRoleItems,
  memberStatusItems
} from "../member_presenters";
import type {
  MemberEditorForm,
  MemberSaveField
} from "../member_workspace_models";

const props = defineProps<{
  form: MemberEditorForm;
  /** What Save found missing, shown under each field after a press. */
  errors: FormErrors<MemberSaveField>;
  disabled: boolean;
  /** null when the account cannot read groups: the field is not offered. */
  groupOptions: AdminNameOption[] | null;
}>();

const { t } = useI18n();
const groupItems = computed(() =>
  memberGroupItems(t, props.groupOptions ?? [], props.form.fellowshipGroupId)
);
</script>

<template>
  <AdminSection :title="t('members.basicDetails')" :level="3">
    <v-text-field
      v-model="form.email"
      :label="t('Email')"
      type="email"
      autocomplete="off"
      :error-messages="errors.email"
      density="comfortable"
      variant="outlined"
      :disabled="disabled"
    />
    <v-row dense>
      <v-col cols="12" sm="6">
        <v-text-field
          v-model="form.displayName"
          :label="t('Display name')"
          :error-messages="errors.displayName"
          density="comfortable"
          variant="outlined"
          :disabled="disabled"
        />
      </v-col>
      <v-col cols="12" sm="6">
        <v-text-field
          v-model="form.phone"
          :label="t('Phone')"
          type="tel"
          density="comfortable"
          variant="outlined"
          :disabled="disabled"
        />
      </v-col>
    </v-row>
    <v-textarea
      v-model="form.address"
      :label="t('Address')"
      rows="2"
      auto-grow
      density="comfortable"
      variant="outlined"
      :disabled="disabled"
    />
    <v-row dense>
      <v-col cols="12" sm="6">
        <v-select
          v-model="form.status"
          :label="t('Status')"
          :items="memberStatusItems(t)"
          density="comfortable"
          variant="outlined"
          :disabled="disabled"
        />
      </v-col>
      <v-col cols="12" sm="6">
        <v-select
          v-model="form.roles"
          :label="t('Roles')"
          :items="memberRoleItems(t)"
          :error-messages="errors.roles"
          multiple
          chips
          closable-chips
          density="comfortable"
          variant="outlined"
          :disabled="disabled"
        />
      </v-col>
    </v-row>
    <v-row dense>
      <v-col cols="12" sm="6">
        <v-select
          v-model="form.appLocale"
          :label="t('App locale')"
          :items="memberLanguageItems(t)"
          density="comfortable"
          variant="outlined"
          :disabled="disabled"
        />
      </v-col>
      <v-col v-if="groupOptions" cols="12" sm="6">
        <v-autocomplete
          v-model="form.fellowshipGroupId"
          :label="t('Fellowship group')"
          :items="groupItems"
          :no-data-text="t('filters.noMatches')"
          density="comfortable"
          variant="outlined"
          :disabled="disabled"
        />
      </v-col>
    </v-row>
  </AdminSection>

  <AdminSection class="mt-2" :title="t('members.churchJourney')" :level="3">
    <v-row dense>
      <v-col cols="12" sm="6">
        <v-text-field
          v-model="form.faithStartYear"
          :label="t('Faith start year')"
          inputmode="numeric"
          maxlength="4"
          :error-messages="errors.faithStartYear"
          density="comfortable"
          variant="outlined"
          :disabled="disabled"
        />
      </v-col>
      <v-col cols="12" sm="6">
        <v-text-field
          v-model="form.baptizedYear"
          :label="t('Baptized year')"
          inputmode="numeric"
          maxlength="4"
          :error-messages="errors.baptizedYear"
          density="comfortable"
          variant="outlined"
          :disabled="disabled"
        />
      </v-col>
      <v-col cols="12" sm="6">
        <v-text-field
          v-model="form.joinedChurchAt"
          :label="t('Joined church at')"
          type="date"
          density="comfortable"
          variant="outlined"
          :disabled="disabled"
        />
      </v-col>
    </v-row>
  </AdminSection>

  <AdminSection class="mt-2" :title="t('members.emergencyContact')" :level="3">
    <v-row dense>
      <v-col cols="12" sm="6">
        <v-text-field
          v-model="form.emergencyContactName"
          :label="t('Emergency contact name')"
          density="comfortable"
          variant="outlined"
          :disabled="disabled"
        />
      </v-col>
      <v-col cols="12" sm="6">
        <v-text-field
          v-model="form.emergencyContactPhone"
          :label="t('Emergency contact phone')"
          type="tel"
          density="comfortable"
          variant="outlined"
          :disabled="disabled"
        />
      </v-col>
    </v-row>
  </AdminSection>
</template>
