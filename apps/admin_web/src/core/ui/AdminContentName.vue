<script setup lang="ts">
import { computed } from "vue";

import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { usePersonName } from "@/core/query/use_admin_name_options";
import {
  useContentNameOptions,
  type ContentKind
} from "@/core/query/use_content_name_options";

/** The name of content a list holds only by id, never the id itself. */
const props = defineProps<{ kind: ContentKind | "sermon"; id: string }>();

const authStore = useAdminAuthStore();
const { t } = useI18n();
const isSermon = () => props.kind === "sermon";
const content = useContentNameOptions(
  () => (props.kind === "sermon" ? null : props.kind),
  authStore.can
);
const sermon = usePersonName(
  "sermons",
  () => isSermon() && authStore.can("sermons:read"),
  () => props.id
);
const name = computed(() => {
  if (isSermon()) return sermon.option.value?.title;
  return content.options.value.find(({ value }) => value === props.id)?.title;
});
const loading = computed(() =>
  isSermon() ? sermon.query.isFetching.value : content.loading.value
);
</script>

<template>
  <span>{{ name ?? (loading ? "…" : t("filters.contentUnknown")) }}</span>
</template>
