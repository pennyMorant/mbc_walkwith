<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";

/** The button under a list that has another page (`useAdminListPages`). */
defineProps<{ more: boolean; loading: boolean }>();
defineEmits<{ load: [] }>();

const { t } = useI18n();
</script>

<template>
  <div v-if="more">
    <v-divider />
    <div class="pa-4 text-center">
      <v-btn variant="outlined" :loading="loading" @click="$emit('load')">
        {{ t("Load more") }}
      </v-btn>
    </div>
  </div>
</template>
