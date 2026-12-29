import type { LifePost } from "@mbc/api-contracts";
import { useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import type { TranslationDrafts } from "@/features/content-localization/translation_drafts";
import {
  useDrawerDirtyGuard,
  type SentFormValues
} from "@/core/ui/use_drawer_dirty_guard";
import {
  formatLifeDateTime,
  formatLifePostWhen,
  datetimeLocalFromIso,
  lifePostIconLabel,
  nullableTrimmed
} from "../life_post_presenters";
import { buildLifePostPreview, createLifePostEditorForm } from "../life_post_editor_models";
import { useLifeEventRegistrations } from "./use_life_event_registrations";
import { useLifePostMutations } from "./use_life_post_mutations";
import { useLifePostAiDrafts } from "./use_life_post_ai_drafts";
import { useLifePostConfirmActions } from "./use_life_post_confirm_actions";
import { useLifePostEditorValidation } from "./use_life_post_editor_validation";
import { useLifePostImageState } from "./use_life_post_image_state";
import { useLifePostLibraryQuery } from "./use_life_post_library_query";

export function useLifePostsPageController() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { locale, t } = useI18n();
  const selectedPost = ref<LifePost | null>(null);
  const editorSessionId = ref(0);
  const drawer = ref(false);
  const snackbar = reactive({
    show: false,
    message: "",
    color: "success"
  });
  const lifePostIcons = ["church", "groups", "prayer", "giving", "meal", "event"];
  const sortOptions = computed(() => [
    { title: t("life.sort.normal"), value: 0 },
    { title: t("life.sort.important"), value: 50 },
    { title: t("life.sort.veryImportant"), value: 100 }
  ]);
  
  const {
    filters,
    postsQuery,
    posts,
    pages: postPages,
    initialError: postsError,
    refreshError: postsRefreshError,
    filterState: postFilterState,
    refreshList: refreshPosts
  } = useLifePostLibraryQuery(queryClient);
  
  const form = reactive(createLifePostEditorForm());
  const translationDrafts = ref<TranslationDrafts>({});
  const editor = useDrawerDirtyGuard({
    drawer,
    forms: { post: () => form, translations: () => translationDrafts.value }
  });

  const {
    registrationFilters,
    registrationPage,
    registrationPageCount,
    registrationTotal,
    registrationInitialErrorMessage,
    registrationRefreshErrorMessage,
    registrationCommandErrorMessage,
    registrationDialogErrorMessages,
    registrationFormErrors,
    registrationEditDialog,
    registrationCreateDialog,
    checkInCodeDialog,
    registrationsQuery,
    registrations,
    exportPending,
    createPending,
    checkInCodePending,
    updateStatusPending,
    updatePending,
    commandPending: registrationCommandPending,
    exportRegistrations,
    createRegistration,
    createCheckInCode,
    updateRegistrationStatus,
    updateRegistration,
    registrationFilterState,
    setRegistrationPage,
    openRegistrationEditor,
    openRegistrationCreator,
    closeCheckInCodeDialog,
    resetRegistrationWorkspace
  } = useLifeEventRegistrations({
    selectedPost,
    canManage: computed(() => authStore.can("life_posts:update")),
    queryClient,
    t,
    showToast,
    nullableTrimmed,
    showRegistrationFigures
  });

  const {
    imagePreviewUrl,
    uploadImageMutation,
    imageUploadErrorMessage,
    uploadSelectedImage,
    leaveImageUpload,
    clearImage
  } = useLifePostImageState({
    form,
    t,
    showToast,
    nullableTrimmed
  });

  const {
    lifePostAiInput,
    notificationAiInput,
    lifePostAiResource,
    applyLifePostAiDraft,
    applyNotificationAiDraft
  } = useLifePostAiDrafts({
    form,
    selectedPost,
    t,
    showToast
  });
  
  const previewPost = computed(() =>
    buildLifePostPreview(form, selectedPost.value, t)
  );
  
  const saveCheck = useLifePostEditorValidation({ form, t });

  const {
    saveMutation,
    publishMutation,
    submitReviewMutation,
    returnDraftMutation,
    archiveMutation,
    deleteMutation,
    commandErrorMessage: lifePostMutationErrorMessage,
    commandPending: lifePostCommandPending,
    resetCommandFeedback,
    saveLifePost,
    submitCurrentLifePostReview,
    returnLifePostToDraft,
    publishCurrentLifePost,
    archiveCurrentLifePost,
    deleteCurrentLifePost
  } = useLifePostMutations({
    queryClient,
    selectedPost,
    form,
    check: saveCheck.check,
    can: (permission) => authStore.can(permission),
    t,
    selectCreatedPost,
    formValues: () => editor.values("post"),
    showSavedPost,
    applyStatusChange,
    afterDelete: () => {
      editorSessionId.value += 1;
      leaveImageUpload();
      resetCommandFeedback();
      selectedPost.value = null;
      drawer.value = false;
      resetRegistrationWorkspace();
      resetForm();
    },
    showToast,
    editorSessionId,
    drawer
  });

  const { confirm, requestArchive, requestDelete } = useLifePostConfirmActions({
    t,
    archive: archiveCurrentLifePost,
    deletePost: deleteCurrentLifePost
  });
  
  function openPost(post: LifePost) {
    leaveImageUpload();
    showPost(post);
  }

  /** The new post its create answered with; its form then takes the values. */
  function selectCreatedPost(post: LifePost) {
    editorSessionId.value += 1;
    resetRegistrationWorkspace();
    selectedPost.value = post;
  }

  function showPost(post: LifePost) {
    editorSessionId.value += 1;
    resetCommandFeedback();
    resetRegistrationWorkspace();
    selectedPost.value = post;
    saveCheck.reset();
    fillForm(post);
    translationDrafts.value = {};
    editor.markClean();
    drawer.value = true;
  }

  /**
   * The saved post, also when it was closed and opened again while the save
   * ran. An image uploaded meanwhile, and any other later edit, stays.
   */
  function showSavedPost(post: LifePost, sent: SentFormValues) {
    selectedPost.value = post;
    saveCheck.reset();
    editor.refill("post", () => fillForm(post), sent);
  }

  /** A status command answers with the post; edits it did not save stay. */
  function applyStatusChange(post: LifePost) {
    selectedPost.value = post;
    editor.refill("post", () => fillForm(post));
  }

  function fillForm(post: LifePost) {
    form.sourceLocale = post.sourceLocale;
    form.type = post.type;
    form.title = post.title;
    form.body = post.body;
    form.meta = post.meta;
    form.location = post.location;
    form.iconName = post.iconName;
    form.startsAt = datetimeLocalFromIso(post.startsAt);
    form.endsAt = datetimeLocalFromIso(post.endsAt);
    form.visibility = post.visibility === "public" ? "public" : "members";
    form.imageMediaId = post.imageMediaId;
    form.imageUrl = post.imageUrl ?? "";
    form.sort = post.sort;
    form.ctaLabel = post.ctaLabel ?? "";
    form.ctaUrl = post.ctaUrl ?? "";
    form.registrationEnabled = post.registrationEnabled;
    form.registrationCapacity = post.registrationCapacity;
    form.registrationDeadline = datetimeLocalFromIso(post.registrationDeadline);
    form.registrationAllowCancellation = post.registrationAllowCancellation;
    form.registrationMaxPartySize = post.registrationMaxPartySize;
    form.notifyAppOnPublish = false;
    form.notificationTitle = "";
    form.notificationBody = "";
    form.notificationTranslations = createLifePostEditorForm().notificationTranslations;
  }
  
  function newPost() {
    editorSessionId.value += 1;
    leaveImageUpload();
    resetCommandFeedback();
    resetRegistrationWorkspace();
    selectedPost.value = null;
    resetForm();
    drawer.value = true;
  }
  
  function resetForm() {
    Object.assign(form, createLifePostEditorForm());
    translationDrafts.value = {};
    editor.markClean();
    saveCheck.reset();
  }

  watch(drawer, (isOpen, wasOpen) => {
    if (!isOpen && wasOpen) {
      editorSessionId.value += 1;
      leaveImageUpload();
      resetCommandFeedback();
      resetRegistrationWorkspace();
    }
  });
  

  function iconLabel(iconName: string) {
    return lifePostIconLabel(iconName, t);
  }
  
  /** When a post happens, in the admin's language (see `formatLifePostWhen`). */
  function formatSchedule(post: LifePost) {
    return formatLifePostWhen(post, t, locale.value);
  }

  function formatDateTime(value: string | null | undefined) {
    return formatLifeDateTime(value, locale.value);
  }
  
  function showToast(message: string, color = "success") {
    snackbar.message = message;
    snackbar.color = color;
    snackbar.show = true;
  }

  /**
   * The reloaded registration figures of the open post. The rest of it stays
   * as the form was filled: with the reloaded revision, saving that form
   * would overwrite an edit another admin made meanwhile.
   */
  function showRegistrationFigures() {
    const open = selectedPost.value;
    const reloaded = posts.value.find((post) => post.id === open?.id);
    if (open && reloaded) {
      selectedPost.value = {
        ...open,
        registrationSummary: reloaded.registrationSummary
      };
    }
  }

  return {
    translationDrafts,
    authStore,
    locale,
    t,
    selectedPost,
    drawer: editor.drawer,
    editor,
    snackbar,
    confirm,
    lifePostIcons,
    sortOptions,
    filters,
    postsError,
    postsRefreshError,
    form,
    registrationFilters,
    registrationPage,
    registrationPageCount,
    registrationTotal,
    registrationInitialErrorMessage,
    registrationRefreshErrorMessage,
    registrationCommandErrorMessage,
    registrationDialogErrorMessages,
    registrationFormErrors,
    registrationEditDialog,
    registrationCreateDialog,
    checkInCodeDialog,
    postsQuery,
    postPages,
    registrationsQuery,
    saveMutation,
    publishMutation,
    submitReviewMutation,
    returnDraftMutation,
    archiveMutation,
    deleteMutation,
    exportPending,
    createPending,
    checkInCodePending,
    updateStatusPending,
    updatePending,
    registrationCommandPending,
    posts,
    registrations,
    saveErrors: saveCheck.errors,
    previewPost,
    imagePreviewUrl,
    uploadImageMutation,
    imageUploadErrorMessage,
    lifePostMutationErrorMessage,
    lifePostCommandPending,
    showToast,
    lifePostAiInput,
    notificationAiInput,
    lifePostAiResource,
    openPost,
    postFilterState,
    refreshPosts,
    newPost,
    saveLifePost,
    submitCurrentLifePostReview,
    returnLifePostToDraft,
    publishCurrentLifePost,
    archiveCurrentLifePost,
    deleteCurrentLifePost,
    openRegistrationEditor,
    openRegistrationCreator,
    registrationFilterState,
    setRegistrationPage,
    closeCheckInCodeDialog,
    exportRegistrations,
    createRegistration,
    createCheckInCode,
    updateRegistrationStatus,
    updateRegistration,
    iconLabel,
    formatSchedule,
    formatDateTime,
    uploadSelectedImage,
    clearImage,
    applyLifePostAiDraft,
    applyNotificationAiDraft,
    requestArchive,
    requestDelete
  };
}
