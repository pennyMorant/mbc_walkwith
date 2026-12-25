<script setup lang="ts">
import type {
  CareFollowUpCreateRequest,
  CareRequestAdmin,
  CareRequestUpdateRequest
} from "@mbc/api-contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref } from "vue";

import {
  formatApiErrorMessage,
  isApiRequestError
} from "@/core/api/api_errors";
import { renewRefusedSubmission } from "@/core/api/submission_id";
import { requireSelected } from "@/core/actions/action_guard";
import {
  createCareFollowUp,
  getCareRequest,
  listCareAssignees,
  listCareFollowUps,
  listCareRequests,
  updateCareRequest,
  type CareRequestFilters
} from "@/core/api/care";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import { useAdminFilters } from "@/core/ui/use_admin_filters";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";

import CareRequestDrawer from "../components/CareRequestDrawer.vue";
import CareRequestResults from "../components/CareRequestResults.vue";
import { careStatusItems } from "../care_presenters";
import {
  careFilterSnapshot,
  careFollowUpPayloadFromForm,
  careRequestPayloadFromForm,
  createCareFollowUpEditorForm,
  createCareRequestEditorForm,
  dateTimeInputToIso,
  loadCareRequestEditorForm,
  resetCareFollowUpEditorForm,
  type CareFilterDraft
} from "../care_workspace_models";

const queryClient = useQueryClient();
const authStore = useAdminAuthStore();
const { t } = useI18n();
const toast = useAdminToast();

const createCareFilters = (): CareFilterDraft => ({ query: "", status: "" });
const filters = reactive(createCareFilters());
const filterState = useAdminFilters({
  form: filters,
  defaults: createCareFilters,
  snapshot: (draft: CareFilterDraft): CareRequestFilters =>
    careFilterSnapshot(draft),
  searchKeys: ["query"]
});
const appliedFilters = filterState.applied;
const selectedRequest = ref<CareRequestAdmin | null>(null);
const form = reactive(createCareRequestEditorForm());
const followUpForm = reactive(createCareFollowUpEditorForm());
const updateErrorMessage = ref("");
const followUpErrorMessage = ref("");
let careContextVersion = 0;

type CareUpdateIntent = {
  requestId: string;
  contextVersion: number;
  payload: CareRequestUpdateRequest;
};

type CareFollowUpIntent = {
  requestId: string;
  contextVersion: number;
  payload: CareFollowUpCreateRequest;
};

const {
  query: requestsQuery,
  rows: requests,
  pages
} = usePagedListQuery({
  queryKey: () => ["care-requests", appliedFilters.value] as const,
  readPage: ([, filterSnapshot], cursor) =>
    listCareRequests({ ...filterSnapshot, cursor })
});
const assigneesQuery = useQuery({
  queryKey: ["care-assignees"],
  queryFn: listCareAssignees
});
const followUpsQuery = useQuery({
  queryKey: computed(() => ["care-follow-ups", selectedRequest.value?.id]),
  queryFn: () => listCareFollowUps(selectedRequest.value!.id),
  enabled: computed(() => Boolean(selectedRequest.value))
});

const updateMutation = useMutation({
  onMutate: (intent: CareUpdateIntent) => {
    updateErrorMessage.value = "";
    return intent;
  },
  mutationFn: (intent: CareUpdateIntent) =>
    updateCareRequest(intent.requestId, intent.payload),
  onSuccess: async (request, _variables, context) => {
      toast.success(t("action.saved"));
    if (isCurrentCareContext(context)) {
      selectedRequest.value = request;
      loadCareRequestEditorForm(form, request);
      editor.markClean("request");
    }
    await queryClient.invalidateQueries({ queryKey: ["care-requests"] });
    await queryClient.invalidateQueries({ queryKey: ["care-follow-ups"] });
  },
  onError: (error, _variables, context) => {
    if (isCurrentCareContext(context)) {
      updateErrorMessage.value = formatApiErrorMessage(error, t);
    }
  }
});

const followUpMutation = useMutation({
  onMutate: (intent: CareFollowUpIntent) => {
    followUpErrorMessage.value = "";
    return intent;
  },
  mutationFn: (intent: CareFollowUpIntent) =>
    createCareFollowUp(intent.requestId, intent.payload),
  onSuccess: async (_followUp, _variables, context) => {
      toast.success(t("action.saved"));
    if (isCurrentCareContext(context)) {
      resetCareFollowUpEditorForm(followUpForm);
      editor.markClean("followUp");
      followUpCheck.reset();
    }
    await queryClient.invalidateQueries({ queryKey: ["care-requests"] });
    await queryClient.invalidateQueries({ queryKey: ["care-follow-ups"] });
    // A follow-up can move the request on, also out of the filtered list;
    // saving the request must not send its earlier status back.
    if (!context || !isCurrentCareContext(context)) {
      return;
    }
    const current = await getCareRequest(context.requestId);
    if (isCurrentCareContext(context)) {
      selectedRequest.value = current;
      editor.refill("request", () => loadCareRequestEditorForm(form, current));
    }
  },
  // The form keeps its submission id, so adding again cannot add a second
  // follow-up. A refusal that says the page is out of date reloads the
  // request and its follow-ups; when this id already added another
  // follow-up, the form keeps its text under a new id.
  onError: async (error, intent, context) => {
    renewRefusedSubmission(followUpForm, intent.payload.clientRequestId, error);
    if (isCurrentCareContext(context)) {
      followUpErrorMessage.value = formatApiErrorMessage(error, t);
    }
    if (isApiRequestError(error) && error.nextAction === "refresh") {
      await queryClient.invalidateQueries({ queryKey: ["care-requests"] });
      await queryClient.invalidateQueries({ queryKey: ["care-follow-ups"] });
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
      closeRequest();
    }
  }
});
const editor = useDrawerDirtyGuard({
  drawer,
  forms: { request: () => form, followUp: () => followUpForm }
});
const editorDrawer = editor.drawer;
const canSave = computed(() => Boolean(selectedRequest.value && canManage.value));
// A planned follow-up needs its planned time.
const followUpCheck = useFormCheck(() => ({
  note: followUpForm.note.trim() ? null : t("form.required"),
  plannedAt:
    followUpForm.status !== "planned" ||
    dateTimeInputToIso(followUpForm.plannedAt) !== null
      ? null
      : t("form.required")
}));
const followUpErrors = followUpCheck.errors;
const listErrorMessage = computed(() =>
  requestsQuery.error.value
    ? formatApiErrorMessage(requestsQuery.error.value, t)
    : ""
);
const assigneesErrorMessage = computed(() =>
  assigneesQuery.error.value
    ? formatApiErrorMessage(assigneesQuery.error.value, t)
    : ""
);
const followUpsErrorMessage = computed(() =>
  followUpsQuery.error.value
    ? formatApiErrorMessage(followUpsQuery.error.value, t)
    : ""
);

function openRequest(request: CareRequestAdmin) {
  beginCareContext();
  selectedRequest.value = request;
  loadCareRequestEditorForm(form, request);
  editor.markClean();
}

function closeRequest() {
  beginCareContext();
  selectedRequest.value = null;
}

function beginCareContext() {
  careContextVersion += 1;
  updateErrorMessage.value = "";
  followUpErrorMessage.value = "";
  resetCareFollowUpEditorForm(followUpForm);
  followUpCheck.reset();
  updateMutation.reset();
  followUpMutation.reset();
}

function isCurrentCareContext(
  context: { requestId: string; contextVersion: number } | undefined
) {
  return Boolean(
    context &&
      context.contextVersion === careContextVersion &&
      context.requestId === selectedRequest.value?.id
  );
}

function saveCareRequest() {
  if (!canSave.value || updateMutation.isPending.value) {
    return;
  }
  const request = requireSelected(
    selectedRequest.value,
    t("No care request selected.")
  );
  updateMutation.mutate({
    requestId: request.id,
    contextVersion: careContextVersion,
    payload: careRequestPayloadFromForm(form)
  });
}

function addCareFollowUp() {
  if (
    !selectedRequest.value ||
    !canManage.value ||
    followUpMutation.isPending.value ||
    !followUpCheck.check()
  ) {
    return;
  }
  const request = requireSelected(
    selectedRequest.value,
    t("No care request selected.")
  );
  followUpMutation.mutate({
    requestId: request.id,
    contextVersion: careContextVersion,
    payload: careFollowUpPayloadFromForm(followUpForm)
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
        :requests="requests"
        :pages="pages"
        :pending="requestsQuery.isPending.value"
        :error-message="listErrorMessage"
        @open="openRequest"
        @retry="requestsQuery.refetch()"
      />
    </v-card>

    <CareRequestDrawer
      v-model="editorDrawer"
      :request="selectedRequest"
      :form="form"
      :follow-up-form="followUpForm"
      :assignees="assignees"
      :follow-ups="followUps"
      :can-manage="canManage"
      :can-save="canSave"
      :follow-up-errors="followUpErrors"
      :update-saving="updateMutation.isPending.value"
      :follow-up-saving="followUpMutation.isPending.value"
      :assignees-loading="assigneesQuery.isFetching.value"
      :assignees-error-message="assigneesErrorMessage"
      :follow-ups-loading="followUpsQuery.isPending.value"
      :follow-ups-error-message="followUpsErrorMessage"
      :update-error-message="updateErrorMessage"
      :follow-up-error-message="followUpErrorMessage"
      @save="saveCareRequest"
      @add-follow-up="addCareFollowUp"
      @retry-assignees="assigneesQuery.refetch()"
      @retry-follow-ups="followUpsQuery.refetch()"
    />
    <AdminUnsavedChangesDialog :guard="editor" />
  </div>
</template>
