<script setup lang="ts">
import { computed, ref } from "vue";

import { useI18n } from "@/core/i18n/i18n";

import {
  formatSermonFileSize,
  sermonAudioAccept,
  sermonAudioProblem,
  sermonCoverAccept,
  sermonCoverProblem,
  sermonTextAccept,
  sortSermonFiles
} from "../sermon_files";

/** Takes the audio, full text and cover of a new sermon, together or apart. */
defineProps<{
  /** The file the full text came from. */
  textName: string;
  disabled: boolean;
}>();

const audio = defineModel<File | null>("audio", { required: true });
const cover = defineModel<File | null>("cover", { required: true });
const emit = defineEmits<{ text: [file: File] }>();

const { t } = useI18n();
const picker = ref<HTMLInputElement | null>(null);
const over = ref(false);
const refused = ref("");
const problem = computed(
  () =>
    (audio.value && sermonAudioProblem(audio.value, t)) ||
    (cover.value && sermonCoverProblem(cover.value, t))
);

function take(files: FileList | null | undefined) {
  over.value = false;
  if (!files?.length) return;
  const sorted = sortSermonFiles([...files]);
  if (sorted.audio) audio.value = sorted.audio;
  if (sorted.cover) cover.value = sorted.cover;
  if (sorted.text) emit("text", sorted.text);
  refused.value = sorted.others.map((file) => file.name).join(", ");
}

function chosen(event: Event) {
  const input = event.target as HTMLInputElement;
  take(input.files);
  input.value = "";
}
</script>

<template>
  <div>
    <button
      type="button"
      class="sermon-drop"
      :class="{ 'sermon-drop--over': over }"
      :disabled="disabled"
      @click="picker?.click()"
      @dragenter.prevent="over = true"
      @dragover.prevent="over = true"
      @dragleave.prevent="over = false"
      @drop.prevent="take($event.dataTransfer?.files)"
    >
      <v-icon icon="mdi-upload" size="24" aria-hidden="true" />
      <span class="sermon-drop__title">{{ t("sermons.dropTitle") }}</span>
      <span class="sermon-drop__help">{{ t("sermons.dropHelp") }}</span>
    </button>
    <input
      ref="picker"
      type="file"
      hidden
      multiple
      :accept="`${sermonAudioAccept},${sermonTextAccept},${sermonCoverAccept}`"
      @change="chosen"
    />

    <ul v-if="audio || textName || cover" class="sermon-drop__files">
      <li v-if="audio">
        <v-icon icon="mdi-music-note" size="18" aria-hidden="true" />
        <span class="sermon-drop__name">{{ audio.name }}</span>
        <span class="sermon-drop__help">{{ formatSermonFileSize(audio.size) }}</span>
        <v-btn
          icon="mdi-close"
          size="x-small"
          variant="text"
          :aria-label="t('Delete audio')"
          :disabled="disabled"
          @click="audio = null"
        />
      </li>
      <li v-if="textName">
        <v-icon icon="mdi-file-document-outline" size="18" aria-hidden="true" />
        <span class="sermon-drop__name">{{ textName }}</span>
      </li>
      <li v-if="cover">
        <v-icon icon="mdi-image-outline" size="18" aria-hidden="true" />
        <span class="sermon-drop__name">{{ cover.name }}</span>
        <span class="sermon-drop__help">{{ formatSermonFileSize(cover.size) }}</span>
        <v-btn
          icon="mdi-close"
          size="x-small"
          variant="text"
          :aria-label="t('settings.landing.removeImage')"
          :disabled="disabled"
          @click="cover = null"
        />
      </li>
    </ul>
    <v-alert v-if="problem" type="error" variant="tonal" class="mt-3">
      {{ problem }}
    </v-alert>
    <v-alert v-if="refused" type="warning" variant="tonal" class="mt-3">
      {{ t("sermons.dropRefused").replace("{files}", refused) }}
    </v-alert>
  </div>
</template>

<style scoped>
.sermon-drop {
  display: flex;
  width: 100%;
  flex-direction: column;
  align-items: center;
  gap: var(--mbc-space-xs);
  padding: var(--mbc-space-xl) var(--mbc-space-lg);
  border: 2px dashed var(--mbc-line-strong);
  border-radius: var(--mbc-radius-lg);
  background: var(--mbc-surface-subtle);
  color: var(--mbc-text);
  cursor: pointer;
}

.sermon-drop:hover:not(:disabled),
.sermon-drop:focus-visible,
.sermon-drop--over {
  border-color: var(--mbc-accent);
}

.sermon-drop__title {
  font-weight: 600;
}

.sermon-drop__help {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}

.sermon-drop__files {
  margin: var(--mbc-space-md) 0 0;
  padding: 0;
  list-style: none;
}

.sermon-drop__files li {
  display: flex;
  min-height: 32px;
  align-items: center;
  gap: var(--mbc-space-sm);
}

.sermon-drop__name {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
