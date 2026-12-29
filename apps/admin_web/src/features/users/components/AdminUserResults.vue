<script setup lang="ts">
import type { AdminUser } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";

import {
  adminRoleLabel,
  adminUserStatusLabel,
  adminUserStatusTone
} from "../admin_user_presenters";

defineProps<{
  users: AdminUser[];
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
}>();
defineEmits<{ open: [user: AdminUser]; retry: [] }>();

const { t } = useI18n();
</script>

<template>
  <AdminRefreshAlert
    class="ma-4 mb-0"
    :message="refreshErrorMessage"
    :retry-label="t('Retry')"
    @retry="$emit('retry')"
  />
  <AdminDataState
    :pending="pending"
    :error-message="errorMessage"
    :empty="users.length === 0"
    :empty-title="t('users.empty')"
    empty-icon="mdi-account-off-outline"
    :retry-label="t('Retry')"
    @retry="$emit('retry')"
  >
    <AdminResponsiveTable>
      <template #desktop>
    <v-table density="comfortable" hover>
      <thead>
        <tr>
          <th>{{ t("Name") }}</th>
          <th>{{ t("users.role") }}</th>
          <th>{{ t("Status") }}</th>
        </tr>
      </thead>
      <tbody>
        <AdminTableActionRow
          v-for="user in users"
          :key="user.id"
          @activate="$emit('open', user)"
        >
          <td>
            <div class="font-weight-medium">{{ user.name }}</div>
            <div class="text-caption text-medium-emphasis">{{ user.email }}</div>
          </td>
          <td>{{ adminRoleLabel(t, user.role) }}</td>
          <td>
            <AdminStatusBadge
              :label="adminUserStatusLabel(t, user.status)"
              :tone="adminUserStatusTone(user.status)"
            />
          </td>
        </AdminTableActionRow>
      </tbody>
    </v-table>

      </template>
      <template #mobile>
    <div>
      <AdminMobileRecord
        v-for="user in users"
        :key="user.id"
        @activate="$emit('open', user)"
      >
        <strong class="font-weight-medium">{{ user.name }}</strong>
        <span>{{ user.email }}</span>
        <span>{{ adminRoleLabel(t, user.role) }}</span>
        <template #trailing>
          <AdminStatusBadge
            :label="adminUserStatusLabel(t, user.status)"
            :tone="adminUserStatusTone(user.status)"
          />
        </template>
      </AdminMobileRecord>
    </div>
      </template>
    </AdminResponsiveTable>
  </AdminDataState>
</template>
