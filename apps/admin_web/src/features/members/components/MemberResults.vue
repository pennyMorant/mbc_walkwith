<script setup lang="ts">
import type { MemberListItem } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import { emptyListText } from "@/core/ui/empty_list_text";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import {
  memberGroupLabel,
  memberLanguageLabel,
  memberRolesLabel,
  memberStatusLabel,
  memberStatusTone
} from "../member_presenters";

defineProps<{
  filterState: AdminFilterBarState;
  members: MemberListItem[];
  pages: ListPages;
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  /** Group names by id; null while they load. The group column shows only
   * when the account can read groups. */
  groupNames: ReadonlyMap<string, string> | null;
  showGroup: boolean;
}>();
defineEmits<{ open: [member: MemberListItem]; retry: [] }>();

const { t } = useI18n();
</script>

<template>
  <AdminRefreshAlert
    class="ma-4 mb-0"
    :message="refreshErrorMessage"
    :retry-label="t('common.refresh')"
    @retry="$emit('retry')"
  />
  <AdminDataState
    :pending="pending"
    :error-message="errorMessage"
    :empty="members.length === 0"
    :empty-title="emptyListText(t, filterState, 'No members match the current filters.', 'empty.members')"
    empty-icon="mdi-account-off-outline"
    :retry-label="t('common.refresh')"
    @retry="$emit('retry')"
  >
    <AdminResponsiveTable>
      <template #desktop>
        <v-table density="comfortable" hover>
          <thead>
            <tr>
              <th>{{ t("members.column.member") }}</th>
              <th>{{ t("Status") }}</th>
              <th>{{ t("members.column.roles") }}</th>
              <th v-if="showGroup">{{ t("members.column.group") }}</th>
              <th>{{ t("members.column.language") }}</th>
            </tr>
          </thead>
          <tbody>
            <AdminTableActionRow
              v-for="member in members"
              :key="member.id"
              @activate="$emit('open', member)"
            >
              <td class="member-results__name">
                <div class="font-weight-medium">{{ member.displayName }}</div>
                <div class="text-caption text-medium-emphasis">{{ member.email }}</div>
              </td>
              <td>
                <AdminStatusBadge
                  :label="memberStatusLabel(t, member.status)"
                  :tone="memberStatusTone(member.status)"
                />
              </td>
              <td>{{ memberRolesLabel(t, member.roles) }}</td>
              <td v-if="showGroup">
                {{ memberGroupLabel(t, member.fellowshipGroupId, groupNames) }}
              </td>
              <td>{{ memberLanguageLabel(t, member.appLocale) }}</td>
            </AdminTableActionRow>
          </tbody>
        </v-table>
      </template>
      <template #mobile>
        <div>
          <AdminMobileRecord
            v-for="member in members"
            :key="member.id"
            @activate="$emit('open', member)"
          >
            <strong class="font-weight-medium">{{ member.displayName }}</strong>
            <span>{{ member.email }}</span>
            <span>
              {{ memberRolesLabel(t, member.roles) }}
              <template v-if="showGroup && member.fellowshipGroupId">
                · {{ memberGroupLabel(t, member.fellowshipGroupId, groupNames) }}
              </template>
            </span>
            <template #trailing>
              <AdminStatusBadge
                :label="memberStatusLabel(t, member.status)"
                :tone="memberStatusTone(member.status)"
              />
            </template>
          </AdminMobileRecord>
        </div>
      </template>
    </AdminResponsiveTable>
    <AdminLoadMore :pages="pages" />
  </AdminDataState>
</template>

<style scoped>
.member-results__name {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
