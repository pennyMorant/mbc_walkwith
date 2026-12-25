<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";

import AdminConfirmDialog from "./AdminConfirmDialog.vue";
import type { DrawerDirtyGuard } from "./use_drawer_dirty_guard";

// The question `useDrawerDirtyGuard` asks before unsaved edits are lost.
const props = defineProps<{
  guard: Pick<DrawerDirtyGuard, "confirmDiscard" | "confirmOpen">;
}>();
const { t } = useI18n();
const open = computed({
  get: () => props.guard.confirmOpen.value,
  set: (value: boolean) => {
    props.guard.confirmOpen.value = value;
  }
});
</script>

<template>
  <AdminConfirmDialog
    v-model="open"
    :title="t('action.unsavedTitle')"
    :message="t('action.unsavedMessage')"
    :confirm-label="t('action.discard')"
    :cancel-label="t('action.keepEditing')"
    color="warning"
    @confirm="guard.confirmDiscard()"
  />
</template>
