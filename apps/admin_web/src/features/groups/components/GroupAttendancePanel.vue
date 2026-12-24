<script setup lang="ts">
import type {
  GroupAttendanceRecord,
  GroupAttendanceStatus,
  GroupMembership
} from "@mbc/api-contracts";
import { computed } from "vue";

import { groupAttendanceStatusOptions } from "@/core/api/group_activity";
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import { formatGroupDate, groupLabel, groupLabelItems } from "../group_presenters";
import type { GroupAttendanceForm } from "../group_workspace_models";
import GroupPanelState from "./GroupPanelState.vue";

const form = defineModel<GroupAttendanceForm>("form", { required: true });
const status = defineModel<GroupAttendanceStatus | "">("status", {
  required: true
});

const props = defineProps<{
  filterState: AdminFilterBarState;
  attendance: GroupAttendanceRecord[];
  memberships: GroupMembership[];
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
  mutationPending: boolean;
  canManage: boolean;
  canRecord: boolean;
}>();

const emit = defineEmits<{
  retry: [];
  record: [];
}>();

const { locale, t } = useI18n();
const memberItems = computed(() =>
  props.memberships
    .filter((membership) => membership.status !== "inactive")
    .map((membership) => ({
      title: membership.memberDisplayName,
      value: membership.userId
    }))
);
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
      <v-select
        v-model="status"
        class="admin-filter-control"
        :label="t('Status')"
        :items="groupLabelItems(t, 'attendance', groupAttendanceStatusOptions, t('common.all'))"
        density="compact"
        variant="outlined"
        hide-details
      />
    </AdminFilterBar>
    <AdminResponsiveTable>
      <template #desktop>
        <v-table density="compact" hover>
          <thead>
            <tr>
              <th>{{ t("Date") }}</th>
              <th>{{ t("Member") }}</th>
              <th>{{ t("Status") }}</th>
              <th>{{ t("Note") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!pending && attendance.length === 0">
              <td colspan="4" class="text-medium-emphasis py-4">
                {{ t("No attendance records match the current filters.") }}
              </td>
            </tr>
            <tr v-for="record in attendance" :key="record.id">
              <td class="text-no-wrap">
                {{ formatGroupDate(record.meetingDate, locale) }}
              </td>
              <td>{{ record.memberDisplayName }}</td>
              <td>{{ groupLabel(t, 'attendance', record.status) }}</td>
              <td>{{ record.note || t("common.notSet") }}</td>
            </tr>
          </tbody>
        </v-table>
      </template>
      <template #mobile>
        <div>
          <p
            v-if="!pending && attendance.length === 0"
            class="text-body-2 text-medium-emphasis py-3 mb-0"
          >
            {{ t("No attendance records match the current filters.") }}
          </p>
          <AdminMobileDataRow v-for="record in attendance" :key="record.id">
            <strong>{{ record.memberDisplayName }}</strong>
            <span class="text-caption text-medium-emphasis">
              {{ formatGroupDate(record.meetingDate, locale) }}
            </span>
            <template #trailing>
              <v-chip size="small" variant="tonal">
                {{ groupLabel(t, 'attendance', record.status) }}
              </v-chip>
            </template>
            <template #meta>
              <span>{{ record.note || t("common.notSet") }}</span>
            </template>
          </AdminMobileDataRow>
        </div>
      </template>
    </AdminResponsiveTable>

    <v-divider class="my-4" />
    <div v-if="canManage" class="text-subtitle-2 mb-3">
      {{ t("Record attendance") }}
    </div>
    <v-row v-if="canManage" dense>
      <v-col cols="12" md="4">
        <v-text-field
          v-model="form.meetingDate"
          :label="t('Meeting date')"
          :disabled="mutationPending"
          type="datetime-local"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="4">
        <v-select
          v-model="form.memberUserId"
          :label="t('Member')"
          :disabled="mutationPending"
          :items="memberItems"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="4">
        <v-select
          v-model="form.status"
          :label="t('Status')"
          :disabled="mutationPending"
          :items="groupLabelItems(t, 'attendance', groupAttendanceStatusOptions)"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="9">
        <v-text-field
          v-model="form.note"
          :label="t('Note')"
          :disabled="mutationPending"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="3">
        <v-btn
          block
          color="primary"
          :disabled="!canRecord || mutationPending"
          :loading="mutationPending"
          @click="emit('record')"
        >
          {{ t("Save") }}
        </v-btn>
      </v-col>
    </v-row>
  </GroupPanelState>
</template>
