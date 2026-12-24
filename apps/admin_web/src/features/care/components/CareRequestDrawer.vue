<script setup lang="ts">
import type {
  CareAssignee,
  CareFollowUp,
  CareRequestAdmin
} from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { FormErrors } from "@/core/ui/use_form_check";

import {
  careFollowUpStatusItems,
  careFollowUpStatusLabel,
  careFollowUpStatusTone,
  carePrivacyItems,
  carePrivacyLabel,
  carePrivacyTone,
  careStatusItems
} from "../care_presenters";
import type {
  CareFollowUpEditorForm,
  CareRequestEditorForm
} from "../care_workspace_models";

const drawer = defineModel<boolean>({ required: true });
const props = defineProps<{
  request: CareRequestAdmin | null;
  form: CareRequestEditorForm;
  followUpForm: CareFollowUpEditorForm;
  assignees: CareAssignee[];
  followUps: CareFollowUp[];
  canManage: boolean;
  canSave: boolean;
  followUpErrors: FormErrors<"note" | "plannedAt">;
  updateSaving: boolean;
  followUpSaving: boolean;
  assigneesLoading: boolean;
  assigneesErrorMessage: string;
  followUpsLoading: boolean;
  followUpsErrorMessage: string;
  updateErrorMessage: string;
  followUpErrorMessage: string;
}>();

const emit = defineEmits<{
  save: [];
  addFollowUp: [];
  retryAssignees: [];
  retryFollowUps: [];
}>();

const { t } = useI18n();
const editorDisabled = computed(() => !props.canManage || props.updateSaving);
const followUpDisabled = computed(() => !props.canManage || props.followUpSaving);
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
            <AdminStatusBadge
              :label="carePrivacyLabel(t, request.privacyLevel)"
              :tone="carePrivacyTone(request.privacyLevel)"
            />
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
          <v-row dense>
            <v-col cols="12" md="6">
              <v-select
                v-model="form.status"
                :label="t('Status')"
                :items="careStatusItems(t)"
                :disabled="editorDisabled"
                density="comfortable"
                variant="outlined"
              />
            </v-col>
            <v-col cols="12" md="6">
              <v-select
                v-model="form.privacyLevel"
                :label="t('Privacy')"
                :items="carePrivacyItems(t)"
                :disabled="editorDisabled"
                density="comfortable"
                variant="outlined"
              />
            </v-col>
          </v-row>
          <v-row dense>
            <v-col cols="12" md="6">
              <v-select
                v-model="form.assigneeAdminUserId"
                :label="t('Assignee')"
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
            <v-col cols="12" md="6">
              <v-text-field
                v-model="form.nextFollowUpAt"
                :label="t('Next follow-up')"
                type="datetime-local"
                :disabled="editorDisabled"
                density="comfortable"
                variant="outlined"
              />
            </v-col>
          </v-row>
          <v-textarea
            v-model="form.internalNote"
            :label="t('Internal note')"
            :disabled="editorDisabled"
            rows="4"
            density="comfortable"
            variant="outlined"
          />
          <v-alert
            v-if="updateErrorMessage"
            type="error"
            variant="tonal"
            class="mb-4"
          >
            {{ updateErrorMessage }}
          </v-alert>
        </v-form>

        <AdminSection class="mt-2" :title="t('Follow-up records')" :level="3">
          <v-form v-if="canManage" @submit.prevent="emit('addFollowUp')">
            <v-select
              v-model="followUpForm.status"
              :label="t('Status')"
              :items="careFollowUpStatusItems(t)"
              :disabled="followUpDisabled"
              density="comfortable"
              variant="outlined"
            />
            <v-text-field
              v-model="followUpForm.plannedAt"
              :label="t('Planned time')"
              type="datetime-local"
              :disabled="followUpDisabled"
              :error-messages="followUpErrors.plannedAt"
              density="comfortable"
              variant="outlined"
            />
            <v-textarea
              v-model="followUpForm.note"
              :label="t('Follow-up note')"
              :disabled="followUpDisabled"
              :error-messages="followUpErrors.note"
              rows="3"
              density="comfortable"
              variant="outlined"
            />
            <v-alert
              v-if="followUpErrorMessage"
              type="error"
              variant="tonal"
              class="mb-4"
            >
              {{ followUpErrorMessage }}
            </v-alert>
            <v-btn
              type="submit"
              variant="outlined"
              :disabled="followUpSaving"
              :loading="followUpSaving"
            >
              {{ t("Add follow-up") }}
            </v-btn>
          </v-form>

          <AdminDataState
            class="mt-4"
            :pending="followUpsLoading"
            :error-message="followUpsErrorMessage"
            :empty="followUps.length === 0"
            :empty-title="t('No follow-ups recorded.')"
            empty-icon="mdi-calendar-check-outline"
            :retry-label="t('common.refresh')"
            @retry="emit('retryFollowUps')"
          >
            <ul class="care-follow-ups">
              <li v-for="followUp in followUps" :key="followUp.id" class="care-follow-ups__row">
                <div class="care-follow-ups__head">
                  <span class="font-weight-medium">{{ followUp.authorName || t("Admin") }}</span>
                  <AdminStatusBadge
                    :label="careFollowUpStatusLabel(t, followUp.status)"
                    :tone="careFollowUpStatusTone(followUp.status)"
                  />
                </div>
                <p class="care-follow-ups__note">{{ followUp.note }}</p>
              </li>
            </ul>
          </AdminDataState>
        </AdminSection>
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
          :disabled="!canSave || updateSaving"
          :loading="updateSaving"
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

.care-follow-ups {
  margin: 0;
  padding: 0;
  list-style: none;
}

.care-follow-ups__row {
  padding-block: var(--mbc-space-md);
  border-top: 1px solid var(--mbc-line);
}

.care-follow-ups__row:first-child {
  border-top: 0;
}

.care-follow-ups__head {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-md);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
}

.care-follow-ups__note {
  margin: var(--mbc-space-xs) 0 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
