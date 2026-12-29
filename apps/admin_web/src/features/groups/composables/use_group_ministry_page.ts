import type {
  GroupMembership,
  GroupMembershipStatus,
  LifePostVisibility,
  MinistryGroup,
  MinistryGroupStatus
} from "@mbc/api-contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { loadAllAdminListPages } from "@/core/api/list_pages";
import {
  addGroupMember,
  createGroup,
  listGroupApplications,
  listGroupMemberships,
  reviewGroupApplication,
  updateGroup,
  updateGroupMembership
} from "@/core/api/groups";
import { useAdminFilters } from "@/core/ui/use_admin_filters";
import { renewRefusedSubmission } from "@/core/api/submission_id";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { refreshAdminNameOptions } from "@/core/query/use_admin_name_options";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import {
  useDrawerDirtyGuard,
  type SentFormValues
} from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";
import {
  groupEditorPayload,
  type GroupApplicationReviewIntent,
  type GroupMembershipUpdateIntent,
  type GroupSaveIntent
} from "../group_workspace_models";
import { useGroupActivityWorkspace } from "./use_group_activity_workspace";
import { useGroupCatalogQuery } from "./use_group_catalog_query";
import { useGroupMutationFeedback } from "./use_group_mutation_feedback";

export function useGroupMinistryPage() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();
  const selectedGroup = ref<MinistryGroup | null>(null);
  const drawer = ref(false);
  const addMemberOpen = ref(false);
  const successMessage = ref("");
  const mutationFeedback = useGroupMutationFeedback(
    selectedGroup,
    successMessage,
    t,
    (scope) =>
      (scope !== "group-save" || drawer.value) &&
      (scope !== "membership-add" || addMemberOpen.value)
  );
  const editorCommandErrorMessage = mutationFeedback.messageFor("group-save");
  const applicationsCommandErrorMessage = mutationFeedback.messageFor(
    "application-review"
  );
  const membershipsCommandErrorMessage = mutationFeedback.messageFor(
    "membership-update"
  );
  const addMemberErrorMessage = mutationFeedback.messageFor("membership-add");
  const materialsCommandErrorMessage =
    mutationFeedback.messageFor("material-command");
  const attendanceCommandErrorMessage =
    mutationFeedback.messageFor("attendance-save");
  const successVisible = computed({
    get: () => successMessage.value.length > 0,
    set: (visible: boolean) => {
      if (!visible) {
        successMessage.value = "";
      }
    }
  });

  const {
    filters,
    groupsQuery,
    groups,
    initialError: groupsError,
    refreshError: groupsRefreshError,
    filterState: groupFilterState,
    pages: groupPages,
    refreshList: refreshGroups
  } = useGroupCatalogQuery(queryClient);
  const createMembershipFilters = () => ({
    status: "" as GroupMembershipStatus | "",
    query: ""
  });
  // Memberships are filtered in the page as the admin types, from the
  // group's loaded roster; the filter state only drives the bar.
  const membershipFilters = reactive(createMembershipFilters());
  const membershipFilterState = useAdminFilters({
    form: membershipFilters,
    defaults: createMembershipFilters,
    snapshot: (form: ReturnType<typeof createMembershipFilters>) => ({
      status: form.status,
      query: form.query.trim()
    }),
    searchKeys: ["query"]
  });

  const form = reactive({
    // Names one create submission: it stays while the admin retries a failed
    // or unanswered save, and the next new group has another.
    clientRequestId: crypto.randomUUID() as string,
    name: "",
    description: "",
    meetingTime: "",
    location: "",
    leaderName: "",
    visibility: "members" as LifePostVisibility,
    status: "draft" as MinistryGroupStatus,
    capacity: null as number | null
  });
  const editor = useDrawerDirtyGuard({ drawer, forms: { group: () => form } });
  const selectedGroupId = computed(() => selectedGroup.value?.id ?? null);
  const {
    query: applicationsQuery,
    rows: applications,
    pages: applicationPages
  } = usePagedListQuery({
    queryKey: () =>
      [
        "group-applications",
        selectedGroupId.value,
        { status: "submitted", limit: 100 }
      ] as const,
    enabled: () => Boolean(selectedGroupId.value),
    readPage: ([, groupId, query], cursor) =>
      listGroupApplications(groupId!, { ...query, cursor })
  });
  // The whole roster: attendance is taken from it, and it is filtered here.
  const membershipsQuery = useQuery({
    queryKey: computed(() => ["group-memberships", selectedGroupId.value]),
    enabled: computed(() => Boolean(selectedGroupId.value)),
    queryFn: ({ queryKey }) => {
      const groupId = queryKey[1] as string | null;
      return groupId
        ? loadAllAdminListPages(
            (cursor) => listGroupMemberships(groupId, { limit: 500, cursor }),
            (membership) => membership.userId
          )
        : Promise.resolve([] as GroupMembership[]);
    }
  });
  const canManage = computed(() => authStore.can("groups:manage"));
  const groupCheck = useFormCheck(() => ({
    name: form.name.trim() ? null : t("form.required")
  }));
  const memberships = computed(() => membershipsQuery.data.value ?? []);
  const filteredMemberships = computed(() => {
    const query = membershipFilters.query.trim().toLowerCase();
    return memberships.value.filter((membership) => {
      if (
        membershipFilters.status &&
        membership.status !== membershipFilters.status
      ) {
        return false;
      }
      return query.length === 0
        ? true
        : [
            membership.memberDisplayName,
            membership.memberEmail ?? "",
            membership.userId
          ]
            .join(" ")
            .toLowerCase()
            .includes(query);
    });
  });
  const activity = useGroupActivityWorkspace({
    selectedGroup,
    canManage,
    feedback: mutationFeedback,
    t
  });

  function assertManage() {
    if (!canManage.value) {
      throw new Error(t("Group manage access required"));
    }
  }

  async function refreshCanonicalGroup(
    groupId: string,
    fallback?: MinistryGroup
  ) {
    await queryClient.invalidateQueries({ queryKey: ["groups"] });
    if (selectedGroup.value?.id !== groupId) {
      return;
    }
    selectedGroup.value =
      groups.value.find((group) => group.id === groupId) ??
      fallback ??
      selectedGroup.value;
  }

  async function invalidateGroupQueries(...keys: string[]) {
    await Promise.all(
      keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] }))
    );
  }

  const saveMutation = useMutation({
    onMutate: (intent: GroupSaveIntent) =>
      mutationFeedback.begin("group-save", intent.groupId),
    mutationFn: (intent: GroupSaveIntent) => {
      if (!canManage.value || !intent.payload.name) {
        throw new Error(t("Group manage access required"));
      }
      return intent.groupId
        ? updateGroup(intent.groupId, intent.payload)
        : createGroup({
            ...intent.payload,
            clientRequestId: intent.clientRequestId
          });
    },
    onSuccess: async (group, intent, context) => {
      const wasCurrent = context && mutationFeedback.isCurrent(context);
      if (!mutationFeedback.succeed(context, t("Group saved."))) {
        toast.success(t("action.saved"));
      }
      if (wasCurrent) {
        // A drawer closed while the save ran stays closed.
        if (!intent.groupId && drawer.value) selectGroup(group, true);
      }
      showSavedGroup(group, intent.sent);
      void refreshAdminNameOptions(queryClient);
      await queryClient.invalidateQueries({ queryKey: ["groups"] });
      showSavedGroup(group, intent.sent);
    },
    // The form keeps its submission id, so saving again cannot add a second
    // group. When that id already created another group, the list reloads and
    // the form keeps what was typed under a new id.
    onError: (error, intent, context) => {
      if (renewRefusedSubmission(form, intent.clientRequestId, error)) {
        void queryClient.invalidateQueries({ queryKey: ["groups"] });
      }
      mutationFeedback.capture(error, intent, context);
    }
  });
  const reviewMutation = useMutation({
    onMutate: (intent: GroupApplicationReviewIntent) =>
      mutationFeedback.begin("application-review", intent.groupId),
    mutationFn: (intent: GroupApplicationReviewIntent) => {
      assertManage();
      return reviewGroupApplication(intent.groupId, intent.applicationId, {
        status: intent.status
      });
    },
    onSuccess: async (_application, intent, context) => {
      if (!mutationFeedback.succeed(context, t("Application updated."))) {
        toast.success(t("action.saved"));
      }
      await invalidateGroupQueries(
        "group-applications",
        "group-memberships",
        "group-attendance"
      );
      await refreshCanonicalGroup(intent.groupId);
    },
    onError: (error, variables, context) =>
      mutationFeedback.capture(error, variables, context)
  });
  const addMemberMutation = useMutation({
    onMutate: ({ groupId }: { groupId: string; userId: string }) =>
      mutationFeedback.begin("membership-add", groupId),
    mutationFn: ({ groupId, userId }: { groupId: string; userId: string }) => {
      assertManage();
      return addGroupMember(groupId, userId);
    },
    onSuccess: async (_membership, { groupId }, context) => {
      if (mutationFeedback.isCurrent(context)) addMemberOpen.value = false;
      if (!mutationFeedback.succeed(context, t("groups.memberAdded"))) {
        toast.success(t("action.saved"));
      }
      await invalidateGroupQueries("group-memberships", "group-attendance");
      await refreshCanonicalGroup(groupId);
    },
    onError: (error, variables, context) =>
      mutationFeedback.capture(error, variables, context)
  });
  const membershipMutation = useMutation({
    onMutate: (intent: GroupMembershipUpdateIntent) =>
      mutationFeedback.begin("membership-update", intent.groupId),
    mutationFn: (intent: GroupMembershipUpdateIntent) => {
      assertManage();
      return updateGroupMembership(intent.groupId, intent.userId, {
        status: intent.status
      });
    },
    onSuccess: async (_membership, intent, context) => {
      if (!mutationFeedback.succeed(context, t("Membership updated."))) {
        toast.success(t("action.saved"));
      }
      await invalidateGroupQueries("group-memberships", "group-attendance");
      await refreshCanonicalGroup(intent.groupId);
    },
    onError: (error, variables, context) =>
      mutationFeedback.capture(error, variables, context)
  });
  const savePending = computed(() => saveMutation.isPending.value);
  const reviewPending = computed(() => reviewMutation.isPending.value);
  const membershipMutationPending = computed(
    () => membershipMutation.isPending.value
  );
  const listErrorMessage = computed(() =>
    groupsError.value
      ? formatApiErrorMessage(groupsError.value, t)
      : ""
  );
  const listRefreshErrorMessage = computed(() =>
    groupsRefreshError.value
      ? formatApiErrorMessage(groupsRefreshError.value, t)
      : ""
  );
  const applicationsErrorMessage = queryErrorMessage(applicationsQuery, false);
  const applicationsRefreshErrorMessage = queryErrorMessage(
    applicationsQuery,
    true
  );
  const membershipsErrorMessage = queryErrorMessage(membershipsQuery, false);
  const membershipsRefreshErrorMessage = queryErrorMessage(
    membershipsQuery,
    true
  );
  const materialsErrorMessage = computed(() =>
    formatApiErrorMessage(activity.materialsInitialError.value, t)
  );
  const materialsRefreshErrorMessage = computed(() =>
    formatApiErrorMessage(activity.materialsRefreshError.value, t)
  );
  const attendanceErrorMessage = queryErrorMessage(
    activity.attendance.attendanceQuery,
    false
  );
  const attendanceRefreshErrorMessage = queryErrorMessage(
    activity.attendance.attendanceQuery,
    true
  );

  function queryErrorMessage(
    query: { data: { value: unknown }; error: { value: unknown } },
    forRefresh: boolean
  ) {
    return computed(() => {
      const hasData = query.data.value !== undefined;
      return hasData === forRefresh
        ? formatApiErrorMessage(query.error.value, t)
        : "";
    });
  }

  function saveGroup() {
    if (
      !canManage.value ||
      saveMutation.isPending.value ||
      !groupCheck.check()
    ) {
      return;
    }
    saveMutation.mutate({
      groupId: selectedGroup.value?.id ?? null,
      clientRequestId: form.clientRequestId,
      payload: groupEditorPayload(form),
      sent: editor.values("group")
    });
  }

  function reviewApplication(
    applicationId: string,
    status: "approved" | "declined"
  ) {
    const groupId = selectedGroup.value?.id;
    if (!groupId || !canManage.value || reviewMutation.isPending.value) return;
    reviewMutation.mutate({ groupId, applicationId, status });
  }

  function openAddMember() {
    mutationFeedback.clear("membership-add");
    addMemberOpen.value = true;
  }

  function addMember(userId: string) {
    const groupId = selectedGroup.value?.id;
    if (!groupId || !canManage.value || addMemberMutation.isPending.value) {
      return;
    }
    addMemberMutation.mutate({ groupId, userId });
  }

  function updateMembershipStatus(
    membership: GroupMembership,
    status: GroupMembershipStatus
  ) {
    const groupId = selectedGroup.value?.id;
    if (!groupId || !canManage.value || membershipMutation.isPending.value) {
      return;
    }
    membershipMutation.mutate({ groupId, userId: membership.userId, status });
  }

  function selectGroup(group: MinistryGroup, preserveFeedback = false) {
    if (selectedGroup.value?.id !== group.id) {
      activity.resetForGroupChange();
      if (!preserveFeedback) {
        mutationFeedback.reset();
      }
    }
    selectedGroup.value = group;
  }

  /** Another group's materials and attendance start on empty forms. */
  function leaveGroupFor(group: MinistryGroup, action: () => void) {
    if (group.id === selectedGroup.value?.id) action();
    else activity.editor.requestLeave(action);
  }

  function editGroup(group: MinistryGroup) {
    selectGroup(group);
    mutationFeedback.clear("group-save");
    groupCheck.reset();
    fillGroupForm(group);
    editor.markClean();
    drawer.value = true;
  }

  function fillGroupForm(group: MinistryGroup) {
    form.name = group.name;
    form.description = group.description;
    form.meetingTime = group.meetingTime;
    form.location = group.location;
    form.leaderName = group.leaderName;
    form.visibility = group.visibility;
    form.status = group.status;
    form.capacity = group.capacity;
  }

  /**
   * The saved group, if it is the one chosen now: its drawer may have been
   * closed and opened again while the save ran or the list reloaded.
   */
  function showSavedGroup(group: MinistryGroup, sent: SentFormValues) {
    if (selectedGroup.value?.id !== group.id) return;
    selectedGroup.value = group;
    if (drawer.value) {
      editor.refill("group", () => fillGroupForm(group), sent);
    }
  }

  function newGroup() {
    activity.editor.requestLeave(startGroup);
  }

  function startGroup() {
    activity.resetForGroupChange();
    mutationFeedback.reset();
    selectedGroup.value = null;
    groupCheck.reset();
    form.clientRequestId = crypto.randomUUID();
    form.name = "";
    form.description = "";
    form.meetingTime = "";
    form.location = "";
    form.leaderName = "";
    form.visibility = "members";
    form.status = "draft";
    form.capacity = null;
    editor.markClean();
    drawer.value = true;
  }

  return {
    ...activity,
    addMember,
    addMemberErrorMessage,
    addMemberOpen,
    addMemberPending: computed(() => addMemberMutation.isPending.value),
    applicationPages,
    applications,
    applicationsCommandErrorMessage,
    applicationsErrorMessage,
    applicationsQuery,
    applicationsRefreshErrorMessage,
    attendanceCommandErrorMessage,
    attendanceErrorMessage,
    attendanceRefreshErrorMessage,
    canManage,
    canPickMember: computed(() => authStore.can("users:read")),
    openAddMember,
    groupErrors: groupCheck.errors,
    groupFilterState,
    drawer: editor.drawer,
    editor,
    activityEditor: activity.editor,
    editorCommandErrorMessage,
    editGroup: (group: MinistryGroup) =>
      leaveGroupFor(group, () => editGroup(group)),
    filters,
    form,
    groupPages,
    groups,
    groupsQuery,
    listErrorMessage,
    listRefreshErrorMessage,
    materialsCommandErrorMessage,
    materialsErrorMessage,
    materialsRefreshErrorMessage,
    membershipFilterState,
    membershipFilters,
    membershipMutationPending,
    filteredMemberships,
    membershipsCommandErrorMessage,
    membershipsErrorMessage,
    membershipsQuery,
    membershipsRefreshErrorMessage,
    newGroup,
    reviewPending,
    refreshGroups,
    reviewApplication,
    savePending,
    saveGroup,
    selectedGroup,
    selectGroup: (group: MinistryGroup) =>
      leaveGroupFor(group, () => selectGroup(group)),
    successMessage,
    successVisible,
    t,
    updateMembershipStatus
  };
}
