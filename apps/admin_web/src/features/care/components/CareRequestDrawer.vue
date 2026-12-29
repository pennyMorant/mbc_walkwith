<script setup lang="ts">
import type {
  CareAssignee,
  CareFollowUp,
  CareRequestAdmin
} from "@mbc/api-contracts";
import { computed } from "vue";

import AdminContactNotes from "@/core/contact/AdminContactNotes.vue";
import AdminContactStatus from "@/core/contact/AdminContactStatus.vue";
import { contactIsDue } from "@/core/contact/contact_record";
import { useI18n } from "@/core/i18n/i18n";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import {
  carePrivacyItems,
  carePrivacyLabel,
  carePrivacyTone,
  careStatusItems
} from "../care_presenters";
import type { CareRequestEditorForm } from "../care_workspace_models";

const drawer = defineModel<boolean>({ required: true });
const note = defineModel<string>("note", { required: true });
const props = defineProps<{
  request: CareRequestAdmin | null;
  form: CareRequestEditorForm;
  assignees: CareAssignee[];
  followUps: CareFollowUp[];
  canManage: boolean;
  canSave: boolean;
  saving: boolean;
  assigneesLoading: boolean;
  assigneesErrorMessage: string;
  followUpsLoading: boolean;
  followUpsErrorMessage: string;
  followUpsRefreshErrorMessage: string;
  saveErrorMessage: string;
}>();

const emit = defineEmits<{
  save: [];
  retryAssignees: [];
  retryFollowUps: [];
}>();

const { t } = useI18n();
const editorDisabled = computed(() => !props.canManage || props.saving);
</script>

<template>
  <AdminResponsiveDrawer v-model="drawer" :desktop-width="620">
    <div v-if="request" class="care-request-drawer d-flex flex-column pa-6">
      <div class="flex-grow-1">
        <AdminDrawerHeader
          :title="request.title"
          :subtitle="`${request.memberDisplayName} · ${request.memberEmail}`"
          :close-label="t('common.close')"
          @close="drawer = false"
        >
          <template #meta>
            <div class="d-flex flex-wrap ga-1">
              <AdminStatusBadge
                v-if="request.status !== 'resolved' && contactIsDue(request.nextFollowUpAt)"
                :label="t('contact.due')"
                tone="warning"
              />
              <AdminStatusBadge
                :label="carePrivacyLabel(t, request.privacyLevel)"
                :tone="carePrivacyTone(request.privacyLevel)"
              />
            </div>
          </template>
        </AdminDrawerHeader>

        <v-alert type="warning" variant="tonal" class="mt-6">
          {{ t("Care notes are sensitive and are not returned to member App APIs.") }}
        </v-alert>

        <div class="mt-6 text-body-1 care-body">
          {{ request.body }}
        </div>

        <v-divider class="my-6" />

        <v-form id="care-request-form" @submit.prevent="emit('save')">
          <AdminContactStatus
            v-model="form.status"
            :items="careStatusItems(t)"
            :disabled="editorDisabled"
          />
          <v-row dense>
            <v-col cols="12" sm="6">
              <v-select
                v-model="form.assigneeAdminUserId"
                :label="t('contact.assignee')"
                :items="assignees"
                item-title="name"
                item-value="id"
                clearable
                :disabled="editorDisabled"
                :loading="assigneesLoading"
                density="comfortable"
                variant="outlined"
              />
              <AdminRetryAlert
                :message="assigneesErrorMessage"
                :retry-label="t('common.refresh')"
                density="compact"
                class="mb-4"
                @retry="emit('retryAssignees')"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.nextContactDay"
                :label="t('Next follow-up')"
                type="date"
                clearable
                :disabled="editorDisabled"
                density="comfortable"
                variant="outlined"
              />
            </v-col>
          </v-row>
          <v-select
            v-model="form.privacyLevel"
            :label="t('Privacy')"
            :items="carePrivacyItems(t)"
            :disabled="editorDisabled"
            density="comfortable"
            variant="outlined"
          />
          <AdminContactNotes
            v-model:note="note"
            :contacts="followUps"
            :can-write="canManage"
            :disabled="saving"
            :pending="followUpsLoading"
            :error-message="followUpsErrorMessage"
            :refresh-error-message="followUpsRefreshErrorMessage"
            @retry="emit('retryFollowUps')"
          />
          <v-textarea
            v-model="form.internalNote"
            class="mt-6"
            :label="t('Internal note')"
            :disabled="editorDisabled"
            rows="2"
            auto-grow
            density="comfortable"
            variant="outlined"
          />
          <v-alert
            v-if="saveErrorMessage"
            type="error"
            variant="tonal"
            class="mb-4"
          >
            {{ saveErrorMessage }}
          </v-alert>
        </v-form>
      </div>

      <div class="admin-drawer-footer d-flex justify-end ga-2 mt-6 mx-n6 mb-n6 px-6 pb-6">
        <v-btn variant="text" @click="drawer = false">
          {{ t("common.cancel") }}
        </v-btn>
        <v-btn
          v-if="canManage"
          type="submit"
          form="care-request-form"
          color="primary"
          :disabled="!canSave"
          :loading="saving"
        >
          {{ t("common.save") }}
        </v-btn>
      </div>
    </div>
  </AdminResponsiveDrawer>
</template>

<style scoped>
/* The footer rests at the drawer's foot even when the request is short. */
.care-request-drawer {
  min-height: 100%;
}

.care-body {
  white-space: pre-wrap;
}
</style>
