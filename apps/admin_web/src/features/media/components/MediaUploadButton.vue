<script setup lang="ts">
import { ref } from "vue";

import { useI18n } from "@/core/i18n/i18n";

// The page's primary action: picks one image and hands it to the page.
defineProps<{ loading: boolean }>();
const emit = defineEmits<{ upload: [file: File] }>();
const fileInput = ref<HTMLInputElement | null>(null);
const { t } = useI18n();

function selectFile() {
  fileInput.value?.click();
}

function onFileChange(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (file) emit("upload", file);
  target.value = "";
}
</script>

<template>
  <input
    ref="fileInput"
    hidden
    type="file"
    accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
    @change="onFileChange"
  />
  <v-btn
    color="primary"
    prepend-icon="mdi-cloud-upload-outline"
    :loading="loading"
    @click="selectFile"
  >
    {{ t("media.upload") }}
  </v-btn>
</template>
