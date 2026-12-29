<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";

import AdminConfirmDialog from "./AdminConfirmDialog.vue";
import type { ConfirmAction } from "./use_confirm_action";

const props = defineProps<{ confirm: ConfirmAction }>();
const { t } = useI18n();

const request = computed(() => props.confirm.request.value);
const open = computed({
  get: () => props.confirm.open.value,
  set: (value: boolean) => {
    // Opened only by `ask`, with its words.
    if (!value) props.confirm.open.value = false;
  }
});
</script>

<template>
  <AdminConfirmDialog
    v-if="request"
    v-model="open"
    :title="request.title"
    :message="request.message"
    :color="request.color ?? 'error'"
    :icon="request.icon ?? 'mdi-delete-outline'"
    :confirm-label="request.confirmLabel"
    :cancel-label="request.cancelLabel ?? t('common.cancel')"
    @confirm="confirm.confirm()"
  />
</template>
