<script setup lang="ts">
import AdminContactNotes from "@/core/contact/AdminContactNotes.vue";
import AdminContactStatus from "@/core/contact/AdminContactStatus.vue";
import { contactIsDue } from "@/core/contact/contact_record";
import { useI18n } from "@/core/i18n/i18n";
import AdminCopyButton from "@/core/ui/AdminCopyButton.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminMemberPicker from "@/core/ui/AdminMemberPicker.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";

import NewcomerFiltersCard from "../components/NewcomerFiltersCard.vue";
import NewcomerResults from "../components/NewcomerResults.vue";
import { useNewcomerPage } from "../composables/use_newcomer_page";
import {
  newcomerContactLine,
  newcomerIsOpen,
  newcomerStatusItems,
  newcomerStatusLabel,
  newcomerStatusTone
} from "../newcomer_presenters";

const { t } = useI18n();
const {
  canManage,
  canPickMember,
  canSave,
  contactForm,
  drawer,
  editor,
  filterState,
  filters,
  followUps,
  followUpsInitialErrorMessage,
  followUpsQuery,
  followUpsRefreshErrorMessage,
  form,
  newcomers,
  newcomersQuery,
  pages,
  listErrorMessage,
  listRefreshErrorMessage,
  mutationErrorMessage,
  openNewcomer,
  refreshList,
  saveMutation,
  saveNewcomer,
  selectedNewcomer
} = useNewcomerPage();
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
        :has-more="pages.more"
      />
      <v-divider />
      <NewcomerResults
        :filter-state="filterState"
        :newcomers="newcomers"
        :pages="pages"
        :pending="newcomersQuery.isPending.value"
        :error-message="listErrorMessage"
        :refresh-error-message="listRefreshErrorMessage"
        @open="openNewcomer"
        @retry="refreshList"
      />
    </v-card>

    <AdminResponsiveDrawer v-model="drawer" :desktop-width="640">
      <div v-if="selectedNewcomer" class="newcomer-drawer d-flex flex-column pa-6">
        <div class="flex-grow-1">
          <AdminDrawerHeader
            :title="selectedNewcomer.displayName"
            :subtitle="newcomerContactLine(selectedNewcomer) || t('common.notSet')"
            :close-label="t('common.close')"
            @close="drawer = false"
          >
            <template #meta>
              <div class="d-flex align-center ga-1">
                <AdminStatusBadge
                  v-if="
                    newcomerIsOpen(selectedNewcomer.status) &&
                    contactIsDue(selectedNewcomer.nextFollowUpAt)
                  "
                  :label="t('contact.due')"
                  tone="warning"
                />
                <AdminStatusBadge
                  v-else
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
            <AdminContactStatus
              v-model="form.status"
              :items="newcomerStatusItems(t)"
              :disabled="!canManage || saveMutation.isPending.value"
            />
            <v-row dense>
              <v-col cols="12" sm="6">
                <v-text-field
                  v-model="form.assigneeName"
                  :label="t('contact.assignee')"
                  :disabled="!canManage || saveMutation.isPending.value"
                  density="comfortable"
                  variant="outlined"
                />
              </v-col>
              <v-col cols="12" sm="6">
                <v-text-field
                  v-model="form.nextContactDay"
                  :label="t('Next follow-up')"
                  type="date"
                  clearable
                  :disabled="!canManage || saveMutation.isPending.value"
                  density="comfortable"
                  variant="outlined"
                />
              </v-col>
            </v-row>
            <AdminContactNotes
              v-model:note="contactForm.note"
              :contacts="followUps"
              :can-write="canManage"
              :disabled="saveMutation.isPending.value"
              :pending="followUpsQuery.isPending.value"
              :error-message="followUpsInitialErrorMessage"
              :refresh-error-message="followUpsRefreshErrorMessage"
              @retry="followUpsQuery.refetch()"
            />

            <AdminSection class="mt-6" :title="t('newcomers.details')" :level="3">
              <v-textarea
                v-model="form.interest"
                :label="t('Interest')"
                :disabled="!canManage || saveMutation.isPending.value"
                rows="2"
                auto-grow
                density="comfortable"
                variant="outlined"
              />
              <v-row dense>
                <v-col cols="12" sm="6">
                  <v-text-field
                    v-model="form.preferredLanguage"
                    :label="t('Preferred language')"
                    :disabled="!canManage || saveMutation.isPending.value"
                    density="comfortable"
                    variant="outlined"
                  />
                </v-col>
                <v-col cols="12" sm="6">
                  <AdminMemberPicker
                    v-model="form.linkedMemberUserId"
                    :enabled="canPickMember"
                    :label="t('newcomers.linkedMember')"
                    :disabled="!canManage || saveMutation.isPending.value"
                    density="comfortable"
                    explain-when-hidden
                  />
                </v-col>
              </v-row>
            </AdminSection>
          </v-form>
        </div>

        <div class="admin-drawer-footer d-flex justify-end ga-2 mt-6 mx-n6 mb-n6 px-6 pb-6">
          <v-btn variant="text" @click="drawer = false">
            {{ t("common.cancel") }}
          </v-btn>
          <v-btn
            type="submit"
            form="newcomer-profile-form"
            color="primary"
            :disabled="!canSave"
            :loading="saveMutation.isPending.value"
          >
            {{ t("common.save") }}
          </v-btn>
        </div>
      </div>
    </AdminResponsiveDrawer>
    <AdminUnsavedChangesDialog :guard="editor" />
  </div>
</template>

<style scoped>
/* The footer rests at the drawer's foot even when the record is short. */
.newcomer-drawer {
  min-height: 100%;
}
</style>
