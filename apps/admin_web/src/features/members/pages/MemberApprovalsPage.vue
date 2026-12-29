<script setup lang="ts">
import { formatAdminDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmAction from "@/core/ui/AdminConfirmAction.vue";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import { withNames } from "@/core/ui/use_confirm_action";

import { useMemberApprovals } from "../composables/use_member_approvals";

const { t, locale } = useI18n();
const {
  approve,
  busy,
  confirm,
  decline,
  listError,
  members,
  query,
  refresh,
  refreshError
} = useMemberApprovals();
</script>

<template>
  <div>
    <AdminPageHeader
      :title="t('nav.memberApprovals')"
      :subtitle="t('memberApprovals.subtitle')"
    >
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="query.isFetching.value"
          @refresh="refresh"
        />
      </template>
    </AdminPageHeader>
    <v-card class="mt-4">
      <AdminRefreshAlert
        class="ma-4 mb-0"
        :message="refreshError"
        :retry-label="t('common.refresh')"
        @retry="refresh"
      />
      <AdminDataState
        :pending="query.isPending.value"
        :error-message="listError"
        :empty="members.length === 0"
        :empty-title="t('memberApprovals.empty')"
        empty-icon="mdi-account-check"
        :retry-label="t('common.refresh')"
        @retry="refresh"
      >
        <ul class="member-approvals">
          <li v-for="member in members" :key="member.id">
            <div class="member-approvals__who">
              <strong class="font-weight-medium">{{ member.displayName }}</strong>
              <span>{{ member.email }}</span>
              <span class="text-medium-emphasis">
                {{
                  withNames(t("memberApprovals.signedUp"), {
                    time: formatAdminDateTime(member.createdAt, locale)
                  })
                }}
              </span>
            </div>
            <div class="member-approvals__actions">
              <v-btn
                variant="text"
                color="error"
                :disabled="busy"
                :aria-label="`${t('memberApprovals.decline')} · ${member.displayName}`"
                @click="decline(member)"
              >
                {{ t("memberApprovals.decline") }}
              </v-btn>
              <v-btn
                color="primary"
                :disabled="busy"
                :aria-label="`${t('memberApprovals.approve')} · ${member.displayName}`"
                @click="approve(member)"
              >
                {{ t("memberApprovals.approve") }}
              </v-btn>
            </div>
          </li>
        </ul>
      </AdminDataState>
    </v-card>
    <AdminConfirmAction :confirm="confirm" />
  </div>
</template>

<style scoped>
.member-approvals {
  margin: 0;
  padding: 0;
  list-style: none;
}

.member-approvals li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-md);
  padding: var(--mbc-space-lg);
}

.member-approvals li + li {
  border-top: 1px solid var(--mbc-line);
}

.member-approvals__who {
  display: grid;
  min-width: 0;
  flex: 1 1 220px;
  gap: 2px;
  overflow-wrap: anywhere;
}

.member-approvals__actions {
  display: flex;
  gap: var(--mbc-space-sm);
}
</style>
