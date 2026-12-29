<script setup lang="ts">
import { computed } from "vue";

import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import {
  personNameOrShort,
  usePersonNames
} from "@/core/query/use_admin_name_options";

/** A member, or an App installation, that a record holds only by id. */
const props = defineProps<{ id: string; kind?: "member" | "installation" }>();

const authStore = useAdminAuthStore();
const { t } = useI18n();
const kind = computed(() => props.kind ?? "member");
const names = usePersonNames(
  "members",
  () => kind.value === "member" && authStore.can("users:read"),
  () => [props.id]
);
</script>

<template>
  <span>{{ personNameOrShort(t, names, id, kind) }}</span>
</template>
