import {
  type ContentLocale,
  type EventRecap,
  type LifePost,
  youtubeVideoId
} from "@mbc/api-contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, onScopeDispose, reactive, ref, type Ref } from "vue";

import { formatApiErrorMessage, isApiRequestError } from "@/core/api/api_errors";
import {
  getEventRecap,
  publishEventRecap,
  saveEventRecap,
  unpublishEventRecap
} from "@/core/api/event_recaps";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";
import type { TranslationDrafts } from "@/features/content-localization/translation_drafts";

import { eventRecapQueryKey } from "../event_recap_query";
import { useRecapPhotos } from "./use_recap_photos";

/**
 * One event's recap, edited in a dialog that is on the page only while it is
 * open. Publishing also saves what was edited, so what is confirmed is what
 * the website shows.
 */
export function useEventRecapEditor(input: {
  open: Ref<boolean>;
  post: LifePost;
  recap: EventRecap | null;
  t: (key: string) => string;
}) {
  const { post, t } = input;
  const authStore = useAdminAuthStore();
  const queryClient = useQueryClient();
  const toast = useAdminToast();
  const recap = ref(input.recap);
  const form = reactive({
    sourceLocale: post.sourceLocale as ContentLocale,
    body: "",
    videoUrl: "",
    albumUrl: ""
  });
  const photos = useRecapPhotos(t);
  const translationDrafts = ref<TranslationDrafts>({});
  const consentConfirmed = ref(false);
  const confirming = ref<"publish" | "save" | null>(null);
  // The last button pressed: a draft may be saved without its text.
  const publishing = ref(false);

  const guard = useDrawerDirtyGuard({
    drawer: input.open,
    forms: {
      recap: () => ({
        ...form,
        cover: photos.cover.value,
        photos: photos.photos.value.map(({ key, mediaId, caption }) => [
          mediaId ?? key,
          caption
        ])
      }),
      translations: () => translationDrafts.value
    }
  });
  fill(input.recap);

  const isPublished = computed(() => recap.value?.status === "published");
  const canPublish = computed(() => authStore.can("life_posts:publish"));
  const canEdit = computed(
    () =>
      authStore.can("life_posts:update") &&
      (!isPublished.value || canPublish.value)
  );
  const check = useFormCheck(() => ({
    body:
      (isPublished.value || publishing.value) && !form.body.trim()
        ? t("eventRecap.bodyRequired")
        : null,
    videoUrl:
      form.videoUrl.trim() && !youtubeVideoId(form.videoUrl.trim())
        ? t("eventRecap.videoInvalid")
        : null,
    albumUrl:
      form.albumUrl.trim() && !isSecureLink(form.albumUrl.trim())
        ? t("eventRecap.albumInvalid")
        : null
  }));
  const hasNewPhotos = computed(() => {
    const saved = new Set(recap.value?.photos.map((photo) => photo.mediaId));
    return photos.uploaded.value.some((photo) => !saved.has(photo.mediaId));
  });

  const command = useMutation({
    mutationFn: (run: () => Promise<{ recap: EventRecap; done: string }>) =>
      run(),
    onSuccess: ({ recap: changed, done }) => {
      remember(changed);
      confirming.value = null;
      toast.show(t(done));
    }
  });
  const conflict = computed(
    () =>
      isApiRequestError(command.error.value) &&
      command.error.value.hasCode("event_recap_state_changed")
  );

  async function saveForm() {
    const saved = await saveEventRecap(post.id, {
      expectedRevision: recap.value?.revision ?? 0,
      sourceLocale: form.sourceLocale,
      body: form.body,
      videoUrl: form.videoUrl.trim() || null,
      albumUrl: form.albumUrl.trim() || null,
      photos: photos.uploaded.value,
      coverMediaId: photos.cover.value,
      photoConsentConfirmed: consentConfirmed.value
    });
    // Shown now, so that trying again after a failed publish starts from it.
    // The form was locked meanwhile; photos that failed to upload stay.
    form.body = saved.body;
    const unsent = photos.fill(saved);
    remember(saved);
    guard.markClean("recap");
    photos.restore(unsent);
    return saved;
  }

  function save() {
    publishing.value = false;
    if (!ready()) return;
    if (isPublished.value && hasNewPhotos.value) {
      askConsent("save");
      return;
    }
    runSave();
  }

  function requestPublish() {
    publishing.value = true;
    if (ready()) askConsent("publish");
  }

  function confirm() {
    if (confirming.value === "save") runSave();
    else runPublish();
  }

  function runSave() {
    command.mutate(async () => ({
      recap: await saveForm(),
      done: "eventRecap.saved"
    }));
  }

  function runPublish() {
    command.mutate(async () => {
      const current =
        guard.isFormDirty("recap") && canEdit.value
          ? await saveForm()
          : recap.value!;
      return {
        recap: await publishEventRecap(post.id, {
          expectedRevision: current.revision,
          photoConsentConfirmed: consentConfirmed.value
        }),
        done: "eventRecap.published"
      };
    });
  }

  function unpublish() {
    command.mutate(async () => ({
      recap: await unpublishEventRecap(post.id, recap.value!.revision),
      done: "eventRecap.unpublished"
    }));
  }

  function askConsent(purpose: "publish" | "save") {
    consentConfirmed.value = false;
    command.reset();
    confirming.value = purpose;
  }

  function ready() {
    return (
      check.check() && photos.uploading.value === 0 && !command.isPending.value
    );
  }

  /** After another admin's change: theirs replaces what is edited here. */
  function reload() {
    guard.requestLeave(async () => {
      try {
        fill(await getEventRecap(post.id));
        command.reset();
        confirming.value = null;
      } catch (error) {
        toast.show(formatApiErrorMessage(error, t), "error");
      }
    });
  }

  function fill(value: EventRecap | null) {
    form.sourceLocale = value?.sourceLocale ?? post.sourceLocale;
    form.body = value?.body ?? "";
    form.videoUrl = value?.videoUrl ?? "";
    form.albumUrl = value?.albumUrl ?? "";
    photos.fill(value);
    translationDrafts.value = {};
    guard.markClean();
    remember(value);
  }

  function remember(value: EventRecap | null) {
    recap.value = value;
    queryClient.setQueryData(eventRecapQueryKey(post.id), value);
  }

  onScopeDispose(photos.clear);

  return {
    canEdit,
    canPublish,
    check,
    confirm,
    confirming,
    conflict,
    consentConfirmed,
    errorMessage: computed(() => formatApiErrorMessage(command.error.value, t)),
    form,
    guard,
    isPublished,
    pending: command.isPending,
    photos,
    recap,
    reload,
    requestPublish,
    save,
    translationDrafts,
    unpublish
  };
}

function isSecureLink(link: string) {
  return URL.canParse(link) && link.startsWith("https://");
}
