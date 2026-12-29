<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "./use_admin_toast";

const props = withDefaults(
  defineProps<{
    value: string | null | undefined;
    label?: string;
    size?: "x-small" | "small" | "default";
    showText?: boolean;
  }>(),
  {
    label: "",
    size: "x-small",
    showText: false
  }
);

const { t } = useI18n();
const toast = useAdminToast();
const copied = ref(false);
const resolvedSize = computed<"x-small" | "small" | "default">(() => props.size ?? "x-small");
let resetTimer: number | undefined;

async function copyValue() {
  const text = (props.value ?? "").trim();
  if (!text) return;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
    }
    copied.value = true;
    toast.success(t("action.copied"), 1800);
    if (resetTimer) window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => {
      copied.value = false;
    }, 1600);
  } catch {
    toast.error(t("common.error"));
  }
}

onBeforeUnmount(() => {
  if (resetTimer) window.clearTimeout(resetTimer);
});
</script>

<template>
  <template v-if="value && value.trim().length > 0">
    <v-btn
      v-if="showText"
      :prepend-icon="copied ? 'mdi-check' : 'mdi-content-copy'"
      :color="copied ? 'success' : 'primary'"
      :size="resolvedSize"
      variant="text"
      :aria-label="label || t('action.copy')"
      :title="label || t('action.copy')"
      @click.stop="copyValue"
    >
      {{ copied ? t("action.copied") : (label || t("action.copy")) }}
    </v-btn>
    <v-btn
      v-else
      :icon="copied ? 'mdi-check' : 'mdi-content-copy'"
      :color="copied ? 'success' : 'default'"
      :size="resolvedSize"
      variant="text"
      :aria-label="label || t('action.copy')"
      :title="label || t('action.copy')"
      @click.stop="copyValue"
    />
  </template>
</template>
