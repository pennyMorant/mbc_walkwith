import type {
  AdminPermission,
  LifePost,
  LifePostCreateRequest,
  LifePostStatus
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
  unpublishLifePost,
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
  statusForSave: () => LifePostStatus | null;
  /** Shows what Save is missing under the fields; false stops the save. */
  checkSave: () => boolean;
  isPublishReady: () => boolean;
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

export function useLifePostMutations(input: Input) {
  const commandErrorMessage = ref("");
  const reportFailure = useCommandFailure(input.t);
  const createMutation = useMutation({
    onMutate: clearCommandError,
    mutationFn: (
      intent: SavedIntent & { payload: LifePostCreateRequest }
    ) => createLifePost(intent.payload),
    onSuccess: (post, intent) =>
      saveSucceeded(post, intent, "Life post created."),
    // The form keeps its submission id, so saving again cannot add a second
    // post. When that id already created another post, the list reloads and
    // the form keeps what was typed under a new id.
    onError: (error, intent) => {
      captureCommandError(error, intent);
      renewRefusedSubmission(input.form, intent.payload.clientRequestId, error);
      if (isApiRequestError(error) && error.nextAction === "refresh") {
        void invalidatePosts();
      }
    }
  });

  const updateMutation = useMutation({
    onMutate: clearCommandError,
    mutationFn: (intent: SavedIntent & {
      postId: string;
      revision: number;
      payload: ReturnType<typeof buildLifePostPayload>;
    }) => updateLifePost(intent.postId, intent.revision, intent.payload),
    onSuccess: (post, intent) =>
      saveSucceeded(post, intent, "Life post saved."),
    onError: captureCommandError
  });

  const publishMutation = useMutation({
    onMutate: clearCommandError,
    mutationFn: (intent: SavedIntent & {
      postId: string;
      revision: number;
      request: ReturnType<typeof buildLifePostPublishRequest>;
    }) => publishLifePost(intent.postId, intent.revision, intent.request),
    onSuccess: (post, intent) =>
      saveSucceeded(post, intent, "Life post published."),
    onError: captureCommandError
  });

  const submitReviewMutation = statusMutation(
    submitLifePostReview,
    "Life post submitted for review."
  );
  const returnDraftMutation = statusMutation(
    returnLifePostDraft,
    "Life post returned to draft."
  );
  const archiveMutation = statusMutation(
    archiveLifePost,
    "Life post archived."
  );
  const unpublishMutation = statusMutation(
    unpublishLifePost,
    "Life post unpublished."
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
      createMutation,
      updateMutation,
      publishMutation,
      submitReviewMutation,
      returnDraftMutation,
      archiveMutation,
      unpublishMutation,
      deleteMutation
    ].some((mutation) => mutation.isPending.value)
  );

  function saveLifePost() {
    const post = input.selectedPost.value;
    if (
      commandPending.value ||
      !input.can("life_posts:update") ||
      (post?.status === "published" && !input.can("life_posts:publish")) ||
      !input.checkSave()
    ) {
      return;
    }
    if (post) {
      updateMutation.mutate({
        editorSessionId: input.editorSessionId.value,
        postId: post.id,
        revision: post.revision,
        sent: lifePostSavedValues(input.formValues()),
        payload: buildLifePostPayload(input.form, input.statusForSave())
      });
      return;
    }
    createMutation.mutate({
      editorSessionId: input.editorSessionId.value,
      postId: null,
      sent: lifePostSavedValues(input.formValues()),
      payload: buildLifePostCreatePayload(input.form, input.statusForSave())
    });
  }

  function submitCurrentLifePostReview() {
    mutateIfAllowed(submitReviewMutation);
  }

  function returnLifePostToDraft() {
    mutateIfAllowed(returnDraftMutation);
  }

  function publishCurrentLifePost() {
    const post = input.selectedPost.value;
    if (
      !post ||
      commandPending.value ||
      !input.can("life_posts:publish") ||
      !input.isPublishReady()
    ) {
      return;
    }
    const canUpdate = input.can("life_posts:update");
    publishMutation.mutate({
      postId: post.id,
      editorSessionId: input.editorSessionId.value,
      revision: post.revision,
      sent: input.formValues(),
      request: buildLifePostPublishRequest(
        input.form,
        canUpdate ? buildLifePostPayload(input.form, null) : undefined
      )
    });
  }

  function unpublishCurrentLifePost() {
    const post = input.selectedPost.value;
    if (commandPending.value || !post || !input.can("life_posts:publish")) {
      return;
    }
    unpublishMutation.mutate(intentFor(post, input.editorSessionId.value));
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
    createMutation,
    updateMutation,
    publishMutation,
    submitReviewMutation,
    returnDraftMutation,
    archiveMutation,
    unpublishMutation,
    deleteMutation,
    commandErrorMessage,
    commandPending,
    resetCommandFeedback,
    saveLifePost,
    submitCurrentLifePostReview,
    returnLifePostToDraft,
    publishCurrentLifePost,
    unpublishCurrentLifePost,
    archiveCurrentLifePost,
    deleteCurrentLifePost
  };
}

function intentFor(post: LifePost, editorSessionId: number) {
  return { editorSessionId, postId: post.id, revision: post.revision };
}
