<script setup lang="ts">
import type {
  MediaAsset,
  MediaAssetUsage,
  MediaAssetUpdateRequest,
  MediaConsentStatus
} from "@mbc/api-contracts";
import { computed, reactive, ref, watch } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmDialog from "@/core/ui/AdminConfirmDialog.vue";
import AdminDialogActions from "@/core/ui/AdminDialogActions.vue";
import AdminDialogHeader from "@/core/ui/AdminDialogHeader.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";

import { mediaLabel, mediaLabelItems } from "../media_presenters";

const props = defineProps<{
  modelValue: boolean;
  asset: MediaAsset | null;
  saving: boolean;
  error: string;
  usages: MediaAssetUsage[];
  usagesLoading: boolean;
  usagesError: string;
  usagesRefreshError: string;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  retryUsages: [];
  save: [input: MediaAssetUpdateRequest];
}>();
const { t } = useI18n();
const consentStatuses: MediaConsentStatus[] = [
  "pending",
  "approved",
  "restricted"
];
const form = reactive({
  consentStatus: "pending" as MediaConsentStatus,
  altText: "",
  caption: "",
  copyrightSource: "",
  focalX: 50,
  focalY: 50
});
const restrictionConfirmation = ref(false);
const editor = useDrawerDirtyGuard({
  drawer: computed({
    get: () => props.modelValue,
    set: (open: boolean) => emit("update:modelValue", open)
  }),
  forms: { asset: () => form }
});
const editorDialog = editor.drawer;

watch(
  [() => props.asset, () => props.modelValue],
  ([asset, open]) => {
    if (!asset || !open) return;
    form.consentStatus = asset.consentStatus;
    form.altText = asset.altText;
    form.caption = asset.caption;
    form.copyrightSource = asset.copyrightSource ?? "";
    form.focalX = asset.focalX;
    form.focalY = asset.focalY;
    editor.markClean();
    restrictionConfirmation.value = false;
  },
  { immediate: true }
);

function close() {
  if (!props.saving) editorDialog.value = false;
}

function requestSave() {
  if (
    props.asset?.consentStatus === "approved" &&
    form.consentStatus !== "approved" &&
    props.usages.length > 0
  ) {
    restrictionConfirmation.value = true;
    return;
  }
  save();
}

function save() {
  restrictionConfirmation.value = false;
  emit("save", {
    consentStatus: form.consentStatus,
    altText: form.altText,
    caption: form.caption,
    copyrightSource: form.copyrightSource.trim() || null,
    focalX: form.focalX,
    focalY: form.focalY
  });
}
</script>

<template>
  <v-dialog
    v-model="editorDialog"
    :aria-label="t('media.editTitle')"
    max-width="720"
    :persistent="saving"
  >
    <v-card v-if="asset">
      <AdminDialogHeader
        :title="t('media.editTitle')"
        :subtitle="asset.originalFileName"
        :close-label="t('common.close')"
        :close-disabled="saving"
        @close="close"
      />
      <v-card-text class="media-form">
        <div class="media-preview">
          <v-img
            v-if="asset.url"
            class="media-preview__image"
            :src="asset.url"
            :alt="asset.altText"
            aspect-ratio="1.8"
            cover
          />
          <v-icon v-else icon="mdi-image-lock-outline" size="48" />
        </div>
        <v-select
          v-model="form.consentStatus"
          :items="mediaLabelItems(t, 'consentStatus', consentStatuses)"
          :label="t('media.consentStatus')"
          variant="outlined"
          :disabled="saving"
        />
        <v-text-field
          v-model="form.altText"
          :label="t('media.altText')"
          variant="outlined"
          maxlength="500"
          counter
          :disabled="saving"
        />
        <v-textarea
          v-model="form.caption"
          :label="t('media.caption')"
          variant="outlined"
          maxlength="2000"
          counter
          rows="3"
          auto-grow
          :disabled="saving"
        />
        <v-text-field
          v-model="form.copyrightSource"
          :label="t('media.copyrightSource')"
          variant="outlined"
          maxlength="500"
          :disabled="saving"
        />
        <div class="media-form__pair">
        <div>
          <div class="media-form__label">
            {{ t("media.focalX") }}: {{ form.focalX }}%
          </div>
          <v-slider
            v-model="form.focalX"
            :min="0"
            :max="100"
            :step="1"
            :disabled="saving"
          />
        </div>
        <div>
          <div class="media-form__label">
            {{ t("media.focalY") }}: {{ form.focalY }}%
          </div>
          <v-slider
            v-model="form.focalY"
            :min="0"
            :max="100"
            :step="1"
            :disabled="saving"
          />
        </div>
        </div>
        <div class="d-flex align-center justify-space-between ga-3 mt-2">
          <div>
            <div class="section-heading">{{ t("media.usagesTitle") }}</div>
            <div class="media-form__meta">{{ t("media.usagesSubtitle") }}</div>
          </div>
          <v-chip size="small" variant="tonal" class="admin-num">{{ usages.length }}</v-chip>
        </div>
        <v-progress-linear v-if="usagesLoading" indeterminate color="primary" />
        <v-alert v-else-if="usagesError" type="error" variant="tonal">
          <div class="d-flex align-center justify-space-between ga-3">
            <span>{{ usagesError }}</span>
            <v-btn size="small" variant="text" @click="emit('retryUsages')">
              {{ t("common.refresh") }}
            </v-btn>
          </div>
        </v-alert>
        <v-alert
          v-if="usagesRefreshError"
          type="warning"
          variant="tonal"
          density="compact"
        >
          <div class="d-flex align-center justify-space-between ga-3">
            <span>{{ usagesRefreshError }}</span>
            <v-btn size="small" variant="text" @click="emit('retryUsages')">
              {{ t("common.refresh") }}
            </v-btn>
          </div>
        </v-alert>
        <v-alert
          v-if="!usagesLoading && !usagesError && usages.length === 0"
          type="info"
          variant="tonal"
        >
          {{ t("media.usagesEmpty") }}
        </v-alert>
        <v-list
          v-else-if="!usagesLoading && !usagesError"
          density="compact"
          class="usage-list"
        >
          <v-list-item
            v-for="usage in usages"
            :key="`${usage.source}:${usage.sourceId}:${usage.slot}`"
            :title="usage.sourceLabel"
            :subtitle="`${mediaLabel(t, 'usageSource', usage.source)} · ${mediaLabel(t, 'usageSlot', usage.slot)}`"
          />
        </v-list>
      </v-card-text>
      <AdminDialogActions
        :error-message="error"
        :cancel-label="t('Cancel')"
        :confirm-label="t('Save')"
        :loading="saving"
        @cancel="close"
        @confirm="requestSave"
      />
    </v-card>
  </v-dialog>
  <AdminConfirmDialog
    v-model="restrictionConfirmation"
    :title="t('media.restrictConfirmTitle')"
    :message="
      t('media.restrictConfirmBody').replace('{count}', String(usages.length))
    "
    :confirm-label="t('media.restrictConfirmAction')"
    :cancel-label="t('Cancel')"
    color="error"
    icon="mdi-image-off-outline"
    :max-width="520"
    @confirm="save"
  />
  <AdminUnsavedChangesDialog :guard="editor" />
</template>

<style scoped>
.media-form {
  display: grid;
  gap: var(--mbc-space-sm);
}

.media-form__pair {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: var(--mbc-space-lg);
}

.media-form__label {
  font-size: var(--mbc-size-table);
}

.media-form__meta {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
}

.media-preview {
  min-height: 180px;
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: var(--mbc-radius-md);
  color: var(--mbc-text-3);
  background: var(--mbc-surface-subtle);
}

/* The grid centres the placeholder icon; the image fills the frame. */
.media-preview__image {
  width: 100%;
}

.usage-list {
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}
</style>
