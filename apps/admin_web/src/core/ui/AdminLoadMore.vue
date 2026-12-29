<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";

/** The end of a list that has another page: a button that loads it. */
defineProps<{ pages: ListPages }>();

const { t } = useI18n();
</script>

<template>
  <template v-if="pages.more">
    <v-divider />
    <div class="pa-4 text-center">
      <v-btn variant="outlined" :loading="pages.loading" @click="pages.load()">
        {{ t("Load more") }}
      </v-btn>
    </div>
  </template>
</template>
