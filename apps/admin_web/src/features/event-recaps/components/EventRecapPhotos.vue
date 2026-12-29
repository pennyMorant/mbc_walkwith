<script setup lang="ts">
import { maxEventRecapPhotos } from "@mbc/api-contracts";
import { ref } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import { imageFileTypes } from "@/core/media/image_file_check";

import type { useRecapPhotos } from "../composables/use_recap_photos";

const props = defineProps<{
  editor: ReturnType<typeof useRecapPhotos>;
  disabled: boolean;
}>();
const { t } = useI18n();
const { photos, notice, room, shownCoverKey, uploading } = props.editor;
const fileInput = ref<HTMLInputElement | null>(null);
const dragged = ref<string | null>(null);

function onChosen(event: Event) {
  const target = event.target as HTMLInputElement;
  props.editor.add([...(target.files ?? [])]);
  target.value = "";
}

function onDrop(to: number) {
  if (dragged.value) props.editor.move(dragged.value, to);
  dragged.value = null;
}
</script>

<template>
  <section class="recap-photos" :aria-label="t('eventRecap.photos')">
    <div class="d-flex flex-wrap align-center justify-space-between ga-3">
      <div>
        <h3 class="recap-photos__title">
          {{ t("eventRecap.photos") }} {{ photos.length }}/{{ maxEventRecapPhotos }}
        </h3>
        <p class="recap-photos__hint">{{ t("eventRecap.photosHint") }}</p>
      </div>
      <input
        ref="fileInput"
        hidden
        multiple
        type="file"
        :accept="imageFileTypes.join(',')"
        @change="onChosen"
      />
      <v-btn
        variant="outlined"
        prepend-icon="mdi-image-plus-outline"
        :disabled="disabled || room <= 0"
        @click="fileInput?.click()"
      >
        {{ t("eventRecap.addPhotos") }}
      </v-btn>
    </div>
    <p v-if="uploading > 0" class="recap-photos__hint mt-2" role="status">
      {{ t("eventRecap.uploading").replace("{count}", String(uploading)) }}
    </p>
    <v-alert v-if="notice" class="mt-3" type="warning" variant="tonal" density="compact">
      {{ notice }}
    </v-alert>

    <ol v-if="photos.length" class="recap-photos__grid">
      <li
        v-for="(photo, index) in photos"
        :key="photo.key"
        class="recap-photo"
        :class="{ 'recap-photo--dragged': dragged === photo.key }"
        @dragover.prevent
        @drop.prevent="onDrop(index)"
      >
        <!-- Only the picture: text in the caption can still be selected. -->
        <div
          class="recap-photo__picture"
          :draggable="!disabled"
          @dragstart="dragged = photo.key"
          @dragend="dragged = null"
        >
          <img
            v-if="photo.previewUrl"
            :src="photo.previewUrl"
            :alt="photo.caption || t('eventRecap.photoNumber').replace('{number}', String(index + 1))"
            loading="lazy"
          />
          <div v-else class="recap-photo__state">
            <v-progress-circular
              v-if="photo.state === 'uploading' || photo.state === 'waiting'"
              :indeterminate="photo.state === 'uploading'"
              size="24"
              width="2"
            />
            <template v-else>
              <span v-if="photo.name" class="recap-photo__name">{{ photo.name }}</span>
              <span>{{ photo.error || t("eventRecap.photoRestricted") }}</span>
              <v-btn
                v-if="editor.canRetry(photo.key)"
                size="small"
                variant="outlined"
                :disabled="disabled"
                @click="editor.retry(photo.key)"
              >
                {{ t("eventRecap.retry") }}
              </v-btn>
            </template>
          </div>
          <span v-if="photo.key === shownCoverKey" class="recap-photo__cover">
            {{ t("eventRecap.cover") }}
          </span>
        </div>
        <v-text-field
          v-model="photo.caption"
          :label="t('eventRecap.caption')"
          :disabled="disabled"
          density="compact"
          hide-details
          maxlength="200"
          variant="outlined"
        />
        <div class="recap-photo__actions">
          <v-btn
            icon="mdi-arrow-left"
            size="small"
            variant="text"
            :aria-label="t('eventRecap.moveEarlier')"
            :title="t('eventRecap.moveEarlier')"
            :disabled="disabled || index === 0"
            @click="editor.move(photo.key, index - 1)"
          />
          <v-btn
            icon="mdi-arrow-right"
            size="small"
            variant="text"
            :aria-label="t('eventRecap.moveLater')"
            :title="t('eventRecap.moveLater')"
            :disabled="disabled || index === photos.length - 1"
            @click="editor.move(photo.key, index + 1)"
          />
          <v-btn
            icon="mdi-image-check-outline"
            size="small"
            variant="text"
            :aria-label="t('eventRecap.useAsCover')"
            :title="t('eventRecap.useAsCover')"
            :disabled="disabled || !photo.previewUrl || photo.key === shownCoverKey"
            @click="editor.setCover(photo.key)"
          />
          <v-btn
            icon="mdi-delete-outline"
            size="small"
            variant="text"
            :aria-label="t('eventRecap.removePhoto')"
            :title="t('eventRecap.removePhoto')"
            :disabled="disabled"
            @click="editor.remove(photo.key)"
          />
        </div>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.recap-photos__title {
  margin: 0;
  font-size: var(--mbc-size-table);
  font-weight: 500;
}

.recap-photos__hint {
  margin: 2px 0 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}

.recap-photos__grid {
  display: grid;
  margin: var(--mbc-space-lg) 0 0;
  padding: 0;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: var(--mbc-space-lg);
  list-style: none;
}

.recap-photo {
  min-width: 0;
}

.recap-photo__picture[draggable="true"] {
  cursor: grab;
}

.recap-photo--dragged {
  opacity: 0.5;
}

.recap-photo__picture {
  position: relative;
  overflow: hidden;
  margin-bottom: var(--mbc-space-sm);
  border-radius: var(--mbc-radius-md);
  aspect-ratio: 4 / 3;
  background: var(--mbc-surface-subtle);
}

.recap-photo__picture img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.recap-photo__state {
  display: flex;
  height: 100%;
  padding: var(--mbc-space-sm);
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: var(--mbc-text-2);
  font-size: 13px;
  text-align: center;
}

.recap-photo__name {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.recap-photo__cover {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 2px 8px;
  border-radius: var(--mbc-radius-md);
  background: rgb(var(--v-theme-surface));
  font-size: 13px;
}

.recap-photo__actions {
  display: flex;
  justify-content: space-between;
}
</style>
