import {
  type EventRecap,
  maxEventRecapPhotos
} from "@mbc/api-contracts";
import { computed, ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { uploadLifePostImage } from "@/core/api/life_posts";
import { retryableUpload } from "@/core/api/retryable_upload";
import { imageFileProblem } from "@/core/media/image_file_check";

export type RecapPhoto = {
  key: string;
  /** Null until it is uploaded. */
  mediaId: string | null;
  caption: string;
  /** Null for a photo the media library restricts, or not uploaded yet. */
  previewUrl: string | null;
  name: string;
  state: "ready" | "waiting" | "uploading" | "failed";
  error: string;
};

// More at once would hold too many full-size photos in memory.
const uploadsAtOnce = 3;

/**
 * The photos of the recap being edited, in order. Many are chosen at once;
 * each uploads on its own, so one that fails is tried again without the
 * others.
 */
export function useRecapPhotos(t: (key: string) => string) {
  const photos = ref<RecapPhoto[]>([]);
  const coverMediaId = ref<string | null>(null);
  const notice = ref("");
  const files = new Map<string, File>();
  const upload = retryableUpload(uploadLifePostImage);

  const uploading = computed(
    () =>
      photos.value.filter((photo) =>
        ["waiting", "uploading"].includes(photo.state)
      ).length
  );
  const uploaded = computed(() =>
    photos.value.flatMap(({ mediaId, caption }) =>
      mediaId ? [{ mediaId, caption: caption.trim() }] : []
    )
  );
  const cover = computed(
    () =>
      photos.value.find((photo) => photo.mediaId === coverMediaId.value)
        ?.mediaId ?? null
  );
  /** What the website uses: the chosen cover, or the first photo it can show. */
  const shownCoverKey = computed(() => {
    const shown = photos.value.filter((photo) => photo.previewUrl);
    const chosen = shown.find((photo) => photo.mediaId === cover.value);
    return (chosen ?? shown[0])?.key ?? null;
  });
  const room = computed(() => maxEventRecapPhotos - photos.value.length);

  /** Shows the saved photos, and returns those that were not uploaded. */
  function fill(recap: EventRecap | null): RecapPhoto[] {
    const unsent = photos.value.filter((photo) => !photo.mediaId);
    coverMediaId.value = recap?.coverMediaId ?? null;
    notice.value = "";
    photos.value = (recap?.photos ?? []).map((photo) => ({
      key: photo.mediaId,
      mediaId: photo.mediaId,
      caption: photo.caption,
      previewUrl: photo.previewUrl,
      name: "",
      state: "ready",
      error: ""
    }));
    return unsent;
  }

  /** Puts photos `fill` returned back, to be tried again. */
  function restore(unsent: RecapPhoto[]) {
    photos.value.push(...unsent);
  }

  function add(chosen: File[]) {
    notice.value =
      chosen.length > room.value ? t("eventRecap.tooManyPhotos") : "";
    for (const file of chosen.slice(0, Math.max(room.value, 0))) {
      const problem = imageFileProblem(file);
      const key = crypto.randomUUID();
      if (!problem) files.set(key, file);
      photos.value.push({
        key,
        mediaId: null,
        caption: "",
        previewUrl: null,
        name: file.name,
        state: problem ? "failed" : "waiting",
        error: problem ? t(problem) : ""
      });
    }
    uploadNext();
  }

  function retry(key: string) {
    const photo = find(key);
    if (!photo || !files.has(key)) return;
    photo.state = "waiting";
    photo.error = "";
    uploadNext();
  }

  const canRetry = (key: string) => files.has(key);

  function uploadNext() {
    const running = photos.value.filter((photo) => photo.state === "uploading");
    const waiting = photos.value.filter((photo) => photo.state === "waiting");
    for (const photo of waiting.slice(0, uploadsAtOnce - running.length)) {
      photo.state = "uploading";
      void send(photo.key);
    }
  }

  async function send(key: string) {
    try {
      const image = await upload(files.get(key)!);
      const photo = find(key);
      // The same picture chosen twice is one photo of the recap.
      if (photo && photos.value.some(({ mediaId }) => mediaId === image.mediaId)) {
        remove(key);
      } else if (photo) {
        photo.mediaId = image.mediaId;
        photo.previewUrl = image.previewUrl;
        photo.state = "ready";
      }
      files.delete(key);
    } catch (error) {
      const photo = find(key);
      if (photo) {
        photo.state = "failed";
        photo.error = formatApiErrorMessage(error, t);
      }
    }
    uploadNext();
  }

  function remove(key: string) {
    photos.value = photos.value.filter((photo) => photo.key !== key);
    files.delete(key);
    notice.value = "";
  }

  /** Puts a photo where another one is; that one moves aside. */
  function move(key: string, to: number) {
    const from = photos.value.findIndex((photo) => photo.key === key);
    if (from < 0 || to < 0 || to >= photos.value.length || from === to) return;
    const [photo] = photos.value.splice(from, 1);
    photos.value.splice(to, 0, photo!);
  }

  function setCover(key: string) {
    coverMediaId.value = find(key)?.mediaId ?? null;
  }

  /** The dialog closed: uploads still running have nowhere to go. */
  function clear() {
    photos.value = [];
    files.clear();
  }

  function find(key: string) {
    return photos.value.find((photo) => photo.key === key);
  }

  return {
    photos,
    cover,
    notice,
    room,
    shownCoverKey,
    uploading,
    uploaded,
    add,
    canRetry,
    clear,
    fill,
    move,
    remove,
    restore,
    retry,
    setCover
  };
}
