import type { EventRegistration, LifePost } from "@mbc/api-contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed, ref, watch, type Ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { listEventRegistrations } from "@/core/api/life_posts";
import { useAdminFilters } from "@/core/ui/use_admin_filters";
import { useFormCheck } from "@/core/ui/use_form_check";
import {
  eventRegistrationPageCount,
  eventRegistrationPageSize
} from "../life_event_registration_presenters";
import {
  createLifeEventRegistrationWorkspace,
  createRegistrationFilters,
  isRegistrationEmailValid,
  isRegistrationPartySizeValid,
  registrationFilterSnapshot,
  resetRegistrationCreateForm,
  type RegistrationFormErrors
} from "../life_event_registration_workspace";
import { useLifeEventRegistrationCommands } from "./use_life_event_registration_commands";

type Translate = (key: string) => string;
type QueryClientLike = {
  invalidateQueries(input: { queryKey: unknown[] }): Promise<unknown>;
};

type UseLifeEventRegistrationsInput = {
  selectedPost: Ref<LifePost | null>;
  canManage: Ref<boolean>;
  queryClient: QueryClientLike;
  t: Translate;
  showToast: (message: string, color?: string) => void;
  nullableTrimmed: (value: string) => string | null;
  /** Shows the open post's registration figures from the reloaded list. */
  showRegistrationFigures: () => void;
};

export function useLifeEventRegistrations(
  input: UseLifeEventRegistrationsInput
) {
  const {
    selectedPost,
    canManage,
    queryClient,
    t,
    showToast,
    nullableTrimmed
  } = input;
  const {
    registrationFilters,
    registrationEditDialog,
    registrationCreateDialog,
    checkInCodeDialog
  } = createLifeEventRegistrationWorkspace();
  const registrationFilterState = useAdminFilters({
    form: registrationFilters,
    defaults: createRegistrationFilters,
    snapshot: registrationFilterSnapshot,
    searchKeys: ["query"]
  });
  const appliedRegistrationFilters = registrationFilterState.applied;
  const registrationPage = ref(1);
  // A new filter starts the list again from its first page.
  watch(appliedRegistrationFilters, () => {
    registrationPage.value = 1;
  });
  const selectedPostId = computed(() => selectedPost.value?.id ?? null);
  const workspaceSessionId = ref(0);

  const registrationListQuery = computed(() => ({
    ...appliedRegistrationFilters.value,
    limit: eventRegistrationPageSize,
    offset: (registrationPage.value - 1) * eventRegistrationPageSize
  }));
  const registrationsQuery = useQuery({
    queryKey: computed(() => [
      "life-post-registrations",
      selectedPostId.value,
      registrationListQuery.value
    ]),
    enabled: computed(
      () => canManage.value && Boolean(selectedPost.value?.registrationEnabled)
    ),
    queryFn: ({ queryKey }) => {
      const [, postId, query] = queryKey as [
        string,
        string | null,
        typeof registrationListQuery.value
      ];
      if (!postId) {
        return Promise.resolve({
          items: [] as EventRegistration[],
          total: 0,
          limit: eventRegistrationPageSize,
          offset: 0
        });
      }
      return listEventRegistrations(postId, query);
    }
  });

  const registrations = computed(
    () => registrationsQuery.data.value?.items ?? []
  );
  const registrationTotal = computed(
    () => registrationsQuery.data.value?.total ?? 0
  );
  const registrationPageCount = computed(() =>
    eventRegistrationPageCount(registrationTotal.value)
  );
  const registrationInitialErrorMessage = computed(() =>
    registrationsQuery.data.value === undefined
      ? formatApiErrorMessage(registrationsQuery.error.value, t)
      : ""
  );
  const registrationRefreshErrorMessage = computed(() =>
    registrationsQuery.data.value !== undefined
      ? formatApiErrorMessage(registrationsQuery.error.value, t)
      : ""
  );
  // Add needs a name, an email that is an address when one is given and a
  // party size the event allows; Save in the edit dialog needs the size.
  const createCheck = useFormCheck(() => ({
    attendeeName: registrationCreateDialog.attendeeName.trim()
      ? null
      : t("form.required"),
    attendeeEmail: isRegistrationEmailValid(
      registrationCreateDialog.attendeeEmail
    )
      ? null
      : t("auth.invalidEmail"),
    partySize: partySizeProblem(registrationCreateDialog.partySize)
  }));
  const editCheck = useFormCheck(() => ({
    partySize: partySizeProblem(registrationEditDialog.partySize)
  }));
  const registrationFormErrors = computed<RegistrationFormErrors>(() => ({
    create: createCheck.errors.value,
    edit: editCheck.errors.value
  }));
  const commands = useLifeEventRegistrationCommands({
    selectedPost,
    canManage,
    registrationEditDialog,
    registrationCreateDialog,
    checkInCodeDialog,
    t,
    showToast,
    nullableTrimmed,
    workspaceSessionId,
    refreshRegistrationData,
    checkCreate: createCheck.check,
    checkEdit: editCheck.check
  });

  watch(registrationTotal, () => {
    if (registrationPage.value > registrationPageCount.value) {
      registrationPage.value = registrationPageCount.value;
    }
  });

  function setRegistrationPage(page: number) {
    registrationPage.value = Math.min(
      Math.max(1, page),
      registrationPageCount.value
    );
  }

  function partySizeProblem(partySize: number) {
    const max = selectedPost.value?.registrationMaxPartySize ?? 1;
    return isRegistrationPartySizeValid(partySize, max)
      ? null
      : t("lifeField.partySizeRange").replace("{max}", String(max));
  }

  function openRegistrationEditor(registration: EventRegistration) {
    editCheck.reset();
    registrationEditDialog.registrationId = registration.id;
    registrationEditDialog.attendeeName = registration.attendeeName;
    registrationEditDialog.partySize = registration.partySize;
    registrationEditDialog.note = registration.note;
    registrationEditDialog.show = true;
  }

  function openRegistrationCreator() {
    resetRegistrationCreateForm(registrationCreateDialog);
    createCheck.reset();
    registrationCreateDialog.show = true;
  }

  function closeCheckInCodeDialog() {
    checkInCodeDialog.show = false;
  }

  function resetRegistrationWorkspace() {
    workspaceSessionId.value += 1;
    registrationFilterState.clear();
    registrationPage.value = 1;
    registrationEditDialog.show = false;
    registrationCreateDialog.show = false;
    checkInCodeDialog.show = false;
    checkInCodeDialog.code = null;
    createCheck.reset();
    editCheck.reset();
    commands.reset();
  }

  async function refreshRegistrationData(postId: string) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["life-post-registrations"] }),
      queryClient.invalidateQueries({ queryKey: ["life-posts"] })
    ]);
    if (selectedPostId.value === postId) input.showRegistrationFigures();
  }

  return {
    registrationFilters,
    registrationPage,
    registrationPageCount,
    registrationTotal,
    registrationInitialErrorMessage,
    registrationRefreshErrorMessage,
    registrationCommandErrorMessage: commands.commandErrorMessage,
    registrationDialogErrorMessages: commands.dialogErrorMessages,
    registrationFormErrors,
    registrationEditDialog,
    registrationCreateDialog,
    checkInCodeDialog,
    registrationsQuery,
    registrations,
    exportPending: commands.exportPending,
    createPending: commands.createPending,
    checkInCodePending: commands.checkInCodePending,
    updateStatusPending: commands.updateStatusPending,
    commandPending: commands.commandPending,
    updatePending: commands.updatePending,
    exportRegistrations: commands.exportRegistrations,
    createRegistration: commands.createRegistration,
    createCheckInCode: commands.createCheckInCode,
    updateRegistrationStatus: commands.updateRegistrationStatus,
    updateRegistration: commands.updateRegistration,
    registrationFilterState,
    setRegistrationPage,
    openRegistrationEditor,
    openRegistrationCreator,
    closeCheckInCodeDialog,
    resetRegistrationWorkspace
  };
}
