<script setup lang="ts">
import { ministryGroupStatusSchema, type MinistryGroup } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import type { FormErrors } from "@/core/ui/use_form_check";

import { groupLabelItems, groupVisibilityItems } from "../group_presenters";
import type { GroupEditorForm } from "../group_workspace_models";

const drawer = defineModel<boolean>({ required: true });

defineProps<{
  selectedGroup: MinistryGroup | null;
  form: GroupEditorForm;
  canManage: boolean;
  errors: FormErrors<"name">;
  saveLoading: boolean;
  commandErrorMessage: string;
}>();

const emit = defineEmits<{
  save: [];
}>();

const { t } = useI18n();
</script>

<template>
  <AdminResponsiveDrawer v-model="drawer" :desktop-width="560">
    <div class="group-editor-drawer d-flex flex-column pa-6">
      <div class="flex-grow-1">
        <AdminDrawerHeader
          :title="selectedGroup ? t('Edit group') : t('New group')"
          :subtitle="selectedGroup?.name || t('Create a fellowship group')"
          :close-label="t('common.close')"
          @close="drawer = false"
        />

        <v-alert
          v-if="commandErrorMessage"
          type="error"
          variant="tonal"
          density="compact"
          class="mt-6"
        >
          {{ commandErrorMessage }}
        </v-alert>

        <v-form id="group-editor-form" class="mt-6" @submit.prevent="emit('save')">
          <v-text-field
            v-model="form.name"
            :label="t('Name')"
            :error-messages="errors.name"
            :disabled="!canManage || saveLoading"
            variant="outlined"
            density="comfortable"
          />
          <v-textarea
            v-model="form.description"
            :label="t('Description')"
            :disabled="!canManage || saveLoading"
            variant="outlined"
            density="comfortable"
            rows="3"
          />
          <v-row dense>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.meetingTime"
                :label="t('Meeting time')"
                :disabled="!canManage || saveLoading"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.location"
                :label="t('Location')"
                :disabled="!canManage || saveLoading"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.leaderName"
                :label="t('Leader')"
                :disabled="!canManage || saveLoading"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model.number="form.capacity"
                :label="t('Capacity')"
                type="number"
                min="1"
                :disabled="!canManage || saveLoading"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select
                v-model="form.status"
                :label="t('Status')"
                :items="groupLabelItems(t, 'status', ministryGroupStatusSchema.options)"
                :disabled="!canManage || saveLoading"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select
                v-model="form.visibility"
                :label="t('Visibility')"
                :items="groupVisibilityItems(t)"
                :disabled="!canManage || saveLoading"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
          </v-row>
        </v-form>
      </div>

      <div class="admin-drawer-footer d-flex justify-end ga-2 mt-6 mx-n6 mb-n6 px-6 pb-6">
        <v-btn variant="text" @click="drawer = false">
          {{ t("common.cancel") }}
        </v-btn>
        <v-btn
          v-if="canManage"
          type="submit"
          form="group-editor-form"
          color="primary"
          :disabled="saveLoading"
          :loading="saveLoading"
        >
          {{ t("Save") }}
        </v-btn>
      </div>
    </div>
  </AdminResponsiveDrawer>
</template>

<style scoped>
/* The footer rests at the drawer's foot even when the form is short. */
.group-editor-drawer {
  min-height: 100%;
}
</style>
