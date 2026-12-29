<script setup lang="ts">
import type { MemberListItem, MemberProfile } from "@mbc/api-contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import { formatApiErrorMessage, isApiRequestError } from "@/core/api/api_errors";
import { createMember, getMember, updateMember } from "@/core/api/members";
import { renewRefusedSubmission } from "@/core/api/submission_id";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import {
  useDrawerDirtyGuard,
  type SentFormValues
} from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";
import { useAdminCreateDeepLink } from "@/core/navigation/use_admin_create_deep_link";
import { useAdminResourceDeepLink } from "@/core/navigation/use_admin_resource_deep_link";
import AdminDeepLinkState from "@/core/ui/AdminDeepLinkState.vue";
import {
  refreshAdminNameOptions,
  useGroupNameOptions
} from "@/core/query/use_admin_name_options";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";

import MemberEditorDrawer from "../components/MemberEditorDrawer.vue";
import MemberResults from "../components/MemberResults.vue";
import { useMemberListQuery } from "../composables/use_member_list_query";
import { memberGroupLabel, memberStatusItems } from "../member_presenters";
import {
  createMemberEditorForm,
  isValidOptionalYear,
  loadMemberEditorForm,
  memberCreatePayloadFromForm,
  memberPayloadFromForm,
  resetMemberEditorForm,
  type MemberDetailsPayload,
  type MemberSaveField
} from "../member_workspace_models";

type MemberSaveIntent = { sent: SentFormValues } & (
  | { contextVersion: number; memberId: string; payload: MemberDetailsPayload }
  | {
      contextVersion: number;
      memberId: null;
      payload: ReturnType<typeof memberCreatePayloadFromForm>;
    }
);

const queryClient = useQueryClient();
const authStore = useAdminAuthStore();
const { t } = useI18n();
const toast = useAdminToast();
const selectedMember = ref<MemberProfile | null>(null);
const drawer = ref(false);
const drawerTitle = ref("");
const isCreating = ref(false);
const detailLoading = ref(false);
const detailError = ref<unknown>(null);
const detailMemberId = ref<string | null>(null);
const commandErrorMessage = ref("");
let detailRequestVersion = 0;
let editorContextVersion = 0;
const reportFailure = useCommandFailure(t);

const form = reactive(createMemberEditorForm());
const editor = useDrawerDirtyGuard({ drawer, forms: { member: () => form } });
const editorDrawer = editor.drawer;
const {
  filters,
  members,
  membersQuery,
  initialError,
  refreshError,
  filterState,
  pages,
  refreshList
} = useMemberListQuery(queryClient);
const canReadGroups = computed(() => authStore.can("groups:read"));
const { options: groupOptions, query: groupNamesQuery } =
  useGroupNameOptions(canReadGroups);
const groupNames = computed(() =>
  groupNamesQuery.data.value
    ? new Map(groupOptions.value.map((group) => [group.value, group.title]))
    : null
);

const saveMutation = useMutation({
  mutationFn: (intent: MemberSaveIntent) =>
    intent.memberId === null
      ? createMember(intent.payload)
      : updateMember(intent.memberId, intent.payload),
  onMutate: (intent) => {
    if (saveIsOpen(intent)) commandErrorMessage.value = "";
  },
  onSuccess: async (member, intent) => {
    toast.success(t("action.saved"));
    if (saveIsOpen(intent)) showSavedMember(member, intent.sent);
    void refreshAdminNameOptions(queryClient);
    await queryClient.invalidateQueries({ queryKey: ["members"] });
  },
  // A create keeps its submission id, so saving again cannot add a second
  // member. A refusal that says the list is out of date reloads it behind
  // the drawer; when this id already added another member, the form keeps
  // what was typed under a new id.
  onError: async (error, intent) => {
    reportFailure(
      error,
      saveIsOpen(intent),
      (message) => (commandErrorMessage.value = message)
    );
    if (intent.memberId === null) {
      renewRefusedSubmission(form, intent.payload.clientRequestId, error);
    }
    if (isApiRequestError(error) && error.nextAction === "refresh") {
      await queryClient.invalidateQueries({ queryKey: ["members"] });
    }
  }
});

const canManage = computed(() => authStore.can("users:manage"));
const memberCheck = useFormCheck<MemberSaveField>(() => ({
  email: form.email.trim() ? null : t("form.required"),
  displayName: form.displayName.trim() ? null : t("form.required"),
  roles: form.roles.length > 0 ? null : t("form.choose"),
  faithStartYear: isValidOptionalYear(form.faithStartYear)
    ? null
    : t("members.yearInvalid"),
  baptizedYear: isValidOptionalYear(form.baptizedYear)
    ? null
    : t("members.yearInvalid")
}));
const memberErrors = memberCheck.errors;
const listErrorMessage = computed(() =>
  initialError.value
    ? formatApiErrorMessage(initialError.value, t)
    : ""
);
const refreshErrorMessage = computed(() =>
  refreshError.value
    ? formatApiErrorMessage(refreshError.value, t, t("members.refreshFailed"))
    : ""
);
const detailErrorMessage = computed(() =>
  detailError.value
    ? formatApiErrorMessage(detailError.value, t)
    : ""
);
const saving = computed(() => saveMutation.isPending.value);

const deepLink = useAdminResourceDeepLink(getMember, (member) =>
  editor.requestLeave(() => {
    beginEditorContext();
    applyMember(member);
  })
);
useAdminCreateDeepLink(newMember, () => canManage.value);

async function openMember(member: MemberListItem) {
  detailMemberId.value = member.id;
  await loadMemberDetail(member.id, member.displayName);
}

async function retryMemberDetail() {
  if (detailMemberId.value) {
    await loadMemberDetail(detailMemberId.value, drawerTitle.value);
  }
}

async function loadMemberDetail(memberId: string, title: string) {
  const requestVersion = ++detailRequestVersion;
  selectedMember.value = null;
  isCreating.value = false;
  drawerTitle.value = title;
  detailError.value = null;
  detailLoading.value = true;
  beginEditorContext();
  resetMemberEditorForm(form);
  editor.markClean();
  drawer.value = true;
  try {
    const member = await getMember(memberId);
    if (requestVersion === detailRequestVersion) {
      applyMember(member);
    }
  } catch (error) {
    if (requestVersion === detailRequestVersion) {
      detailError.value = error;
    }
  } finally {
    if (requestVersion === detailRequestVersion) {
      detailLoading.value = false;
    }
  }
}

/**
 * Whether the drawer shows what a save was sent for: that new member, or the
 * member, also when closed and opened again since.
 */
function saveIsOpen(intent: MemberSaveIntent) {
  return (
    drawer.value &&
    (intent.memberId === null
      ? intent.contextVersion === editorContextVersion
      : intent.memberId === detailMemberId.value)
  );
}

function showSavedMember(member: MemberProfile, sent: SentFormValues) {
  // Details still being read may be older than this answer.
  detailRequestVersion += 1;
  detailLoading.value = false;
  detailError.value = null;
  selectedMember.value = member;
  isCreating.value = false;
  detailMemberId.value = member.id;
  drawerTitle.value = member.displayName;
  editor.refill("member", () => loadMemberEditorForm(form, member), sent);
}

function applyMember(member: MemberProfile) {
  selectedMember.value = member;
  isCreating.value = false;
  detailMemberId.value = member.id;
  drawerTitle.value = member.displayName;
  detailError.value = null;
  loadMemberEditorForm(form, member);
  editor.markClean();
  drawer.value = true;
}

function newMember() {
  selectedMember.value = null;
  isCreating.value = true;
  detailMemberId.value = null;
  drawerTitle.value = t("New member");
  detailError.value = null;
  detailLoading.value = false;
  beginEditorContext();
  resetMemberEditorForm(form);
  editor.markClean();
  drawer.value = true;
}

function beginEditorContext() {
  editorContextVersion += 1;
  commandErrorMessage.value = "";
  memberCheck.reset();
}

function saveMember() {
  if (
    !canManage.value ||
    saveMutation.isPending.value ||
    (!selectedMember.value && !isCreating.value) ||
    !memberCheck.check()
  ) {
    return;
  }
  const sent = editor.values("member");
  saveMutation.mutate(
    selectedMember.value
      ? {
          sent,
          contextVersion: editorContextVersion,
          memberId: selectedMember.value.id,
          payload: memberPayloadFromForm(form)
        }
      : {
          sent,
          contextVersion: editorContextVersion,
          memberId: null,
          payload: memberCreatePayloadFromForm(form)
        }
  );
}

watch(drawer, (open) => {
  if (!open) {
    detailRequestVersion += 1;
    editorContextVersion += 1;
    commandErrorMessage.value = "";
  }
});
</script>

<template>
  <div>
    <AdminDeepLinkState
      :pending="deepLink.pending.value"
      :error-message="deepLink.error.value ? t('nav.openResourceFailed') : ''"
      :retry-label="t('common.refresh')"
      @retry="deepLink.retry"
    />
    <AdminPageHeader :title="t('nav.members')" :subtitle="t('members.pageSubtitle')">
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="membersQuery.isFetching.value"
          @refresh="refreshList"
        />
        <v-btn v-if="canManage" color="primary" prepend-icon="mdi-plus" @click="newMember">
          {{ t("New member") }}
        </v-btn>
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
          :items="memberStatusItems(t, t('common.all'))"
        />
        <AdminFilterSelect
          v-if="canReadGroups"
          v-model="filters.fellowshipGroupId"
          picker
          :label="t('Group')"
          :items="[{ title: t('filters.allGroups'), value: '' }, ...groupOptions]"
          :no-data-text="t('filters.noMatches')"
        />
        <template #meta>
          <AdminShownCount :count="members.length" :more="pages.more" />
        </template>
      </AdminFilterBar>
      <v-divider />
      <MemberResults
        :filter-state="filterState"
        :members="members"
        :pages="pages"
        :pending="membersQuery.isPending.value"
        :error-message="listErrorMessage"
        :refresh-error-message="refreshErrorMessage"
        :group-names="groupNames"
        :show-group="canReadGroups"
        @open="openMember"
        @retry="refreshList"
      />
    </v-card>

    <MemberEditorDrawer
      v-model="editorDrawer"
      :title="drawerTitle"
      :member="selectedMember"
      :creating="isCreating"
      :form="form"
      :detail-loading="detailLoading"
      :detail-error-message="detailErrorMessage"
      :command-error-message="commandErrorMessage"
      :can-manage="canManage"
      :errors="memberErrors"
      :saving="saving"
      :group-name="canReadGroups && selectedMember ? memberGroupLabel(t, selectedMember.fellowshipGroupId, groupNames) : null"
      @retry="retryMemberDetail"
      @save="saveMember"
    />
    <AdminUnsavedChangesDialog :guard="editor" />
  </div>
</template>
