import type {
  DirectoryHousehold,
  DirectoryHouseholdContent
} from "@mbc/api-contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import { formatApiErrorMessage, isApiRequestError } from "@/core/api/api_errors";
import {
  deleteDirectoryHousehold,
  deleteDirectoryPhoto,
  getDirectory,
  linkDirectoryAccount,
  saveDirectoryHousehold,
  uploadDirectoryPhoto
} from "@/core/api/church_directory";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { imageFileProblem } from "@/core/media/image_file_check";
import { useAdminFilters } from "@/core/ui/use_admin_filters";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import { useConfirmAction, withNames } from "@/core/ui/use_confirm_action";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";

import {
  type DirectoryShown,
  householdContent,
  householdForm,
  householdName,
  householdShown,
  holdsContent,
  matchesDirectorySearch,
  personProblems,
  sameButPhotosAndAccounts,
  withPhotosAndAccounts
} from "../directory_models";

export const directoryQueryKey = ["church-directory"] as const;
const rowsAtOnce = 50;

type Save = {
  id: string;
  revision: number;
  content: DirectoryHouseholdContent;
  sentForm: string;
  /** The form's people in the order they were sent. */
  keys: string[];
  /** Which opening of the drawer sent it. */
  opening: number;
};
/** An action that applies at once, apart from the form's Save. */
type Command = { id: string; run: () => Promise<DirectoryHousehold> };

/** The church's directory: the list, and one household in the drawer. */
export function useDirectoryPage() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();
  const reportFailure = useCommandFailure(t);
  const confirm = useConfirmAction();
  const canManage = computed(() => authStore.can("directory:manage"));

  const query = useQuery({ queryKey: directoryQueryKey, queryFn: getDirectory });
  const filterDefaults = () => ({ query: "", shown: "" as "" | DirectoryShown });
  const filters = reactive(filterDefaults());
  const filterState = useAdminFilters({
    form: filters,
    defaults: filterDefaults,
    snapshot: (form) => ({ ...form }),
    searchKeys: ["query"]
  });
  const rowLimit = ref(rowsAtOnce);
  watch(filterState.applied, () => (rowLimit.value = rowsAtOnce));
  const found = computed(() => {
    const { query: text, shown } = filterState.applied.value;
    return (query.data.value?.households ?? []).filter(
      (household) =>
        (!shown || householdShown(household) === shown) &&
        matchesDirectorySearch(household, text)
    );
  });
  const pages = {
    get more() {
      return found.value.length > rowLimit.value;
    },
    loading: false,
    load: () => void (rowLimit.value += rowsAtOnce)
  };

  // The household as the backend last answered; null while a new one is made.
  const household = ref<DirectoryHousehold | null>(null);
  // Its id, given before the first save, so a save sent again makes no second one.
  const editorId = ref("");
  const drawer = ref(false);
  const form = reactive(householdForm(null));
  const errorMessage = ref("");
  let opening = 0;
  const editor = useDrawerDirtyGuard({ drawer, forms: { household: () => form } });
  const check = useFormCheck<string>(() =>
    Object.fromEntries(
      Object.entries(personProblems(form)).map(([field, key]) => [
        field,
        key && t(key)
      ])
    )
  );

  function open(next: DirectoryHousehold | null) {
    opening += 1;
    editorId.value = next?.id ?? crypto.randomUUID();
    errorMessage.value = "";
    check.reset();
    fill(next);
    drawer.value = true;
  }

  function fill(next: DirectoryHousehold | null) {
    household.value = next;
    Object.assign(form, householdForm(next));
    editor.markClean();
  }

  const isOpen = (id: string) => drawer.value && editorId.value === id;

  function showInList(saved: DirectoryHousehold) {
    queryClient.setQueryData(
      directoryQueryKey,
      (data: { households: DirectoryHousehold[] } | undefined) =>
        data && {
          households: data.households.map((item) =>
            item.id === saved.id ? saved : item
          )
        }
    );
    // Order and suggestions of other households may be others now.
    void queryClient.invalidateQueries({ queryKey: directoryQueryKey });
  }

  function failed(error: unknown, id: string) {
    const changed =
      isApiRequestError(error) && error.hasCode("directory_state_changed");
    reportFailure(
      changed ? t("directory.changedMeanwhile") : error,
      isOpen(id),
      (message) => (errorMessage.value = message)
    );
    if (isApiRequestError(error) && error.nextAction === "refresh") {
      void queryClient.invalidateQueries({ queryKey: directoryQueryKey });
    }
  }

  const saveMutation = useMutation({
    mutationFn: ({ id, revision, content }: Save) =>
      saveDirectoryHousehold(id, revision, content),
    onSuccess: showSaved,
    onError: async (error, sent) => {
      const stored = await storedAlready(error, sent);
      if (stored) showSaved(stored, sent);
      else failed(error, sent.id);
    }
  });

  function showSaved(saved: DirectoryHousehold, sent: Save) {
    toast.success(t("action.saved"));
    showInList(saved);
    if (!isOpen(sent.id)) return;
    if (JSON.stringify(form) === sent.sentForm || !editor.isDirty.value) {
      fill(saved);
    } else if (sent.opening === opening) {
      // Typed on while it was saving: those edits stay, for the next save.
      keepEdits(saved, sent.keys);
    }
    // Else edits made on the values before this save: saving them is refused.
  }

  /**
   * A save whose answer was lost is refused when it is sent again, since the
   * first one counts. It is then as good as saved: the household is there
   * with just what was sent.
   */
  async function storedAlready(error: unknown, { id, content }: Save) {
    if (!isApiRequestError(error) || !error.hasCode("directory_state_changed")) {
      return null;
    }
    const { households } = await getDirectory().catch(() => ({ households: [] }));
    const stored = households.find((item) => item.id === id);
    return stored && holdsContent(stored, content) ? stored : null;
  }

  /** The saved people get their ids; the rest of the form stays unsaved. */
  function keepEdits(saved: DirectoryHousehold, keys: string[]) {
    household.value = saved;
    for (const person of form.people) {
      person.id ??= saved.people[keys.indexOf(person.key)]?.id ?? null;
    }
  }

  function save() {
    if (saveMutation.isPending.value || commandMutation.isPending.value) return;
    errorMessage.value = "";
    if (!check.check()) return;
    saveMutation.mutate({
      id: editorId.value,
      revision: household.value?.revision ?? 0,
      content: householdContent(form),
      sentForm: JSON.stringify(form),
      keys: form.people.map(({ key }) => key),
      opening
    });
  }

  const commandMutation = useMutation({
    mutationFn: ({ run }: Command) => run(),
    onSuccess: (changed, { id }) => {
      showInList(changed);
      if (isOpen(id)) applyCommand(changed);
    },
    onError: (error, { id }) => failed(error, id)
  });

  /**
   * Photos and accounts change at once, beside the form. Unsaved edits stay;
   * when another co-worker saved meanwhile, so does the revision they were
   * made on, and saving them says so.
   */
  function applyCommand(changed: DirectoryHousehold) {
    if (!editor.isDirty.value) return fill(changed);
    const before = household.value;
    household.value =
      !before || sameButPhotosAndAccounts(before, changed)
        ? changed
        : withPhotosAndAccounts(before, changed);
    for (const person of form.people) {
      const now = changed.people.find(({ id }) => id === person.id);
      const was = before?.people.find(({ id }) => id === person.id);
      // Ending a link can turn these off (the person had hidden them).
      if (now && was && now.showsPhone !== was.showsPhone) person.showsPhone = now.showsPhone;
      if (now && was && now.showsEmail !== was.showsEmail) person.showsEmail = now.showsEmail;
    }
  }

  function runCommand(run: () => Promise<DirectoryHousehold>) {
    if (commandMutation.isPending.value || saveMutation.isPending.value) return;
    errorMessage.value = "";
    commandMutation.mutate({ id: editorId.value, run });
  }

  function uploadPhoto(personId: string | null, file: File) {
    const id = editorId.value;
    const problem =
      file.type === "image/gif"
        ? "apiError.directoryPhotoInvalid"
        : imageFileProblem(file);
    if (problem) {
      errorMessage.value = t(problem);
      return;
    }
    runCommand(() => uploadDirectoryPhoto(id, personId, file));
  }

  function removePhoto(personId: string | null) {
    const id = editorId.value;
    confirm.ask({
      title: t("directory.photoRemove"),
      message: t("directory.photoRemoveAsk"),
      confirmLabel: t("directory.photoRemove"),
      action: () => runCommand(() => deleteDirectoryPhoto(id, personId))
    });
  }

  function link(personId: string, memberId: string | null) {
    runCommand(() => linkDirectoryAccount(personId, memberId));
  }

  const deleteMutation = useMutation({
    mutationFn: ({ id, revision }: DirectoryHousehold) =>
      deleteDirectoryHousehold(id, revision),
    onSuccess: async (_, { id }) => {
      if (isOpen(id)) {
        editor.markClean();
        drawer.value = false;
      }
      toast.success(t("directory.deleted"));
      await queryClient.invalidateQueries({ queryKey: directoryQueryKey });
    },
    onError: (error, { id }) => failed(error, id)
  });

  function remove() {
    const current = household.value;
    if (!current) return;
    confirm.ask({
      title: t("directory.deleteTitle"),
      message: withNames(t("directory.deleteAsk"), {
        name: householdName(current)
      }),
      confirmLabel: t("directory.delete"),
      action: () => deleteMutation.mutate(current)
    });
  }

  const failure = (when: boolean, fallback?: string) =>
    when ? formatApiErrorMessage(query.error.value, t, fallback) : "";

  return {
    canManage,
    canPickAccount: computed(() => authStore.can("users:read")),
    check,
    confirm,
    create: () => open(null),
    editor,
    errorMessage,
    filters,
    filterState,
    form,
    found,
    household,
    link,
    listError: computed(() =>
      failure(query.isError.value && !query.data.value)
    ),
    open,
    pages,
    query,
    refresh: () => queryClient.invalidateQueries({ queryKey: directoryQueryKey }),
    refreshError: computed(() =>
      failure(
        query.isError.value && Boolean(query.data.value),
        t("directory.refreshFailed")
      )
    ),
    remove,
    removePhoto,
    rows: computed(() => found.value.slice(0, rowLimit.value)),
    save,
    saving: saveMutation.isPending,
    uploadPhoto,
    working: computed(
      () => commandMutation.isPending.value || deleteMutation.isPending.value
    )
  };
}
