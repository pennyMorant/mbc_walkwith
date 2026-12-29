<script setup lang="ts">
import type { ServingMemberOption } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import type { FormErrors } from "@/core/ui/use_form_check";

import type { ServingAvailabilityForm } from "../serving_workspace_models";
import { servingLabelItems, servingMemberLabel } from "../serving_presenters";
import ServingFormDialog from "./ServingFormDialog.vue";

const form = defineModel<ServingAvailabilityForm>({ required: true });
const props = defineProps<{
  members: ServingMemberOption[];
  open: boolean;
  pending: boolean;
  errors: FormErrors<"userId" | "startsAt" | "endsAt">;
  errorMessage: string;
}>();
const emit = defineEmits<{ close: []; save: [] }>();
const { t } = useI18n();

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
    :title="t('serving.addAvailability')"
    :confirm-label="t('common.save')"
    :pending="pending"
    :error-message="errorMessage"
    @close="emit('close')"
    @save="emit('save')"
  >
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
    <v-col cols="12" sm="5">
      <v-select
        v-model="form.status"
        :disabled="pending"
        :items="servingLabelItems(t, 'availability', ['available', 'unavailable', 'preferred'])"
        :label="t('Status')"
        variant="outlined"
        hide-details="auto"
        density="comfortable"
      />
    </v-col>
    <v-col cols="12" sm="7">
      <v-text-field
        v-model="form.note"
        :disabled="pending"
        :label="t('Note')"
        variant="outlined"
        hide-details="auto"
        density="comfortable"
      />
    </v-col>
  </ServingFormDialog>
</template>
