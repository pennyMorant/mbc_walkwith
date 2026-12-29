import type {
  AdminPermission,
  LifePost,
  LifePostCreateRequest
} from "@mbc/api-contracts";
import { useMutation, type QueryClient } from "@tanstack/vue-query";
import { computed, ref, type Ref } from "vue";

import { isApiRequestError } from "@/core/api/api_errors";

import {
  archiveLifePost,
  createLifePost,
  deleteLifePost,
  publishLifePost,
  returnLifePostDraft,
  submitLifePostReview,
  updateLifePost
} from "@/core/api/life_posts";
import { renewRefusedSubmission } from "@/core/api/submission_id";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import type { SentFormValues } from "@/core/ui/use_drawer_dirty_guard";
import {
  buildLifePostCreatePayload,
  buildLifePostPayload,
  buildLifePostPublishRequest,
  isLifePostCommandCurrent,
  lifePostSavedValues,
  type LifePostCommandContext,
  type LifePostEditorForm
} from "../life_post_editor_models";

type Input = {
  queryClient: QueryClient;
  selectedPost: Ref<LifePost | null>;
  form: LifePostEditorForm;
  /** Shows under the fields what is missing; false stops the command. */
  check: (publishing: boolean) => boolean;
  can: (permission: AdminPermission) => boolean;
  t: (key: string) => string;
  /** Makes the open new post the one its create made. */
  selectCreatedPost: (post: LifePost) => void;
  /** The form's values, for the save about to send them. */
  formValues: () => SentFormValues;
  /** The post after a save that sent those values; later edits stay. */
  showSavedPost: (post: LifePost, sent: SentFormValues) => void;
  /** The post after a command that saved none of the form. */
  applyStatusChange: (post: LifePost) => void;
  afterDelete: () => void;
  showToast: (message: string, color?: string) => void;
  editorSessionId: Ref<number>;
  drawer: Ref<boolean>;
};

type LifePostCommandIntent = LifePostCommandContext;
type SavedIntent = LifePostCommandIntent & { sent: SentFormValues };
/** A form sent with a command: a new post is created, an open one updated. */
type FormIntent = SavedIntent & {
  revision: number;
  create: LifePostCreateRequest;
  update: ReturnType<typeof buildLifePostPayload>;
};

export function useLifePostMutations(input: Input) {
  const commandErrorMessage = ref("");
  const reportFailure = useCommandFailure(input.t);
  // Every command on a new post creates it first. The form keeps its
  // submission id, so pressing again after a failure cannot add a second
  // post. When that id already created another post, the list reloads and the
  // form keeps what was typed under a new id.
  const saveMutation = useMutation({
    onMutate: clearCommandError,
    mutationFn: saveForm,
    onSuccess: (post, intent) => saveSucceeded(post, intent, "Life post saved."),
    onError: formFailed
  });

  const publishMutation = useMutation({
    onMutate: clearCommandError,
    mutationFn: async (
      intent: FormIntent & {
        request: ReturnType<typeof buildLifePostPublishRequest>;
      }
    ) => {
      if (intent.postId === null) showStep(await saveForm(intent), intent);
      return publishLifePost(intent.postId!, intent.revision, intent.request);
    },
    onSuccess: (post, intent) =>
      saveSucceeded(post, intent, "Life post published."),
    onError: formFailed
  });

  const submitReviewMutation = useMutation({
    onMutate: clearCommandError,
    mutationFn: async (intent: FormIntent) => {
      showStep(await saveForm(intent), intent);
      return submitLifePostReview(intent.postId!, intent.revision);
    },
    onSuccess: (post, intent) =>
      saveSucceeded(post, intent, "Life post submitted for review."),
    onError: formFailed
  });
  const returnDraftMutation = statusMutation(
    returnLifePostDraft,
    "Life post returned to draft."
  );
  const archiveMutation = statusMutation(
    archiveLifePost,
    "Life post archived."
  );

  const deleteMutation = useMutation({
    onMutate: clearCommandError,
    mutationFn: (
      intent: LifePostCommandIntent & { postId: string; revision: number }
    ) => deleteLifePost(intent.postId, intent.revision),
    onSuccess: async (_result, intent) => {
      if (isCurrentIntent(intent)) {
        input.afterDelete();
        input.showToast(input.t("Life post deleted."));
      }
      await invalidatePosts();
    },
    onError: captureCommandError
  });

  const commandPending = computed(() =>
    [
      saveMutation,
      publishMutation,
      submitReviewMutation,
      returnDraftMutation,
      archiveMutation,
      deleteMutation
    ].some((mutation) => mutation.isPending.value)
  );

  function saveForm(intent: FormIntent) {
    return intent.postId === null
      ? createLifePost(intent.create)
      : updateLifePost(intent.postId, intent.revision, intent.update);
  }

  /** The post as the first step saved it, which the next step then changes. */
  function showStep(post: LifePost, intent: FormIntent) {
    if (isCurrentIntent(intent)) {
      if (intent.postId === null) input.selectCreatedPost(post);
      input.showSavedPost(post, lifePostSavedValues(intent.sent));
    }
    intent.postId = post.id;
    intent.revision = post.revision;
    void invalidatePosts();
  }

  function formFailed(error: unknown, intent: FormIntent) {
    captureCommandError(error, intent);
    if (intent.postId !== null) return;
    renewRefusedSubmission(input.form, intent.create.clientRequestId, error);
    if (isApiRequestError(error) && error.nextAction === "refresh") {
      void invalidatePosts();
    }
  }

  function formIntent(): FormIntent {
    const post = input.selectedPost.value;
    return {
      editorSessionId: input.editorSessionId.value,
      postId: post?.id ?? null,
      revision: post?.revision ?? 0,
      sent: lifePostSavedValues(input.formValues()),
      create: buildLifePostCreatePayload(input.form),
      update: buildLifePostPayload(input.form)
    };
  }

  function maySaveForm() {
    const post = input.selectedPost.value;
    return post ? canUpdate(post) : input.can("life_posts:update");
  }

  function saveLifePost() {
    // A published post stays ready to be read.
    const published = input.selectedPost.value?.status === "published";
    if (commandPending.value || !maySaveForm() || !input.check(published)) return;
    saveMutation.mutate(formIntent());
  }

  function submitCurrentLifePostReview() {
    if (commandPending.value || !maySaveForm() || !input.check(true)) return;
    submitReviewMutation.mutate(formIntent());
  }

  function returnLifePostToDraft() {
    mutateIfAllowed(returnDraftMutation);
  }

  function publishCurrentLifePost() {
    const mayUpdate = input.can("life_posts:update");
    if (
      commandPending.value ||
      !input.can("life_posts:publish") ||
      (!input.selectedPost.value && !mayUpdate) ||
      !input.check(true)
    ) {
      return;
    }
    publishMutation.mutate({
      ...formIntent(),
      sent: input.formValues(),
      request: buildLifePostPublishRequest(
        input.form,
        mayUpdate ? buildLifePostPayload(input.form) : undefined
      )
    });
  }

  function archiveCurrentLifePost() {
    mutateIfAllowed(archiveMutation);
  }

  function deleteCurrentLifePost() {
    const post = input.selectedPost.value;
    if (commandPending.value || !canUpdate(post)) {
      return;
    }
    deleteMutation.mutate(intentFor(post, input.editorSessionId.value));
  }

  function statusMutation(
    mutation: (postId: string, revision: number) => Promise<LifePost>,
    successKey: string
  ) {
    return useMutation({
      onMutate: clearCommandError,
      mutationFn: (
        intent: LifePostCommandIntent & { postId: string; revision: number }
      ) => mutation(intent.postId, intent.revision),
      onSuccess: (post, intent) =>
        mutationSucceeded(post, intent, successKey, input.applyStatusChange),
      onError: captureCommandError
    });
  }

  function mutateIfAllowed(
    mutation: ReturnType<typeof statusMutation>
  ) {
    const post = input.selectedPost.value;
    if (commandPending.value || !canUpdate(post)) {
      return;
    }
    mutation.mutate(intentFor(post, input.editorSessionId.value));
  }

  function canUpdate(post: LifePost | null): post is LifePost {
    return Boolean(
      post &&
        input.can("life_posts:update") &&
        (post.status !== "published" || input.can("life_posts:publish"))
    );
  }

  async function mutationSucceeded(
    post: LifePost,
    intent: LifePostCommandIntent,
    successKey: string,
    apply: (post: LifePost) => void
  ) {
    if (isCurrentIntent(intent)) {
      apply(post);
      input.showToast(input.t(successKey));
    }
    await invalidatePosts();
  }

  async function saveSucceeded(
    post: LifePost,
    intent: SavedIntent,
    successKey: string
  ) {
    await mutationSucceeded(post, intent, successKey, () => {
      if (intent.postId === null) input.selectCreatedPost(post);
      input.showSavedPost(post, intent.sent);
    });
    // Opened again from the old list meanwhile, it still shows the old post.
    const shown = input.selectedPost.value;
    if (
      input.drawer.value &&
      shown?.id === post.id &&
      shown.revision <= post.revision
    ) {
      input.showSavedPost(post, intent.sent);
    }
  }

  function isCurrentIntent(intent: LifePostCommandIntent) {
    return input.drawer.value && isLifePostCommandCurrent(
      intent,
      input.editorSessionId.value,
      input.selectedPost.value?.id ?? null
    );
  }

  function clearCommandError(intent: LifePostCommandIntent) {
    if (isCurrentIntent(intent)) commandErrorMessage.value = "";
  }

  function captureCommandError(
    error: unknown,
    intent: LifePostCommandIntent
  ) {
    reportFailure(
      error,
      isCurrentIntent(intent),
      (message) => (commandErrorMessage.value = message)
    );
  }

  function resetCommandFeedback() {
    commandErrorMessage.value = "";
  }

  function invalidatePosts() {
    return input.queryClient.invalidateQueries({ queryKey: ["life-posts"] });
  }

  return {
    saveMutation,
    publishMutation,
    submitReviewMutation,
    returnDraftMutation,
    archiveMutation,
    deleteMutation,
    commandErrorMessage,
    commandPending,
    resetCommandFeedback,
    saveLifePost,
    submitCurrentLifePostReview,
    returnLifePostToDraft,
    publishCurrentLifePost,
    archiveCurrentLifePost,
    deleteCurrentLifePost
  };
}

function intentFor(post: LifePost, editorSessionId: number) {
  return { editorSessionId, postId: post.id, revision: post.revision };
}
