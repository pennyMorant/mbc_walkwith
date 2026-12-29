<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmAction from "@/core/ui/AdminConfirmAction.vue";
import { useConfirmAction, withNames } from "@/core/ui/use_confirm_action";

import { useAndroidTestApp } from "../composables/use_android_test_app";

/** Beside the store links: the Android test version, uploaded as a file. */
defineProps<{ canUpdate: boolean }>();

const { t } = useI18n();
const confirm = useConfirmAction();
const { query, publish, withdraw, errorMessage } = useAndroidTestApp();
const picker = ref<HTMLInputElement | null>(null);

const release = computed(() => query.data.value ?? null);
const uploading = computed(() => publish.isPending.value);
const facts = computed(() =>
  release.value
    ? withNames(t("settings.testApp.offered"), {
        version: release.value.version,
        size: `${Math.max(1, Math.round(release.value.sizeBytes / 1_000_000))} MB`
      })
    : t("settings.testApp.none")
);

function chosen(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) publish.mutate(file);
}

function askWithdraw() {
  confirm.ask({
    title: t("settings.testApp.withdrawTitle"),
    message: t("settings.testApp.withdrawMessage"),
    confirmLabel: t("settings.testApp.withdraw"),
    action: () => withdraw.mutate()
  });
}

// Leaving the page would cut the upload off.
function holdPage(event: BeforeUnloadEvent) {
  if (uploading.value) event.preventDefault();
}
onMounted(() => window.addEventListener("beforeunload", holdPage));
onBeforeUnmount(() => window.removeEventListener("beforeunload", holdPage));
</script>

<template>
  <div class="test-app">
    <div class="test-app__main">
      <div class="test-app__title">{{ t("settings.testApp.title") }}</div>
      <div class="test-app__description">{{ t("settings.testApp.description") }}</div>
      <div class="test-app__facts">
        {{ facts }}
        <a v-if="release" :href="release.url">{{ t("settings.testApp.download") }}</a>
      </div>
      <v-progress-linear
        v-if="uploading"
        indeterminate
        color="primary"
        class="mt-3"
        :aria-label="t('settings.testApp.uploading')"
      />
      <div v-if="uploading" class="test-app__description mt-1" role="status">
        {{ t("settings.testApp.uploading") }}
      </div>
      <v-alert v-if="errorMessage" type="error" variant="tonal" class="mt-3">
        {{ errorMessage }}
      </v-alert>
    </div>

    <div v-if="canUpdate" class="test-app__actions">
      <input
        ref="picker"
        hidden
        type="file"
        accept=".apk,application/vnd.android.package-archive"
        @change="chosen"
      />
      <v-btn
        v-if="release"
        variant="text"
        :disabled="uploading"
        :loading="withdraw.isPending.value"
        @click="askWithdraw"
      >
        {{ t("settings.testApp.withdraw") }}
      </v-btn>
      <v-btn
        variant="outlined"
        prepend-icon="mdi-cloud-upload-outline"
        :disabled="withdraw.isPending.value"
        :loading="uploading"
        @click="picker?.click()"
      >
        {{ t("settings.testApp.upload") }}
      </v-btn>
    </div>
    <AdminConfirmAction :confirm="confirm" />
  </div>
</template>

<style scoped>
.test-app {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--mbc-space-md);
  padding: var(--mbc-space-md) var(--mbc-space-lg);
  border-top: 1px solid var(--mbc-line);
}

.test-app__main {
  min-width: min(100%, 280px);
  flex: 1;
}

.test-app__title,
.test-app__facts {
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
}

.test-app__title {
  font-weight: 500;
}

.test-app__facts {
  margin-top: var(--mbc-space-sm);
}

.test-app__facts a {
  color: var(--mbc-accent);
}

.test-app__description {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.test-app__actions {
  display: flex;
  gap: var(--mbc-space-sm);
}
</style>
