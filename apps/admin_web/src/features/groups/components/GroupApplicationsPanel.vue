<script setup lang="ts">
import {
  groupApplicationStatusSchema,
  type GroupApplication,
  type GroupApplicationStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import { groupLabel, groupLabelItems } from "../group_presenters";
import GroupPanelState from "./GroupPanelState.vue";

const status = defineModel<GroupApplicationStatus | "">("status", {
  required: true
});
const query = defineModel<string>("query", { required: true });

defineProps<{
  filterState: AdminFilterBarState;
  applications: GroupApplication[];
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
    <AdminFilterBar class="mb-3" :state="filterState">
      <template #search>
        <v-text-field
          v-model="query"
          :label="t('Search applications')"
          density="compact"
          variant="outlined"
          hide-details
          prepend-inner-icon="mdi-magnify"
        />
      </template>
      <v-select
        v-model="status"
        class="admin-filter-control"
        :label="t('Status')"
        :items="
          groupLabelItems(t, 'application', groupApplicationStatusSchema.options, t('common.all'))
        "
        density="compact"
        variant="outlined"
        hide-details
      />
    </AdminFilterBar>
    <v-list density="compact">
      <v-list-item v-if="!pending && applications.length === 0">
        <v-list-item-title class="text-medium-emphasis">
          {{ t("No applications match the current filters.") }}
        </v-list-item-title>
      </v-list-item>
      <v-list-item
        v-for="application in applications"
        :key="application.id"
        class="px-0"
      >
        <template #title>
          <div class="font-weight-medium">
            {{ application.memberDisplayName }}
          </div>
        </template>
        <template #subtitle>
          <div>{{ application.memberEmail }}</div>
          <div v-if="application.note">{{ application.note }}</div>
          <div>{{ groupLabel(t, 'application', application.status) }}</div>
        </template>
        <template #append>
          <div
            v-if="application.status === 'submitted' && canManage"
            class="d-flex ga-2"
          >
            <v-btn
              size="small"
              color="success"
              variant="tonal"
              :disabled="reviewPending"
              :loading="reviewPending"
              @click="emit('review', application.id, 'approved')"
            >
              {{ t("Approve") }}
            </v-btn>
            <v-btn
              size="small"
              color="error"
              variant="text"
              :disabled="reviewPending"
              @click="emit('review', application.id, 'declined')"
            >
              {{ t("Decline") }}
            </v-btn>
          </div>
        </template>
      </v-list-item>
    </v-list>
  </GroupPanelState>
</template>
