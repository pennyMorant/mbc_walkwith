<script setup lang="ts">
import {
  groupApplicationStatusSchema,
  type GroupApplication,
  type GroupApplicationStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import {
  groupApplicationStatusTone,
  groupLabel,
  groupLabelItems
} from "../group_presenters";
import GroupPanelState from "./GroupPanelState.vue";

const status = defineModel<GroupApplicationStatus | "">("status", {
  required: true
});
const query = defineModel<string>("query", { required: true });

defineProps<{
  filterState: AdminFilterBarState;
  applications: GroupApplication[];
  pages: ListPages;
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
  reviewPending: boolean;
  canManage: boolean;
}>();

const emit = defineEmits<{
  retry: [];
  review: [
    applicationId: string,
    status: Extract<GroupApplicationStatus, "approved" | "declined">
  ];
}>();

const { t } = useI18n();
</script>

<template>
  <GroupPanelState
    :pending="pending"
    :error-message="errorMessage"
    :refresh-error-message="refreshErrorMessage"
    :command-error-message="commandErrorMessage"
    @retry="emit('retry')"
  >
    <AdminFilterBar class="pa-4" :state="filterState">
      <template #search>
        <v-text-field
          v-model="query"
          :placeholder="t('Search applications')"
          :aria-label="t('Search applications')"
          density="compact"
          variant="outlined"
          hide-details
          prepend-inner-icon="mdi-magnify"
        />
      </template>
      <AdminFilterSelect
        v-model="status"
        :label="t('Status')"
        :items="
          groupLabelItems(t, 'application', groupApplicationStatusSchema.options, t('common.all'))
        "
      />
    </AdminFilterBar>
    <v-divider />
    <p v-if="!pending && applications.length === 0" class="group-applications__empty">
      {{ t("No applications match the current filters.") }}
    </p>
    <ul v-else class="group-applications">
      <li
        v-for="application in applications"
        :key="application.id"
        class="group-applications__row"
      >
        <div class="group-applications__copy">
          <div class="font-weight-medium">{{ application.memberDisplayName }}</div>
          <div class="group-applications__meta">{{ application.memberEmail }}</div>
          <div v-if="application.note" class="group-applications__note">
            {{ application.note }}
          </div>
        </div>
        <div class="group-applications__end">
          <AdminStatusBadge
            :label="groupLabel(t, 'application', application.status)"
            :tone="groupApplicationStatusTone(application.status)"
          />
          <template v-if="application.status === 'submitted' && canManage">
            <v-btn
              size="small"
              variant="outlined"
              :disabled="reviewPending"
              :loading="reviewPending"
              @click="emit('review', application.id, 'approved')"
            >
              {{ t("Approve") }}
            </v-btn>
            <v-btn
              size="small"
              variant="text"
              :disabled="reviewPending"
              @click="emit('review', application.id, 'declined')"
            >
              {{ t("Decline") }}
            </v-btn>
          </template>
        </div>
      </li>
    </ul>
    <AdminLoadMore :pages="pages" />
  </GroupPanelState>
</template>

<style scoped>
.group-applications {
  margin: 0;
  padding: 0;
  list-style: none;
}

.group-applications__row {
  display: flex;
  min-width: 0;
  min-height: 48px;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-lg);
  padding: var(--mbc-space-md) var(--mbc-space-lg);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
}

.group-applications__row + .group-applications__row {
  border-top: 1px solid var(--mbc-line);
}

.group-applications__copy {
  min-width: 0;
}

.group-applications__meta,
.group-applications__note {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  overflow-wrap: anywhere;
}

.group-applications__end {
  display: flex;
  flex: 0 0 auto;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--mbc-space-sm);
}

.group-applications__empty {
  margin: 0;
  padding: var(--mbc-space-lg);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}

/* Phones: the status and actions move under the text. */
@media (max-width: 600px) {
  .group-applications__row {
    align-items: stretch;
    flex-direction: column;
    gap: var(--mbc-space-sm);
  }

  .group-applications__end {
    justify-content: flex-start;
  }
}
</style>
