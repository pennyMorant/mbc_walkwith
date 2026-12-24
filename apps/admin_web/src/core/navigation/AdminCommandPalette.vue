<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";

import { useI18n } from "@/core/i18n/i18n";

import AdminCommandSearch from "./AdminCommandSearch.vue";
import type { AdminNavigationItem } from "./admin_navigation";

defineProps<{ items: AdminNavigationItem[] }>();
const emit = defineEmits<{ navigate: [path: string] }>();
const { t } = useI18n();
const open = ref(false);
const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K";

function navigate(path: string) {
  open.value = false;
  emit("navigate", path);
}

// ⌘K or Ctrl K opens the search from anywhere in the console.
function handleGlobalKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    open.value = true;
  }
}

onMounted(() => window.addEventListener("keydown", handleGlobalKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", handleGlobalKeydown));
</script>

<template>
  <button
    type="button"
    class="admin-command-palette__button"
    aria-haspopup="dialog"
    @click="open = true"
  >
    <v-icon icon="mdi-magnify" size="18" />
    <span class="admin-command-palette__label">{{ t("shell.search") }}</span>
    <kbd class="admin-command-palette__kbd">{{ shortcut }}</kbd>
  </button>

  <v-dialog
    v-model="open"
    :aria-label="t('shell.search')"
    max-width="560"
    class="admin-command-palette"
  >
    <v-card class="pa-3">
      <AdminCommandSearch v-if="open" autofocus :items="items" @navigate="navigate" />
    </v-card>
  </v-dialog>
</template>

<style scoped>
.admin-command-palette__button {
  display: inline-flex;
  width: 240px;
  height: 34px;
  align-items: center;
  gap: var(--mbc-space-sm);
  padding: 0 6px 0 10px;
  border: 1px solid var(--mbc-line);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface);
  color: var(--mbc-text-2);
  font: inherit;
  font-size: var(--mbc-size-table);
  cursor: pointer;
  transition: border-color var(--mbc-duration-fast) var(--mbc-ease-standard);
}

.admin-command-palette__label {
  flex: 1 1 auto;
  text-align: start;
}

.admin-command-palette__kbd {
  padding: 1px 6px;
  border: 1px solid var(--mbc-line);
  border-radius: var(--mbc-radius-sm);
  background: var(--mbc-surface-subtle);
  font-family: inherit;
  font-size: var(--mbc-size-caption);
  line-height: 18px;
}

@media (hover: hover) {
  .admin-command-palette__button:hover {
    border-color: var(--mbc-line-strong);
  }
}
</style>

<style>
/* The search opens near the top, where the results have room to list. */
.v-dialog.admin-command-palette {
  align-items: flex-start;
}

.v-dialog.admin-command-palette > .v-overlay__content {
  margin-top: 12vh;
}
</style>
