<script setup lang="ts">
import type { MediaAsset } from "@mbc/api-contracts";
import { computed, onMounted, ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import {
  forgetMediaImages,
  listMediaImages,
  uploadMediaImage
} from "@/core/api/media";
import { retryableUpload } from "@/core/api/retryable_upload";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminDialogHeader from "@/core/ui/AdminDialogHeader.vue";

const props = withDefaults(
  defineProps<{
    modelValue: string | null;
    altText?: string;
  }>(),
  { altText: "" }
);
const emit = defineEmits<{
  "update:modelValue": [value: string | null];
}>();
const { t } = useI18n();
const uploadImage = retryableUpload(uploadMediaImage);
const input = ref<HTMLInputElement | null>(null);
const dialog = ref(false);
const libraryLoading = ref(false);
const uploadLoading = ref(false);
const assets = ref<MediaAsset[]>([]);
const libraryError = ref("");
const uploadError = ref("");
const previewUrl = computed(
  () => assets.value.find((asset) => asset.id === props.modelValue)?.url ?? ""
);

// Only the last read counts: an earlier one may miss newer images.
let latestLoad = 0;

onMounted(loadAssets);

// The library changes while the page is open, here or by another admin.
function openLibrary() {
  dialog.value = true;
  return reloadAssets();
}

function reloadAssets() {
  forgetMediaImages();
  return loadAssets();
}

async function loadAssets() {
  const load = ++latestLoad;
  libraryLoading.value = true;
  libraryError.value = "";
  try {
    const images = await listMediaImages();
    if (load === latestLoad) assets.value = images;
  } catch (cause) {
    if (load === latestLoad) libraryError.value = formatApiErrorMessage(cause, t);
  } finally {
    if (load === latestLoad) libraryLoading.value = false;
  }
}

async function onFileChange(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  uploadLoading.value = true;
  uploadError.value = "";
  try {
    const asset = await uploadImage(file, props.altText);
    assets.value = [asset, ...assets.value.filter((item) => item.id !== asset.id)];
    select(asset);
  } catch (cause) {
    uploadError.value = formatApiErrorMessage(cause, t);
  } finally {
    uploadLoading.value = false;
    if (input.value) input.value.value = "";
  }
}

function select(asset: MediaAsset) {
  emit("update:modelValue", asset.id);
  dialog.value = false;
}
</script>

<template>
  <div class="media-picker">
    <div class="media-preview">
      <v-img v-if="previewUrl" :src="previewUrl" cover />
      <v-icon v-else class="media-preview__empty" icon="mdi-image-outline" size="24" />
    </div>
    <div class="media-actions">
      <input
        ref="input"
        hidden
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        @change="onFileChange"
      />
      <v-btn
        prepend-icon="mdi-cloud-upload-outline"
        variant="outlined"
        :loading="uploadLoading"
        @click="input?.click()"
      >
        {{ t("settings.landing.uploadImage") }}
      </v-btn>
      <v-btn
        prepend-icon="mdi-image-multiple-outline"
        variant="text"
        @click="openLibrary"
      >
        {{ t("settings.landing.chooseImage") }}
      </v-btn>
      <v-btn
        v-if="modelValue"
        icon="mdi-close"
        variant="text"
        size="small"
        class="text-medium-emphasis"
        :aria-label="t('settings.landing.removeImage')"
        :title="t('settings.landing.removeImage')"
        @click="emit('update:modelValue', null)"
      />
    </div>
    <v-alert
      v-if="uploadError"
      type="error"
      variant="tonal"
      density="compact"
    >
      {{ uploadError }}
    </v-alert>
  </div>

  <v-dialog
    v-model="dialog"
    :aria-label="t('settings.landing.mediaLibrary')"
    max-width="920"
  >
    <v-card>
      <AdminDialogHeader
        :title="t('settings.landing.mediaLibrary')"
        :close-label="t('common.close')"
        @close="dialog = false"
      />
      <v-card-text>
        <AdminDataState
          :pending="libraryLoading"
          :error-message="libraryError"
          :empty="assets.length === 0"
          :empty-title="t('settings.landing.emptyMedia')"
          empty-icon="mdi-image-off-outline"
          :retry-label="t('common.refresh')"
          @retry="reloadAssets"
        >
          <div class="media-grid">
            <button
              v-for="asset in assets"
              :key="asset.id"
              type="button"
              class="media-option"
              :class="{ 'media-option--selected': asset.id === modelValue }"
              :aria-pressed="asset.id === modelValue"
              @click="select(asset)"
            >
              <v-img
                :src="asset.previewUrl ?? asset.url ?? ''"
                :alt="asset.altText"
                aspect-ratio="1.5"
                cover
              />
              <v-icon
                v-if="asset.id === modelValue"
                class="media-option__selected"
                icon="mdi-check-circle"
                size="20"
                aria-hidden="true"
              />
              <span>{{ asset.altText || asset.originalFileName }}</span>
            </button>
          </div>
        </AdminDataState>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.media-picker {
  display: grid;
  gap: var(--mbc-space-md);
}

/* The chosen image, or an empty well with a quiet image mark. */
.media-preview {
  display: grid;
  width: 100%;
  min-height: 120px;
  max-height: 220px;
  overflow: hidden;
  place-items: center;
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}

.media-preview__empty {
  color: var(--mbc-text-3);
}

.media-preview :deep(.v-img) {
  width: 100%;
  height: 220px;
}

.media-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--mbc-space-sm);
}

.media-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: var(--mbc-space-md);
}

.media-option {
  position: relative;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--mbc-line);
  border-radius: var(--mbc-radius-lg);
  background: var(--mbc-surface);
  color: var(--mbc-text);
  text-align: left;
  cursor: pointer;
  transition: border-color var(--mbc-duration-fast) var(--mbc-ease-standard);
}

@media (hover: hover) {
  .media-option:hover {
    border-color: var(--mbc-line-strong);
  }
}

.media-option:focus-visible {
  outline: 2px solid var(--mbc-accent);
  outline-offset: 2px;
}

.media-option--selected {
  border-color: var(--mbc-accent);
  box-shadow: inset 0 0 0 1px var(--mbc-accent);
}

/* The selected mark sits on a small surface disc so it reads on any image. */
.media-option__selected {
  position: absolute;
  top: var(--mbc-space-sm);
  right: var(--mbc-space-sm);
  border-radius: var(--mbc-radius-full);
  background: var(--mbc-surface);
  color: var(--mbc-accent);
}

.media-option span {
  display: block;
  padding: var(--mbc-space-sm) var(--mbc-space-md);
  overflow: hidden;
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
