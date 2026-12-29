<script setup lang="ts">
import type {
  ServingMemberOption,
  ServingRole,
  ServingTeam
} from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import type { FormErrors } from "@/core/ui/use_form_check";

import type { ServingAssignmentForm } from "../serving_workspace_models";
import { servingMemberLabel } from "../serving_presenters";
import ServingFormDialog from "./ServingFormDialog.vue";

const form = defineModel<ServingAssignmentForm>({ required: true });
const props = defineProps<{
  teams: ServingTeam[];
  roles: ServingRole[];
  members: ServingMemberOption[];
  open: boolean;
  pending: boolean;
  errors: FormErrors<
    "teamId" | "roleId" | "userId" | "title" | "startsAt" | "endsAt"
  >;
  errorMessage: string;
}>();
const emit = defineEmits<{ close: []; save: [] }>();
const { t } = useI18n();

const teamItems = computed(() =>
  props.teams.map((team) => ({ title: team.name, value: team.id }))
);
const roleItems = computed(() =>
  props.roles
    .filter((role) => !form.value.teamId || role.teamId === form.value.teamId)
    .map((role) => ({ title: role.name, value: role.id }))
);
const memberItems = computed(() =>
  props.members.map((member) => ({
    title: servingMemberLabel(member),
    value: member.id
  }))
);
</script>

<template>
  <ServingFormDialog
    :open="open"
    :title="t('Create assignment')"
    :confirm-label="t('Create assignment')"
    :pending="pending"
    :error-message="errorMessage"
    @close="emit('close')"
    @save="emit('save')"
  >
    <v-col cols="12" sm="6">
      <v-select
        v-model="form.teamId"
        :disabled="pending"
        :items="teamItems"
        :label="t('Team')"
        :error-messages="errors.teamId"
        variant="outlined"
        hide-details="auto"
        density="comfortable"
      />
    </v-col>
    <v-col cols="12" sm="6">
      <v-select
        v-model="form.roleId"
        :disabled="pending"
        :items="roleItems"
        :label="t('Role')"
        :error-messages="errors.roleId"
        variant="outlined"
        hide-details="auto"
        density="comfortable"
      />
    </v-col>
    <v-col cols="12">
      <v-select
        v-model="form.userId"
        :disabled="pending"
        :items="memberItems"
        :label="t('Member')"
        :error-messages="errors.userId"
        variant="outlined"
        hide-details="auto"
        density="comfortable"
      />
    </v-col>
    <v-col cols="12" sm="6">
      <v-text-field
        v-model="form.title"
        :disabled="pending"
        :label="t('Assignment title')"
        :error-messages="errors.title"
        variant="outlined"
        hide-details="auto"
        density="comfortable"
      />
    </v-col>
    <v-col cols="12" sm="6">
      <v-text-field
        v-model="form.location"
        :disabled="pending"
        :label="t('Location')"
        variant="outlined"
        hide-details="auto"
        density="comfortable"
      />
    </v-col>
    <v-col cols="12" sm="6">
      <v-text-field
        v-model="form.startsAt"
        :disabled="pending"
        :label="t('Starts at')"
        :error-messages="errors.startsAt"
        type="datetime-local"
        variant="outlined"
        hide-details="auto"
        density="comfortable"
      />
    </v-col>
    <v-col cols="12" sm="6">
      <v-text-field
        v-model="form.endsAt"
        :disabled="pending"
        :label="t('Ends at')"
        :error-messages="errors.endsAt"
        type="datetime-local"
        variant="outlined"
        hide-details="auto"
        density="comfortable"
      />
    </v-col>
    <v-col cols="12">
      <v-textarea
        v-model="form.note"
        :disabled="pending"
        :label="t('Note')"
        rows="2"
        variant="outlined"
        hide-details="auto"
        density="comfortable"
      />
    </v-col>
  </ServingFormDialog>
</template>
