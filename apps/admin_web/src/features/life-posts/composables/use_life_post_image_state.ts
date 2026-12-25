import { useMutation } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { uploadLifePostImage } from "@/core/api/life_posts";
import { retryableUpload } from "@/core/api/retryable_upload";

type Translate = (key: string) => string;

type LifePostImageForm = {
  imageMediaId: string | null;
  imageUrl: string;
};

type UseLifePostImageStateInput = {
  form: LifePostImageForm;
  t: Translate;
  showToast: (message: string, color?: string) => void;
  nullableTrimmed: (value: string) => string | null;
};

const maxLifePostImageBytes = 8 * 1024 * 1024;
const allowedLifePostImageTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif"
]);

export function useLifePostImageState(input: UseLifePostImageStateInput) {
  const { form, t, showToast, nullableTrimmed } = input;
  const selectedImageUploadError = ref<string | null>(null);
  const imagePreviewUrl = computed(() => nullableTrimmed(form.imageUrl));

  // Counts the posts the form has shown: an upload belongs to the one it was
  // chosen for.
  let shownPost = 0;

  const uploadImage = retryableUpload(uploadLifePostImage);
  const uploadImageMutation = useMutation({
    mutationFn: (upload: { file: File; shownPost: number }) =>
      uploadImage(upload.file),
    onSuccess: (image, upload) => {
      if (upload.shownPost !== shownPost) return;
      form.imageMediaId = image.mediaId;
      form.imageUrl = image.imageUrl;
      showToast(t("Image uploaded."));
    }
  });

  const imageUploadErrorMessage = computed(
    () =>
      selectedImageUploadError.value ||
      formatApiErrorMessage(uploadImageMutation.error.value, t)
  );

  function uploadSelectedImage(files: File | File[] | null) {
    const file = Array.isArray(files) ? files[0] : files;
    if (file) {
      const validationError = validateImageUpload(file, t);
      if (validationError) {
        selectedImageUploadError.value = validationError;
        return;
      }
      selectedImageUploadError.value = null;
      uploadImageMutation.mutate({ file, shownPost });
    }
  }

  /**
   * The form shows another post, or closed: an upload still running, or its
   * error, stays out of it. A save that refills the form with the same post
   * is not a change of post.
   */
  function leaveImageUpload() {
    shownPost += 1;
    selectedImageUploadError.value = null;
    uploadImageMutation.reset();
  }

  function clearImage() {
    form.imageMediaId = null;
    form.imageUrl = "";
    selectedImageUploadError.value = null;
  }

  return {
    imagePreviewUrl,
    uploadImageMutation,
    imageUploadErrorMessage,
    uploadSelectedImage,
    leaveImageUpload,
    clearImage
  };
}

function validateImageUpload(file: File, t: Translate) {
  if (file.size <= 0) {
    return t("Image file is empty.");
  }
  if (file.size > maxLifePostImageBytes) {
    return t("Image file is too large.");
  }
  if (file.type && !allowedLifePostImageTypes.has(file.type)) {
    return t("Unsupported image file type.");
  }
  return null;
}
