<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import { computed, onScopeDispose, ref, watch } from "vue";

import { getDirectoryPhoto } from "@/core/api/church_directory";
import { useI18n } from "@/core/i18n/i18n";

/** The family's or one person's photo, with what can be done to it. */
const props = defineProps<{
  photoId: string | null;
  label: string;
  /** Whose photo, for a screen reader. */
  name: string;
  /** Whether this account may change it. */
  canEdit: boolean;
  disabled: boolean;
}>();
const emit = defineEmits<{ upload: [file: File]; remove: [] }>();

const { t } = useI18n();
const input = ref<HTMLInputElement | null>(null);
const query = useQuery({
  queryKey: computed(() => ["church-directory-photo", props.photoId]),
  queryFn: () => getDirectoryPhoto(props.photoId!),
  enabled: computed(() => props.photoId !== null),
  // A new photo has a new id.
  staleTime: Infinity,
  gcTime: 60_000
});
const address = ref("");
watch(
  () => (props.photoId ? query.data.value : undefined),
  (photo) => {
    release();
    if (photo) address.value = URL.createObjectURL(photo);
  },
  { immediate: true }
);
onScopeDispose(release);

function release() {
  if (address.value) URL.revokeObjectURL(address.value);
  address.value = "";
}

function chosen(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (file) emit("upload", file);
  target.value = "";
}
</script>

<template>
  <div class="directory-photo">
    <div v-if="photoId" class="directory-photo__frame">
      <img v-if="address" :src="address" :alt="`${label} · ${name}`" />
      <span v-else-if="query.isError.value">{{ t("directory.photoFailed") }}</span>
      <v-progress-circular v-else indeterminate size="20" width="2" />
    </div>
    <div class="directory-photo__side">
      <div class="directory-photo__label">{{ label }}</div>
      <div v-if="canEdit" class="d-flex flex-wrap ga-2">
        <input
          ref="input"
          hidden
          type="file"
          accept="image/jpeg,image/png,image/webp"
          @change="chosen"
        />
        <v-btn
          size="small"
          variant="outlined"
          prepend-icon="mdi-image-plus-outline"
          :disabled="disabled"
          :aria-label="`${t(photoId ? 'directory.photoReplace' : 'directory.photoAdd')} · ${name}`"
          @click="input?.click()"
        >
          {{ t(photoId ? "directory.photoReplace" : "directory.photoAdd") }}
        </v-btn>
        <v-btn
          v-if="photoId"
          size="small"
          variant="text"
          color="error"
          :disabled="disabled"
          :aria-label="`${t('directory.photoRemove')} · ${name}`"
          @click="$emit('remove')"
        >
          {{ t("directory.photoRemove") }}
        </v-btn>
      </div>
      <span v-else-if="!photoId" class="text-medium-emphasis">—</span>
    </div>
  </div>
</template>

<style scoped>
.directory-photo {
  display: flex;
  align-items: center;
  gap: var(--mbc-space-md);
}

.directory-photo__frame {
  display: grid;
  width: 96px;
  height: 96px;
  flex: 0 0 96px;
  place-items: center;
  overflow: hidden;
  border: 1px solid var(--mbc-line);
  border-radius: var(--mbc-radius-sm);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  text-align: center;
}

.directory-photo__frame img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.directory-photo__side {
  display: grid;
  min-width: 0;
  gap: var(--mbc-space-sm);
}

.directory-photo__label {
  font-size: var(--mbc-size-table);
  font-weight: 500;
}
</style>
