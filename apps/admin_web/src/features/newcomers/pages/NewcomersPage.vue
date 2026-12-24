<script setup lang="ts">
import { computed, nextTick, watch } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmDialog from "@/core/ui/AdminConfirmDialog.vue";
import AdminCopyButton from "@/core/ui/AdminCopyButton.vue";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminMemberPicker from "@/core/ui/AdminMemberPicker.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";

import NewcomerFiltersCard from "../components/NewcomerFiltersCard.vue";
import NewcomerResults from "../components/NewcomerResults.vue";
import { useNewcomerPage } from "../composables/use_newcomer_page";
import {
  newcomerContactLine,
  newcomerConversionItems,
  newcomerFollowUpStatusItems,
  newcomerFollowUpStatusLabel,
  newcomerFollowUpStatusTone,
  newcomerStatusItems,
  newcomerStatusLabel,
  newcomerStatusTone
} from "../newcomer_presenters";

const { t } = useI18n();
const {
  addFollowUp,
  canManage,
  canPickMember,
  canSave,
  drawer,
  filterState,
  filters,
  followUpErrors,
  followUpForm,
  followUpMutation,
  followUps,
  followUpsInitialErrorMessage,
  followUpsQuery,
  followUpsRefreshErrorMessage,
  form,
  newcomers,
  newcomersQuery,
  listErrorMessage,
  listRefreshErrorMessage,
  mutationErrorMessage,
  openNewcomer,
  refreshList,
  saveNewcomer,
  selectedNewcomer,
  updateMutation
} = useNewcomerPage();
const dirtyGuard = useDrawerDirtyGuard(() => ({
  profile: form,
  followUpNote: followUpForm.note
}));
watch(
  [drawer, () => selectedNewcomer.value?.id],
  async ([open]) => {
    if (open) {
      await nextTick();
      dirtyGuard.markClean();
    }
  }
);
watch(
  [() => updateMutation.isPending.value, () => followUpMutation.isPending.value],
  async ([uPending, fPending], [prevUPending, prevFPending]) => {
    if (((prevUPending && !uPending) || (prevFPending && !fPending)) && !mutationErrorMessage.value && drawer.value) {
      await nextTick();
      dirtyGuard.markClean();
    }
  }
);
function handleDrawerUpdate(open: boolean) {
  if (!open) {
    dirtyGuard.requestClose(() => {
      drawer.value = false;
    });
    return;
  }
  drawer.value = true;
}
</script>

<template>
  <div>
    <AdminPageHeader :title="t('nav.newcomers')" :subtitle="t('newcomers.pageSubtitle')">
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="newcomersQuery.isFetching.value"
          @refresh="refreshList"
        />
      </template>
    </AdminPageHeader>

    <v-card class="mt-4">
      <NewcomerFiltersCard
        v-model:query="filters.query"
        v-model:status="filters.status"
        :filter-state="filterState"
        :status-items="newcomerStatusItems(t, t('common.all'))"
        :shown-count="newcomers.length"
      />
      <v-divider />
      <NewcomerResults
        :newcomers="newcomers"
        :pending="newcomersQuery.isPending.value"
        :error-message="listErrorMessage"
        :refresh-error-message="listRefreshErrorMessage"
        @open="openNewcomer"
        @retry="refreshList"
      />
    </v-card>

    <AdminResponsiveDrawer :model-value="drawer" :desktop-width="640" @update:model-value="handleDrawerUpdate">
      <div v-if="selectedNewcomer" class="newcomer-drawer d-flex flex-column pa-6">
        <div class="flex-grow-1">
          <AdminDrawerHeader
            :title="selectedNewcomer.displayName"
            :subtitle="newcomerContactLine(selectedNewcomer) || t('common.notSet')"
            :close-label="t('common.close')"
            @close="handleDrawerUpdate(false)"
          >
            <template #meta>
              <div class="d-flex align-center ga-1">
                <AdminStatusBadge
                  :label="newcomerStatusLabel(t, selectedNewcomer.status)"
                  :tone="newcomerStatusTone(selectedNewcomer.status)"
                />
                <AdminCopyButton
                  v-if="newcomerContactLine(selectedNewcomer)"
                  :value="newcomerContactLine(selectedNewcomer)"
                  :label="t('action.copy')"
                />
              </div>
            </template>
          </AdminDrawerHeader>

          <v-alert type="info" variant="tonal" class="mt-6">
            {{ t("newcomers.privacyNotice") }}
          </v-alert>

          <v-alert
            v-if="mutationErrorMessage"
            type="error"
            variant="tonal"
            class="mt-4"
          >
            {{ mutationErrorMessage }}
          </v-alert>

          <v-form id="newcomer-profile-form" class="mt-6" @submit.prevent="saveNewcomer">
            <v-row dense>
              <v-col cols="12" md="6">
                <v-select
                  v-model="form.status"
                  :label="t('Status')"
                  :items="newcomerStatusItems(t)"
                  :disabled="!canManage"
                  density="comfortable"
                  variant="outlined"
                />
              </v-col>
              <v-col cols="12" md="6">
                <v-select
                  v-model="form.conversionStatus"
                  :label="t('Conversion')"
                  :items="newcomerConversionItems(t)"
                  :disabled="!canManage"
                  density="comfortable"
                  variant="outlined"
                />
              </v-col>
            </v-row>
            <v-row dense>
              <v-col cols="12" md="6">
                <v-text-field
                  v-model="form.assigneeName"
                  :label="t('Assignee')"
                  :disabled="!canManage"
                  density="comfortable"
                  variant="outlined"
                />
              </v-col>
              <v-col cols="12" md="6">
                <v-text-field
                  v-model="form.nextFollowUpAt"
                  :label="t('Next follow-up')"
                  type="datetime-local"
                  :disabled="!canManage"
                  density="comfortable"
                  variant="outlined"
                />
              </v-col>
            </v-row>
            <v-row dense>
              <v-col cols="12" md="6">
                <v-text-field
                  v-model="form.preferredLanguage"
                  :label="t('Preferred language')"
                  :disabled="!canManage"
                  density="comfortable"
                  variant="outlined"
                />
              </v-col>
              <v-col cols="12" md="6">
                <AdminMemberPicker
                  v-model="form.linkedMemberUserId"
                  :enabled="canPickMember"
                  :label="t('newcomers.linkedMember')"
                  :disabled="!canManage"
                  density="comfortable"
                  explain-when-hidden
                />
              </v-col>
            </v-row>
            <v-textarea
              v-model="form.interest"
              :label="t('Interest')"
              :disabled="!canManage"
              rows="4"
              density="comfortable"
              variant="outlined"
            />
          </v-form>

          <AdminSection class="mt-2" :title="t('Follow-up records')" :level="3">
            <v-form @submit.prevent="addFollowUp">
              <v-row dense>
                <v-col cols="12" md="6">
                  <v-select
                    v-model="followUpForm.status"
                    :label="t('Status')"
                    :items="newcomerFollowUpStatusItems(t)"
                    :disabled="!canManage"
                    density="comfortable"
                    variant="outlined"
                  />
                </v-col>
                <v-col cols="12" md="6">
                  <v-text-field
                    v-model="followUpForm.plannedAt"
                    :label="t('Planned time')"
                    type="datetime-local"
                    :disabled="!canManage"
                    :error-messages="followUpErrors.plannedAt"
                    density="comfortable"
                    variant="outlined"
                  />
                </v-col>
              </v-row>
              <v-textarea
                v-model="followUpForm.note"
                :label="t('Follow-up note')"
                :disabled="!canManage"
                :error-messages="followUpErrors.note"
                rows="3"
                density="comfortable"
                variant="outlined"
              />
              <v-btn
                type="submit"
                variant="outlined"
                :disabled="!canManage || followUpMutation.isPending.value"
                :loading="followUpMutation.isPending.value"
              >
                {{ t("Add follow-up") }}
              </v-btn>
            </v-form>

            <v-alert
              v-if="followUpsRefreshErrorMessage"
              type="warning"
              variant="tonal"
              density="compact"
              class="mt-4"
            >
              <div class="d-flex align-center justify-space-between ga-3">
                <span>{{ followUpsRefreshErrorMessage }}</span>
                <v-btn size="small" variant="text" @click="followUpsQuery.refetch()">
                  {{ t("common.refresh") }}
                </v-btn>
              </div>
            </v-alert>
            <AdminDataState
              class="mt-4"
              :pending="followUpsQuery.isPending.value"
              :error-message="followUpsInitialErrorMessage"
              :empty="followUps.length === 0"
              :empty-title="t('No follow-ups recorded.')"
              empty-icon="mdi-account-clock-outline"
              :retry-label="t('common.refresh')"
              @retry="followUpsQuery.refetch()"
            >
              <ul class="newcomer-follow-ups">
                <li
                  v-for="followUp in followUps"
                  :key="followUp.id"
                  class="newcomer-follow-ups__row"
                >
                  <div class="newcomer-follow-ups__head">
                    <span class="font-weight-medium">{{ followUp.authorName || t("Admin") }}</span>
                    <AdminStatusBadge
                      :label="newcomerFollowUpStatusLabel(t, followUp.status)"
                      :tone="newcomerFollowUpStatusTone(followUp.status)"
                    />
                  </div>
                  <p class="newcomer-follow-ups__note">{{ followUp.note }}</p>
                </li>
              </ul>
            </AdminDataState>
          </AdminSection>
        </div>

        <div class="admin-drawer-footer d-flex justify-end ga-2 mt-6 mx-n6 mb-n6 px-6 pb-6">
          <v-btn variant="text" @click="handleDrawerUpdate(false)">
            {{ t("common.cancel") }}
          </v-btn>
          <v-btn
            type="submit"
            form="newcomer-profile-form"
            color="primary"
            :disabled="!canSave || updateMutation.isPending.value"
            :loading="updateMutation.isPending.value"
          >
            {{ t("common.save") }}
          </v-btn>
        </div>
      </div>
    </AdminResponsiveDrawer>
    <AdminConfirmDialog
      v-model="dirtyGuard.confirmOpen.value"
      :title="t('action.unsavedTitle')"
      :message="t('action.unsavedMessage')"
      :confirm-label="t('action.discard')"
      :cancel-label="t('action.keepEditing')"
      confirm-color="warning"
      @confirm="dirtyGuard.confirmDiscard"
      @cancel="dirtyGuard.cancelDiscard"
    />
  </div>
</template>

<style scoped>
/* The footer rests at the drawer's foot even when the record is short. */
.newcomer-drawer {
  min-height: 100%;
}

.newcomer-follow-ups {
  margin: 0;
  padding: 0;
  list-style: none;
}

.newcomer-follow-ups__row {
  padding-block: var(--mbc-space-md);
  border-top: 1px solid var(--mbc-line);
}

.newcomer-follow-ups__row:first-child {
  border-top: 0;
}

.newcomer-follow-ups__head {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-md);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
}

.newcomer-follow-ups__note {
  margin: var(--mbc-space-xs) 0 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
