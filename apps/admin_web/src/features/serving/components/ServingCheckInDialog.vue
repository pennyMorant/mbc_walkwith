<script setup lang="ts">
import type { ServingAssignment } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import type { FormErrors } from "@/core/ui/use_form_check";

import type { ServingCheckInForm } from "../serving_workspace_models";
import { servingAssignmentLabel, servingLabelItems } from "../serving_presenters";
import ServingFormDialog from "./ServingFormDialog.vue";

const form = defineModel<ServingCheckInForm>({ required: true });
const props = defineProps<{
  assignments: ServingAssignment[];
  needsReason: boolean;
  open: boolean;
  pending: boolean;
  errors: FormErrors<"assignmentId" | "note">;
  errorMessage: string;
}>();
const emit = defineEmits<{ close: []; save: [] }>();
const { t } = useI18n();

const assignmentItems = computed(() =>
  props.assignments.map((assignment) => ({
    title: servingAssignmentLabel(assignment),
    value: assignment.id
  }))
);
</script>

<template>
  <ServingFormDialog
    :open="open"
    :title="t('serving.recordArrival')"
    :confirm-label="t('common.save')"
    :pending="pending"
    :error-message="errorMessage"
    @close="emit('close')"
    @save="emit('save')"
  >
    <v-col cols="12">
      <v-select
        v-model="form.assignmentId"
        :disabled="pending"
        :items="assignmentItems"
        :label="t('Assignment')"
        :error-messages="errors.assignmentId"
        variant="outlined"
        hide-details="auto"
        density="comfortable"
      />
    </v-col>
    <v-col cols="12" sm="5">
      <v-select
        v-model="form.status"
        :disabled="pending"
        :items="servingLabelItems(t, 'checkIn', ['pending', 'checked_in', 'missed'])"
        :label="t('Arrival status')"
        variant="outlined"
        hide-details="auto"
        density="comfortable"
      />
    </v-col>
    <v-col cols="12" sm="7">
      <v-text-field
        v-model="form.note"
        :disabled="pending"
        :label="needsReason ? t('Correction reason') : t('Note')"
        :hint="needsReason ? t('A correction reason is required.') : ''"
        :persistent-hint="needsReason"
        :error-messages="errors.note"
        variant="outlined"
        hide-details="auto"
        density="comfortable"
      />
    </v-col>
  </ServingFormDialog>
</template>
