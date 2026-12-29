<script setup lang="ts">
import type {
  GroupMembership,
  GroupMembershipStatus
} from "@mbc/api-contracts";

import { groupMembershipStatusOptions } from "@/core/api/groups";
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import { emptyListText } from "@/core/ui/empty_list_text";
import { formatGroupDateTime, groupLabelItems } from "../group_presenters";
import GroupPanelState from "./GroupPanelState.vue";

const status = defineModel<GroupMembershipStatus | "">("status", {
  required: true
});
const query = defineModel<string>("query", { required: true });

defineProps<{
  filterState: AdminFilterBarState;
  memberships: GroupMembership[];
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
  updatePending: boolean;
  canManage: boolean;
}>();

const emit = defineEmits<{
  retry: [];
  updateStatus: [membership: GroupMembership, status: GroupMembershipStatus];
}>();

const { locale, t } = useI18n();

function updateStatus(
  membership: GroupMembership,
  nextStatus: GroupMembershipStatus | null
) {
  if (nextStatus && nextStatus !== membership.status) {
    emit("updateStatus", membership, nextStatus);
  }
}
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
          :placeholder="t('Search members')"
          :aria-label="t('Search members')"
          density="compact"
          variant="outlined"
          hide-details
          prepend-inner-icon="mdi-magnify"
        />
      </template>
      <AdminFilterSelect
        v-model="status"
        :label="t('Status')"
        :items="groupLabelItems(t, 'membership', groupMembershipStatusOptions, t('common.all'))"
      />
    </AdminFilterBar>
    <v-divider />
    <AdminResponsiveTable>
      <template #desktop>
        <v-table density="comfortable">
          <thead>
            <tr>
              <th>{{ t("Member") }}</th>
              <th>{{ t("Status") }}</th>
              <th>{{ t("Updated") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!pending && memberships.length === 0">
              <td colspan="3" class="text-medium-emphasis py-4">
                {{ emptyListText(t, filterState, "No members match the current filters.", "empty.groupMembers") }}
              </td>
            </tr>
            <tr v-for="membership in memberships" :key="membership.userId">
              <td>
                <div class="font-weight-medium">
                  {{ membership.memberDisplayName }}
                </div>
                <div class="text-caption text-medium-emphasis">
                  {{ membership.memberEmail }}
                </div>
              </td>
              <td style="min-width: 170px">
                <v-select
                :aria-label="t('Status')"
                  :model-value="membership.status"
                  :items="groupLabelItems(t, 'membership', groupMembershipStatusOptions)"
                  :disabled="!canManage || updatePending"
                  density="compact"
                  variant="outlined"
                  hide-details
                  @update:model-value="updateStatus(membership, $event)"
                />
              </td>
              <td class="text-no-wrap">
                {{ formatGroupDateTime(membership.updatedAt, locale) }}
              </td>
            </tr>
          </tbody>
        </v-table>
      </template>
      <template #mobile>
        <div class="px-4">
          <p
            v-if="!pending && memberships.length === 0"
            class="text-body-2 text-medium-emphasis py-3 mb-0"
          >
            {{ emptyListText(t, filterState, "No members match the current filters.", "empty.groupMembers") }}
          </p>
          <AdminMobileDataRow
            v-for="membership in memberships"
            :key="membership.userId"
          >
            <span class="font-weight-medium">{{ membership.memberDisplayName }}</span>
            <span class="text-caption text-medium-emphasis">
              {{ membership.memberEmail }}
            </span>
            <template #meta>
              <span>{{
                formatGroupDateTime(membership.updatedAt, locale)
              }}</span>
            </template>
            <template #actions>
              <v-select
                :aria-label="t('Status')"
                :model-value="membership.status"
                :items="groupLabelItems(t, 'membership', groupMembershipStatusOptions)"
                :disabled="!canManage || updatePending"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="updateStatus(membership, $event)"
              />
            </template>
          </AdminMobileDataRow>
        </div>
      </template>
    </AdminResponsiveTable>
  </GroupPanelState>
</template>
