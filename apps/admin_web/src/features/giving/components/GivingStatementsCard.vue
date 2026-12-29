<script setup lang="ts">
import type { GivingStatementView } from "@mbc/api-contracts";
import { computed } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminPersonName from "@/core/ui/AdminPersonName.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import { emptyListText } from "@/core/ui/empty_list_text";

import type { GivingStatementFilterForm } from "../giving_workspace_models";
import {
  givingStatusItems,
  givingStatusTone,
  type GivingLabelGroup
} from "../giving_presenters";
import GivingRefreshError from "./GivingRefreshError.vue";

defineProps<{
  pages: ListPages;
  filters: GivingStatementFilterForm;
  filterState: AdminFilterBarState;
  yearItems: Array<{ title: string; value: number }>;
  statements: GivingStatementView[];
  canDownloadStatement: (statement: GivingStatementView) => boolean;
  downloadStatement: (statement: GivingStatementView) => void;
  downloadingStatementId: string | null;
  isPending: boolean;
  isDownloadingStatement: boolean;
  error: unknown;
  refreshError: unknown;
  dollars: (amountCents: number | undefined) => string;
  label: (group: GivingLabelGroup, value: string) => string;
}>();

defineEmits<{ retry: [] }>();

const { t } = useI18n();
const statusItems = computed(() =>
  givingStatusItems(t, "statementStatus", ["pending", "ready", "sent", "failed"])
);

function documentState(statement: GivingStatementView) {
  if (statement.outdated) {
    return t("givingPage.statements.outdated");
  }
  return statement.downloadAvailable
    ? t("givingPage.statements.pdfReady")
    : t("givingPage.statements.pdfMissing");
}
</script>

<template>
  <v-card>
    <AdminPanelHeader
      class="px-4 pt-4"
      :title="t('givingPage.statements.title')"
      :subtitle="t('givingPage.statements.subtitle')"
    />
    <AdminFilterBar class="pa-4" :state="filterState">
      <AdminFilterSelect
        v-model="filters.year"
        :label="t('givingPage.year')"
        :items="yearItems"
        :set="filters.year !== yearItems[0]?.value"
      />
      <AdminFilterSelect
        v-model="filters.status"
        :label="t('givingPage.transactions.status')"
        :items="statusItems"
      />
    </AdminFilterBar>
    <v-divider />
    <GivingRefreshError :error="refreshError" @retry="$emit('retry')" />
    <AdminDataState
      :pending="isPending"
      :error-message="error ? formatApiErrorMessage(error, t) : ''"
      :empty="statements.length === 0"
      :empty-title="emptyListText(t, filterState, 'giving.noStatements', 'empty.statements')"
      empty-icon="mdi-file-document-outline"
    >
      <AdminResponsiveTable>
        <template #desktop>
          <v-table hover>
            <thead>
              <tr>
                <th>{{ t("givingPage.statements.donor") }}</th>
                <th class="text-right">{{ t("givingPage.year") }}</th>
                <th class="text-right">{{ t("givingPage.statements.total") }}</th>
                <th>{{ t("givingPage.transactions.status") }}</th>
                <th>{{ t("givingPage.statements.document") }}</th>
                <th class="giving-statements__actions">
                  <span class="d-sr-only">{{ t("Actions") }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="statement in statements" :key="statement.id">
                <td class="font-weight-medium">
                  <template v-if="statement.donorName || !statement.userId">{{ statement.donorName || t("All donors") }}</template>
                  <AdminPersonName v-else :id="statement.userId" />
                </td>
                <td class="admin-num">{{ statement.taxYear }}</td>
                <td class="admin-num text-no-wrap">{{ dollars(statement.totalAmountCents) }}</td>
                <td>
                  <AdminStatusBadge
                    :label="label('statementStatus', statement.status)"
                    :tone="givingStatusTone(statement.status)"
                  />
                </td>
                <td class="text-medium-emphasis">
                  {{ documentState(statement) }}
                </td>
                <td class="giving-statements__actions">
                  <v-btn
                    icon="mdi-download"
                    size="small"
                    variant="text"
                    class="giving-statements__action"
                    :aria-label="t('givingPage.statements.download')"
                    :title="t('givingPage.statements.download')"
                    :disabled="isDownloadingStatement || !canDownloadStatement(statement)"
                    :loading="isDownloadingStatement && downloadingStatementId === statement.id"
                    @click="downloadStatement(statement)"
                  />
                </td>
              </tr>
            </tbody>
          </v-table>
        </template>
        <template #mobile>
          <div class="px-4">
            <AdminMobileDataRow
              v-for="statement in statements"
              :key="statement.id"
            >
              <strong><template v-if="statement.donorName || !statement.userId">{{ statement.donorName || t("All donors") }}</template>
                  <AdminPersonName v-else :id="statement.userId" /></strong>
              <span>{{ statement.taxYear }} · {{ dollars(statement.totalAmountCents) }}</span>
              <template #trailing>
                <AdminStatusBadge
                  :label="label('statementStatus', statement.status)"
                  :tone="givingStatusTone(statement.status)"
                />
              </template>
              <template #meta>
                <span>{{ documentState(statement) }}</span>
              </template>
              <template #actions>
                <v-btn
                  block
                  size="small"
                  variant="outlined"
                  prepend-icon="mdi-download"
                  :disabled="isDownloadingStatement || !canDownloadStatement(statement)"
                  :loading="isDownloadingStatement && downloadingStatementId === statement.id"
                  @click="downloadStatement(statement)"
                >
                  {{ t("givingPage.statements.download") }}
                </v-btn>
              </template>
            </AdminMobileDataRow>
          </div>
        </template>
      </AdminResponsiveTable>
    </AdminDataState>
    <AdminLoadMore :pages="pages" />
  </v-card>
</template>

<style scoped>
/* The row's one action: a quiet 32 px icon button at the end of the row. */
.giving-statements__actions {
  width: 56px;
  text-align: right;
}

.giving-statements__action {
  --v-btn-height: 32px;
  width: 32px;
  height: 32px;
  color: var(--mbc-text-2);
}
</style>
