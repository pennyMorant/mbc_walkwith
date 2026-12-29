<script setup lang="ts">
import type { ServingTeam } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import type { FormErrors } from "@/core/ui/use_form_check";

import type { ServingRoleForm } from "../serving_workspace_models";
import ServingFormDialog from "./ServingFormDialog.vue";

const form = defineModel<ServingRoleForm>({ required: true });
const props = defineProps<{
  teams: ServingTeam[];
  open: boolean;
  pending: boolean;
  errors: FormErrors<"teamId" | "name">;
  errorMessage: string;
}>();
const emit = defineEmits<{ close: []; save: [] }>();
const { t } = useI18n();

const teamItems = computed(() =>
  props.teams.map((team) => ({ title: team.name, value: team.id }))
);
</script>

<template>
  <ServingFormDialog
    :open="open"
    :title="t('Create role')"
    :confirm-label="t('Create role')"
    :pending="pending"
    :error-message="errorMessage"
    @close="emit('close')"
    @save="emit('save')"
  >
    <v-col cols="12">
      <v-select
        v-model="form.teamId"
        :disabled="pending"
        :items="teamItems"
        :label="t('Team')"
        :error-messages="errors.teamId"
        variant="outlined"
        density="comfortable"
        hide-details="auto"
      />
    </v-col>
    <v-col cols="12">
      <v-text-field
        v-model="form.name"
        :disabled="pending"
        :label="t('Role name')"
        :error-messages="errors.name"
        variant="outlined"
        density="comfortable"
        hide-details="auto"
      />
    </v-col>
    <v-col cols="12">
      <v-textarea
        v-model="form.description"
        :disabled="pending"
        rows="2"
        :label="t('Description')"
        variant="outlined"
        density="comfortable"
        hide-details="auto"
      />
    </v-col>
  </ServingFormDialog>
</template>
