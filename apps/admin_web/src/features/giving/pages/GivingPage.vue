<script setup lang="ts">
import { formatApiErrorMessage } from "@/core/api/api_errors";
import AdminCopyButton from "@/core/ui/AdminCopyButton.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";

import GivingCategoryReportCard from "../components/GivingCategoryReportCard.vue";
import GivingFundDrawer from "../components/GivingFundDrawer.vue";
import GivingFundsCard from "../components/GivingFundsCard.vue";
import GivingProviderEventDrawer from "../components/GivingProviderEventDrawer.vue";
import GivingProviderEventsCard from "../components/GivingProviderEventsCard.vue";
import GivingReconciliationCard from "../components/GivingReconciliationCard.vue";
import GivingStatementGeneratorCard from "../components/GivingStatementGeneratorCard.vue";
import GivingStatementsCard from "../components/GivingStatementsCard.vue";
import GivingSummaryCards from "../components/GivingSummaryCards.vue";
import GivingTransactionDrawer from "../components/GivingTransactionDrawer.vue";
import GivingTransactionsCard from "../components/GivingTransactionsCard.vue";
import { useGivingPageController } from "../composables/use_giving_page_controller";

const {
  canExport,
  canPickMember,
  canDownloadStatement,
  canGenerateStatement,
  canManageFunds,
  canSaveFund,
  dateTime,
  dollars,
  downloadStatement,
  downloadingStatementId,
  downloadStatementError,
  eventStatusColor,
  exportedCsv,
  exportedFilename,
  exportTransactions,
  exportTransactionsError,
  filters,
  fundDrawer,
  fundCodeValid,
  fundDirectoryError,
  fundFilterItems,
  fundFilterState,
  fundFilters,
  fundForm,
  fundName,
  fundProgress,
  fundSaveError,
  funds,
  fundsError,
  fundsPending,
  fundsRefreshError,
  generateStatement,
  generateStatementError,
  isDownloadingStatement,
  isExportingTransactions,
  isGeneratingStatement,
  isRefreshing,
  isSavingFund,
  label,
  newFund,
  providerEventDrawer,
  providerEventFilterState,
  providerEventFilters,
  providerEvents,
  providerEventsError,
  providerEventsPending,
  providerEventsRefreshError,
  reconciliation,
  reconciliationError,
  reconciliationFilterState,
  reconciliationFilters,
  reconciliationPending,
  reconciliationRefreshError,
  refreshFundDirectory,
  refreshFunds,
  refreshProviderEvents,
  refreshReconciliation,
  refreshStatements,
  refreshTransactions,
  saveFund,
  selectedProviderEvent,
  selectedFund,
  selectedTransaction,
  statementFilterState,
  statementFilters,
  statementForm,
  statements,
  statementsError,
  statementsPending,
  statementsRefreshError,
  summary,
  summaryCaption,
  t,
  transactionDrawer,
  transactionFilterState,
  transactions,
  transactionsError,
  transactionsRefreshError,
  transactionsPending,
  openFund,
  openProviderEvent,
  openTransaction,
  refreshAll,
  statusColor,
  yearItems
} = useGivingPageController();
</script>

<template>
  <div>
    <AdminPageHeader :title="t('nav.giving')" :subtitle="t('givingPage.subtitle')">
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="isRefreshing"
          @refresh="refreshAll"
        />
        <v-btn
          color="primary"
          variant="tonal"
          prepend-icon="mdi-download"
          :disabled="!canExport"
          :loading="isExportingTransactions"
          @click="exportTransactions"
        >
          {{ t("Export CSV") }}
        </v-btn>
      </template>
    </AdminPageHeader>

    <!-- Totals, reconciliation, transactions, then funds and statements. -->
    <GivingSummaryCards :summary="summary" :caption="summaryCaption" :dollars="dollars" />

    <AdminRetryAlert
      :message="fundDirectoryError
        ? `${t('giving.fundDirectoryFailed')} ${formatApiErrorMessage(fundDirectoryError, t)}`
        : ''"
      :retry-label="t('Retry')"
      class="mt-6"
      type="warning"
      button-color="warning"
      @retry="refreshFundDirectory"
    />

    <GivingReconciliationCard
      :filters="reconciliationFilters"
      :filter-state="reconciliationFilterState"
      :fund-items="fundFilterItems"
      :year-items="yearItems"
      :reconciliation="reconciliation"
      :is-pending="reconciliationPending"
      :error="reconciliationError"
      :refresh-error="reconciliationRefreshError"
      :dollars="dollars"
      @retry="refreshReconciliation"
    />

    <GivingTransactionsCard
      class="mt-6"
      :filters="filters"
      :filter-state="transactionFilterState"
      :fund-items="fundFilterItems"
      :year-items="yearItems"
      :transactions="transactions"
      :is-pending="transactionsPending"
      :error="transactionsError"
      :refresh-error="transactionsRefreshError"
      :dollars="dollars"
      :date-time="dateTime"
      :fund-name="fundName"
      :label="label"
      :status-color="statusColor"
      @open="openTransaction"
      @retry="refreshTransactions"
    />

    <v-alert
      v-if="exportTransactionsError"
      class="mt-6"
      type="error"
      variant="tonal"
    >
      {{ formatApiErrorMessage(exportTransactionsError, t) }}
    </v-alert>

    <v-card v-if="exportedCsv" class="pa-5 mt-6">
      <div class="d-flex align-center justify-space-between ga-2">
        <div class="text-subtitle-1 font-weight-bold">
          {{ exportedFilename || t("Latest CSV export") }}
        </div>
        <AdminCopyButton :value="exportedCsv" show-text size="small" />
      </div>
      <v-textarea
        v-model="exportedCsv"
        rows="8"
        readonly
        density="comfortable"
        variant="outlined"
        class="mt-4"
      />
    </v-card>

    <v-row class="mt-3">
      <v-col cols="12" md="7">
        <GivingFundsCard
          class="h-100"
          :filters="fundFilters"
          :filter-state="fundFilterState"
          :funds="funds"
          :can-manage="canManageFunds"
          :is-pending="fundsPending"
          :error="fundsError"
          :refresh-error="fundsRefreshError"
          :dollars="dollars"
          :fund-progress="fundProgress"
          @create="newFund"
          @open="openFund"
          @retry="refreshFunds"
        />
      </v-col>
      <v-col cols="12" md="5">
        <GivingCategoryReportCard
          class="h-100"
          :summary="summary"
          :dollars="dollars"
          :label="label"
        />
      </v-col>
    </v-row>

    <v-row class="mt-1">
      <v-col cols="12" md="8">
        <GivingStatementsCard
          :filters="statementFilters"
          :filter-state="statementFilterState"
          :year-items="yearItems"
          :statements="statements"
          :can-download-statement="canDownloadStatement"
          :download-statement="downloadStatement"
          :downloading-statement-id="downloadingStatementId"
          :is-downloading-statement="isDownloadingStatement"
          :is-pending="statementsPending"
          :error="statementsError"
          :refresh-error="statementsRefreshError"
          :dollars="dollars"
          :label="label"
          :status-color="statusColor"
          @retry="refreshStatements"
        />
      </v-col>
      <v-col cols="12" md="4">
        <GivingStatementGeneratorCard
          :can-export="canExport"
          :can-generate="canGenerateStatement"
          :can-pick-member="canPickMember"
          :error="generateStatementError"
          :form="statementForm"
          :generate="generateStatement"
          :is-generating="isGeneratingStatement"
        />
      </v-col>
    </v-row>

    <v-alert
      v-if="downloadStatementError"
      class="mt-6"
      type="error"
      variant="tonal"
    >
      {{ formatApiErrorMessage(downloadStatementError, t) }}
    </v-alert>

    <GivingProviderEventsCard
      :filters="providerEventFilters"
      :filter-state="providerEventFilterState"
      :events="providerEvents"
      :date-time="dateTime"
      :is-pending="providerEventsPending"
      :error="providerEventsError"
      :refresh-error="providerEventsRefreshError"
      :label="label"
      :event-status-color="eventStatusColor"
      @open="openProviderEvent"
      @retry="refreshProviderEvents"
    />

    <GivingTransactionDrawer
      v-model="transactionDrawer"
      :transaction="selectedTransaction"
      :date-time="dateTime"
      :dollars="dollars"
      :fund-name="fundName"
      :label="label"
      :status-color="statusColor"
    />

    <GivingProviderEventDrawer
      v-model="providerEventDrawer"
      :event="selectedProviderEvent"
      :date-time="dateTime"
      :label="label"
      :event-status-color="eventStatusColor"
    />

    <GivingFundDrawer
      v-model="fundDrawer"
      :fund="selectedFund"
      :can-manage="canManageFunds"
      :can-save="canSaveFund"
      :code-valid="fundCodeValid"
      :dollars="dollars"
      :error="fundSaveError"
      :form="fundForm"
      :is-saving="isSavingFund"
      :save="saveFund"
    />
  </div>
</template>
