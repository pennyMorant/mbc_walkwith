import { describe, expect, test } from "bun:test";

const component = await Bun.file(
  new URL(
    "../src/features/settings/components/MediaImagePicker.vue",
    import.meta.url
  )
).text();

describe("media image picker", () => {
  test("keeps library loading and upload state independent", () => {
    expect(component).toContain("const libraryLoading = ref(false)");
    expect(component).toContain("const uploadLoading = ref(false)");
    expect(component).toContain("const libraryError = ref(\"\")");
    expect(component).toContain("const uploadError = ref(\"\")");
    expect(component).toContain("libraryLoading.value = true");
    expect(component).toContain("libraryLoading.value = false");
    expect(component).toContain(':loading="uploadLoading"');
  });

  test("uses shared retryable data presentation for the media library", () => {
    expect(component).toContain(
      'import AdminDataState from "@/core/ui/AdminDataState.vue"'
    );
    expect(component).toContain("<AdminDataState");
    expect(component).toContain(':error-message="libraryError"');
    expect(component).toContain(':retry-label="t(\'common.refresh\')"');
    expect(component).toContain('@retry="reloadAssets"');
    expect(component).not.toContain("<v-empty-state");
  });

  // How the wrapper keeps an upload's id is in image_upload_submission.test.ts.
  test("choosing an image again after a failed upload is safe", () => {
    expect(component).toContain(
      "const uploadImage = retryableUpload(uploadMediaImage)"
    );
    expect(component).toContain("await uploadImage(file, props.altText)");
    expect(component.match(/uploadMediaImage/g)).toHaveLength(2);
  });

  // That a forgotten list is read again is in media_image_library.test.ts.
  test("opening the library reads it again", () => {
    expect(component).toContain('@click="openLibrary"');
    expect(component).toMatch(
      /function openLibrary\(\) \{\s+dialog\.value = true;\s+return reloadAssets\(\);/
    );
    expect(component).toMatch(
      /function reloadAssets\(\) \{\s+forgetMediaImages\(\);\s+return loadAssets\(\);/
    );
  });

  test("exposes the selected asset visually and semantically", () => {
    expect(component).toContain("media-option--selected");
    expect(component).toContain(':aria-pressed="asset.id === modelValue"');
    expect(component).toContain('icon="mdi-check-circle"');
    expect(component).toContain(".media-option:focus-visible");
  });
});
