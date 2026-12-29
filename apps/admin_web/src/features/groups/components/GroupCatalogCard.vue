<script setup lang="ts">
import type { MinistryGroup } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import { emptyListText } from "@/core/ui/empty_list_text";

import { groupLabel, groupStatusTone } from "../group_presenters";

const query = defineModel<string>("query", { required: true });
const status = defineModel<string>("status", { required: true });
const visibility = defineModel<string>("visibility", { required: true });

defineProps<{
  canManage: boolean;
  errorMessage: string;
  filterState: AdminFilterBarState;
  refreshErrorMessage: string;
  groups: MinistryGroup[];
  pages: ListPages;
  pending: boolean;
  selectedGroupId: string | null;
  statusItems: Array<{ title: string; value: string }>;
  visibilityItems: Array<{ title: string; value: string }>;
}>();

defineEmits<{
  edit: [group: MinistryGroup];
  retry: [];
  select: [group: MinistryGroup];
}>();

const { t } = useI18n();
</script>

<template>
  <v-card>
    <AdminFilterBar class="pa-4" :state="filterState">
      <template #search>
        <v-text-field
          v-model="query"
          :placeholder="t('Search')"
          :aria-label="t('Search')"
          prepend-inner-icon="mdi-magnify"
          density="compact"
          variant="outlined"
          hide-details
        />
      </template>
      <AdminFilterSelect v-model="status" :label="t('Status')" :items="statusItems" />
      <AdminFilterSelect
        v-model="visibility"
        :label="t('Visibility')"
        :items="visibilityItems"
      />
    </AdminFilterBar>
    <v-divider />
    <AdminRetryAlert
      :message="refreshErrorMessage ? `${t('groups.refreshFailed')} ${refreshErrorMessage}` : ''"
      :retry-label="t('Retry')"
      type="warning"
      button-color="warning"
      class="ma-4"
      @retry="$emit('retry')"
    />
    <AdminDataState
      :pending="pending"
      :error-message="errorMessage"
      :empty="groups.length === 0"
      :empty-title="emptyListText(t, filterState, 'No groups match the current filters.', 'empty.groups')"
      empty-icon="mdi-account-group-outline"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <v-list class="group-catalog py-0" lines="two">
        <v-list-item
          v-for="group in groups"
          :key="group.id"
          class="group-catalog__item"
          rounded="0"
          :active="selectedGroupId === group.id"
          @click="$emit('select', group)"
        >
          <v-list-item-title class="font-weight-medium">{{ group.name }}</v-list-item-title>
          <v-list-item-subtitle>
            {{ group.leaderName || t("common.notSet") }} ·
            <span class="admin-tabular">{{ group.memberCount }}/{{ group.capacity ?? "∞" }}</span>
          </v-list-item-subtitle>
          <template #append>
            <div class="d-flex align-center ga-1">
              <AdminStatusBadge
                :label="groupLabel(t, 'status', group.status)"
                :tone="groupStatusTone(group.status)"
              />
              <v-btn
                v-if="canManage"
                icon
                size="small"
                density="comfortable"
                variant="text"
                class="text-medium-emphasis"
                :aria-label="t('Edit group')"
                :title="t('Edit group')"
                @click.stop="$emit('edit', group)"
              >
                <v-icon icon="mdi-pencil-outline" size="18" />
              </v-btn>
            </div>
          </template>
        </v-list-item>
      </v-list>
      <AdminLoadMore :pages="pages" />
    </AdminDataState>
  </v-card>
</template>

<style scoped>
/* Rows sit edge to edge with a hairline between them, text on the filter bar's edge. */
.group-catalog__item + .group-catalog__item {
  border-top: 1px solid var(--mbc-line);
}
</style>
