<script setup lang="ts">
import type {
  CareRequestAdmin,
  CareRequestUpdateRequest
} from "@mbc/api-contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref } from "vue";

import {
  formatApiErrorMessage,
  isApiRequestError
} from "@/core/api/api_errors";
import {
  createCareFollowUp,
  getCareRequest,
  listCareAssignees,
  listCareFollowUps,
  updateCareRequest
} from "@/core/api/care";
import { renewRefusedSubmission } from "@/core/api/submission_id";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import {
  changedFields,
  createContactNoteForm,
  saveContact,
  type ContactNoteForm
} from "@/core/contact/contact_record";
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import {
  useDrawerDirtyGuard,
  type SentFormValues
} from "@/core/ui/use_drawer_dirty_guard";

import CareRequestDrawer from "../components/CareRequestDrawer.vue";
import CareRequestResults from "../components/CareRequestResults.vue";
import { careStatusItems } from "../care_presenters";
import { useCareListQuery } from "../composables/use_care_list_query";
import {
  careRequestEditorForm,
  careRequestPayloadFromForm
} from "../care_workspace_models";

type SaveIntent = {
  requestId: string;
  note: ContactNoteForm | null;
  changes: CareRequestUpdateRequest | null;
  sent: SentFormValues;
};

const queryClient = useQueryClient();
const authStore = useAdminAuthStore();
const { t } = useI18n();
const toast = useAdminToast();

const {
  filterState,
  filters,
  initialError,
  pages,
  refreshError,
  requests,
  requestsQuery
} = useCareListQuery();
const selectedRequest = ref<CareRequestAdmin | null>(null);
const form = reactive(careRequestEditorForm());
const contactForm = reactive(createContactNoteForm());
const saveErrorMessage = ref("");
const reportFailure = useCommandFailure(t);

const assigneesQuery = useQuery({
  queryKey: ["care-assignees"],
  queryFn: listCareAssignees
});
const followUpsQuery = useQuery({
  queryKey: computed(() => ["care-follow-ups", selectedRequest.value?.id]),
  queryFn: () => listCareFollowUps(selectedRequest.value!.id),
  enabled: computed(() => Boolean(selectedRequest.value))
});

const saveMutation = useMutation({
  onMutate: () => {
    saveErrorMessage.value = "";
  },
  mutationFn: ({ requestId, note, changes }: SaveIntent) =>
    saveContact({
      addNote: note && (() => createCareFollowUp(requestId, note)),
      onNoteAdded: () => {
        // Unless another request's note is being written by now.
        if (contactForm.clientRequestId === note?.clientRequestId) {
          resetContactForm();
        }
        void reloadFollowUps();
      },
      update: changes && (() => updateCareRequest(requestId, changes)),
      read: () => getCareRequest(requestId)
    }),
  onSuccess: async (request, { requestId, sent }) => {
    toast.success(t("action.saved"));
    showSavedRequest(request, sent);
    await queryClient.invalidateQueries({ queryKey: ["care-requests"] });
    // When it could not be read back, the reloaded list may still hold it.
    showSavedRequest(
      request ?? requests.value.find(({ id }) => id === requestId),
      sent
    );
  },
  // The note keeps its submission id, so saving again cannot add it twice.
  // A refusal that says the page is out of date reloads the requests and the
  // history; when this id already added another note, the form keeps its text
  // under a new id.
  onError: async (error, { requestId, note }) => {
    if (note) renewRefusedSubmission(contactForm, note.clientRequestId, error);
    reportFailure(
      error,
      requestId === selectedRequest.value?.id,
      (message) => (saveErrorMessage.value = message)
    );
    if (isApiRequestError(error) && error.nextAction === "refresh") {
      await queryClient.invalidateQueries({ queryKey: ["care-requests"] });
      await reloadFollowUps();
    }
  }
});

const assignees = computed(() => assigneesQuery.data.value ?? []);
const followUps = computed(() => followUpsQuery.data.value ?? []);
const canManage = computed(() => authStore.can("care:manage"));
const drawer = computed({
  get: () => Boolean(selectedRequest.value),
  set: (value: boolean) => {
    if (!value) {
      saveErrorMessage.value = "";
      selectedRequest.value = null;
    }
  }
});
const editor = useDrawerDirtyGuard({
  drawer,
  forms: { request: () => form, contact: () => contactForm }
});
const editorDrawer = editor.drawer;
const canSave = computed(
  () =>
    Boolean(selectedRequest.value && canManage.value) &&
    editor.isDirty.value &&
    !saveMutation.isPending.value
);
const listErrorMessage = computed(() =>
  formatApiErrorMessage(initialError.value, t)
);
const listRefreshErrorMessage = computed(() =>
  formatApiErrorMessage(refreshError.value, t)
);
const assigneesErrorMessage = computed(() =>
  assigneesQuery.error.value
    ? formatApiErrorMessage(assigneesQuery.error.value, t)
    : ""
);
const followUpsErrorMessage = computed(() =>
  followUpsQuery.data.value === undefined
    ? formatApiErrorMessage(followUpsQuery.error.value, t)
    : ""
);
const followUpsRefreshErrorMessage = computed(() =>
  followUpsQuery.data.value !== undefined
    ? formatApiErrorMessage(followUpsQuery.error.value, t)
    : ""
);

/** The saved request, if it is the one open now, also when opened since. */
function showSavedRequest(
  request: CareRequestAdmin | null | undefined,
  sent: SentFormValues
) {
  if (!request || selectedRequest.value?.id !== request.id) return;
  selectedRequest.value = request;
  editor.refill("request", () => fillForm(request), sent);
}

function fillForm(request: CareRequestAdmin) {
  Object.assign(form, careRequestEditorForm(request));
}

function openRequest(request: CareRequestAdmin) {
  saveErrorMessage.value = "";
  selectedRequest.value = request;
  fillForm(request);
  resetContactForm();
  editor.markClean("request");
}

function resetContactForm() {
  Object.assign(contactForm, createContactNoteForm());
  editor.markClean("contact");
}

function reloadFollowUps() {
  return queryClient.invalidateQueries({ queryKey: ["care-follow-ups"] });
}

function saveCareRequest() {
  const request = selectedRequest.value;
  if (!request || !canSave.value) return;
  const note = contactForm.note.trim();
  const changes = changedFields(
    careRequestPayloadFromForm(form),
    careRequestPayloadFromForm(careRequestEditorForm(request))
  );
  if (!note && !changes) return;
  saveMutation.mutate({
    requestId: request.id,
    note: note ? { clientRequestId: contactForm.clientRequestId, note } : null,
    changes,
    sent: editor.values("request")
  });
}
</script>

<template>
  <div>
    <AdminPageHeader
      :title="t('nav.care')"
      :subtitle="t('Care request assignment, privacy, follow-up, and audit queue.')"
    >
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="requestsQuery.isFetching.value"
          @refresh="requestsQuery.refetch()"
        />
      </template>
    </AdminPageHeader>

    <v-card class="mt-4">
      <AdminFilterBar class="pa-4" :state="filterState">
        <template #search>
          <v-text-field
            v-model="filters.query"
            :placeholder="t('Search')"
            :aria-label="t('Search')"
            prepend-inner-icon="mdi-magnify"
            density="compact"
            variant="outlined"
            hide-details
          />
        </template>
        <AdminFilterSelect
          v-model="filters.status"
          :label="t('Status')"
          :items="careStatusItems(t, t('common.all'))"
        />
        <template #meta>
          <AdminShownCount :count="requests.length" :more="pages.more" />
        </template>
      </AdminFilterBar>
      <v-divider />
      <CareRequestResults
        :filter-state="filterState"
        :requests="requests"
        :pages="pages"
        :pending="requestsQuery.isPending.value"
        :error-message="listErrorMessage"
        :refresh-error-message="listRefreshErrorMessage"
        @open="openRequest"
        @retry="requestsQuery.refetch()"
      />
    </v-card>

    <CareRequestDrawer
      v-model="editorDrawer"
      :request="selectedRequest"
      :form="form"
      v-model:note="contactForm.note"
      :assignees="assignees"
      :follow-ups="followUps"
      :can-manage="canManage"
      :can-save="canSave"
      :saving="saveMutation.isPending.value"
      :assignees-loading="assigneesQuery.isFetching.value"
      :assignees-error-message="assigneesErrorMessage"
      :follow-ups-loading="followUpsQuery.isPending.value"
      :follow-ups-error-message="followUpsErrorMessage"
      :follow-ups-refresh-error-message="followUpsRefreshErrorMessage"
      :save-error-message="saveErrorMessage"
      @save="saveCareRequest"
      @retry-assignees="assigneesQuery.refetch()"
      @retry-follow-ups="followUpsQuery.refetch()"
    />
    <AdminUnsavedChangesDialog :guard="editor" />
  </div>
</template>
