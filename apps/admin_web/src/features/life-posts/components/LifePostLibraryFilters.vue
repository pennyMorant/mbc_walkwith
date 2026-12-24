<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import type { LifePostLibraryFilterForm } from "../life_post_library_models";
import { lifeLabelItems } from "../life_post_presenters";

defineProps<{
  filters: LifePostLibraryFilterForm;
  filterState: AdminFilterBarState;
}>();

const { t } = useI18n();
</script>

<template>
  <AdminFilterBar :state="filterState">
    <template v-if="$slots.meta" #meta>
      <slot name="meta" />
    </template>
    <template #search>
      <v-text-field
        v-model="filters.query"
        :placeholder="t('Search')"
        :aria-label="t('Search')"
        prepend-inner-icon="mdi-magnify"
        density="compact"
        variant="outlined"
        hide-details
      />
    </template>
    <AdminFilterSelect
      v-model="filters.visibility"
      :label="t('lifeField.visibility')"
      :items="lifeLabelItems(t, 'visibility', ['', 'public', 'members', 'group', 'private'])"
    />
    <AdminFilterSelect
      v-model="filters.status"
      :label="t('lifeField.status')"
      :items="
        lifeLabelItems(t, 'status', ['', 'draft', 'needs_review', 'published', 'archived'])
      "
    />
  </AdminFilterBar>
</template>
