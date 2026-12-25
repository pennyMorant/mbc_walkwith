<script setup lang="ts">
import type {
  GroupAttendanceRecord,
  GroupAttendanceStatus,
  GroupMembership
} from "@mbc/api-contracts";
import { computed } from "vue";

import { groupAttendanceStatusOptions } from "@/core/api/group_activity";
import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { FormErrors } from "@/core/ui/use_form_check";
import {
  formatGroupDate,
  groupAttendanceStatusTone,
  groupLabel,
  groupLabelItems
} from "../group_presenters";
import type { GroupAttendanceForm } from "../group_workspace_models";
import GroupPanelState from "./GroupPanelState.vue";

const form = defineModel<GroupAttendanceForm>("form", { required: true });
const status = defineModel<GroupAttendanceStatus | "">("status", {
  required: true
});

const props = defineProps<{
  filterState: AdminFilterBarState;
  attendance: GroupAttendanceRecord[];
  pages: ListPages;
  memberships: GroupMembership[];
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
  mutationPending: boolean;
  canManage: boolean;
  errors: FormErrors<"meetingDate" | "memberUserId">;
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
    <AdminFilterBar class="pa-4" :state="filterState">
      <AdminFilterSelect
        v-model="status"
        :label="t('Status')"
        :items="groupLabelItems(t, 'attendance', groupAttendanceStatusOptions, t('common.all'))"
      />
    </AdminFilterBar>
    <v-divider />
    <AdminResponsiveTable>
      <template #desktop>
        <v-table density="comfortable">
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
              <td class="font-weight-medium">{{ record.memberDisplayName }}</td>
              <td>
                <AdminStatusBadge
                  :label="groupLabel(t, 'attendance', record.status)"
                  :tone="groupAttendanceStatusTone(record.status)"
                />
              </td>
              <td>
                <template v-if="record.note">{{ record.note }}</template>
                <span v-else class="text-disabled" :title="t('common.notSet')">—</span>
              </td>
            </tr>
          </tbody>
        </v-table>
      </template>
      <template #mobile>
        <div class="px-4">
          <p
            v-if="!pending && attendance.length === 0"
            class="text-body-2 text-medium-emphasis py-3 mb-0"
          >
            {{ t("No attendance records match the current filters.") }}
          </p>
          <AdminMobileDataRow v-for="record in attendance" :key="record.id">
            <span class="font-weight-medium">{{ record.memberDisplayName }}</span>
            <span class="text-caption text-medium-emphasis">
              {{ formatGroupDate(record.meetingDate, locale) }}
            </span>
            <template #trailing>
              <AdminStatusBadge
                :label="groupLabel(t, 'attendance', record.status)"
                :tone="groupAttendanceStatusTone(record.status)"
              />
            </template>
            <template v-if="record.note" #meta>
              <span>{{ record.note }}</span>
            </template>
          </AdminMobileDataRow>
        </div>
      </template>
    </AdminResponsiveTable>
    <AdminLoadMore :pages="pages" />

    <div v-if="canManage" class="group-inline-form ma-4">
      <AdminSection :title="t('Record attendance')" :level="3">
        <v-row dense>
        <v-col cols="12" md="4">
          <v-text-field
            v-model="form.meetingDate"
            :label="t('Meeting date')"
            :error-messages="errors.meetingDate"
            :disabled="mutationPending"
            type="datetime-local"
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
        <v-col cols="12" md="4">
          <v-select
            v-model="form.memberUserId"
            :label="t('Member')"
            :error-messages="errors.memberUserId"
            :disabled="mutationPending"
            :items="memberItems"
            density="compact"
            variant="outlined"
            hide-details="auto"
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
            hide-details="auto"
          />
        </v-col>
        <v-col cols="12" md="9">
          <v-text-field
            v-model="form.note"
            :label="t('Note')"
            :disabled="mutationPending"
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
        <v-col cols="12" md="3">
          <v-btn
            block
            color="primary"
            :disabled="mutationPending"
            :loading="mutationPending"
            @click="emit('record')"
          >
            {{ t("Save") }}
          </v-btn>
        </v-col>
        </v-row>
      </AdminSection>
    </div>
  </GroupPanelState>
</template>

<style scoped>
/* The inline create form is an inset group inside the workspace card. */
.group-inline-form {
  padding: var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}
</style>
