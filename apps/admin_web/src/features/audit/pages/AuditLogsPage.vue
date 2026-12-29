<script setup lang="ts">
import type { AuditLog } from "@mbc/api-contracts";
import { useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import {
  useAdminAccountNameOptions,
  usePersonName
} from "@/core/query/use_admin_name_options";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";

import AuditLogDetailDrawer from "../components/AuditLogDetailDrawer.vue";
import AuditLogFiltersCard from "../components/AuditLogFiltersCard.vue";
import AuditLogResults from "../components/AuditLogResults.vue";
import { auditActorLabel } from "../audit_presenters";
import { useAuditLogQuery } from "../composables/use_audit_log_query";

const queryClient = useQueryClient();
const authStore = useAdminAuthStore();
const { t } = useI18n();
const selectedLog = ref<AuditLog | null>(null);
const drawer = ref(false);

const {
  filters,
  logsQuery,
  logs,
  filterState,
  refreshList,
  loadMore
} = useAuditLogQuery(queryClient);

const queryError = computed(() =>
  logsQuery.error.value
    ? formatApiErrorMessage(logsQuery.error.value, t)
    : ""
);
const initialQueryError = computed(() =>
  logs.value.length === 0 ? queryError.value : ""
);
const backgroundQueryError = computed(() =>
  logs.value.length > 0 ? queryError.value : ""
);

// Audit entries carry only the account id. Accounts that can read admin
// accounts and members see names: admin accounts from their list, and in
// the drawer a member actor by one lookup. Others see "Account 1516f3de".
const canReadPeople = computed(() => authStore.can("users:read"));
const { options: actorAccounts, query: accountsQuery } =
  useAdminAccountNameOptions(canReadPeople);
const actorNames = computed(
  () =>
    new Map(
      (accountsQuery.data.value ?? []).map((account) => [account.id, account.name])
    )
);
const selectedActorId = computed(() => selectedLog.value?.actorUserId ?? "");
const selectedMember = usePersonName(
  "members",
  () => canReadPeople.value && !actorNames.value.has(selectedActorId.value),
  selectedActorId
);
const selectedActorName = computed(() => {
  const log = selectedLog.value;
  if (!log) return "";
  return (
    selectedMember.option.value?.title ?? auditActorLabel(t, log, actorNames.value)
  );
});
const selectedActorNamed = computed(
  () =>
    !selectedActorId.value ||
    actorNames.value.has(selectedActorId.value) ||
    Boolean(selectedMember.option.value)
);

function openLog(log: AuditLog) {
  selectedLog.value = log;
  drawer.value = true;
}
</script>

<template>
  <div>
    <AdminPageHeader :title="t('nav.audit')" :subtitle="t('audit.subtitle')">
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="logsQuery.isFetching.value"
          @refresh="refreshList"
        />
      </template>
    </AdminPageHeader>

    <AdminRetryAlert
      :message="backgroundQueryError ? t('audit.refreshFailed') : ''"
      :retry-label="t('Retry')"
      type="warning"
      button-color="warning"
      class="mt-4"
      @retry="refreshList"
    />

    <v-card class="mt-6">
      <AuditLogFiltersCard
        :filters="filters"
        :shown-count="logs.length"
        :has-more="logsQuery.hasNextPage.value"
        :filter-state="filterState"
        :can-pick-actor="canReadPeople"
        :actor-accounts="actorAccounts"
      />
      <v-divider />
      <AuditLogResults
        :filter-state="filterState"
        :logs="logs"
        :pending="logsQuery.isPending.value"
        :error-message="initialQueryError"
        :actor-names="actorNames"
        @open="openLog"
        @retry="refreshList"
      />
      <v-divider v-if="logsQuery.hasNextPage.value" />
      <div v-if="logsQuery.hasNextPage.value" class="pa-4 text-center">
        <v-btn
          variant="outlined"
          :loading="logsQuery.isFetching.value"
          @click="loadMore"
        >
          {{ t("Load more") }}
        </v-btn>
      </div>
    </v-card>

    <AuditLogDetailDrawer
      v-model="drawer"
      :log="selectedLog"
      :actor-name="selectedActorName"
      :actor-named="selectedActorNamed"
    />
  </div>
</template>
