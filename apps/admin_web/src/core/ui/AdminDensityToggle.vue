<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import { useAdminTableDensity } from "./use_admin_table_density";

const { t } = useI18n();
const { isCompact, toggleDensity } = useAdminTableDensity();
</script>

<template>
  <v-btn
    :icon="isCompact ? 'mdi-table-row-height' : 'mdi-format-line-spacing'"
    variant="tonal"
    :color="isCompact ? 'primary' : undefined"
    size="small"
    :aria-label="isCompact ? t('table.densityCompact') : t('table.densityComfortable')"
    :title="isCompact ? t('table.densityCompact') : t('table.densityComfortable')"
    @click="toggleDensity"
  />
</template>
