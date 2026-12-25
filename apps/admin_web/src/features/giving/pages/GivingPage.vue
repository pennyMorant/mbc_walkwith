<script setup lang="ts">
import { formatApiErrorMessage } from "@/core/api/api_errors";
import AdminCopyButton from "@/core/ui/AdminCopyButton.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";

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
  dateTime,
  dollars,
  downloadStatement,
  downloadingStatementId,
  downloadStatementError,
  exportedCsv,
  exportedFilename,
  exportTransactions,
  exportTransactionsError,
  filters,
  fundDrawer,
  fundEditor,
  fundErrors,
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
  providerEventPages,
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
  shortDateTime,
  statementFilterState,
  statementFilters,
  statementForm,
  statementPages,
  statements,
  statementsError,
  statementsPending,
  statementsRefreshError,
  summary,
  summaryCaption,
  t,
  transactionDrawer,
  transactionFilterState,
  transactionPages,
  transactions,
  transactionsError,
  transactionsRefreshError,
  transactionsPending,
  openFund,
  openProviderEvent,
  openTransaction,
  refreshAll,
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
          variant="outlined"
          prepend-icon="mdi-download"
          :disabled="!canExport"
          :loading="isExportingTransactions"
          @click="exportTransactions"
        >
          {{ t("Export CSV") }}
        </v-btn>
      </template>
    </AdminPageHeader>

    <!-- The totals follow the transaction filters, so they sit right above the
         transactions; reconciliation counts refunds too and has its own filters. -->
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

    <GivingTransactionsCard
      class="mt-4"
      :filters="filters"
      :filter-state="transactionFilterState"
      :fund-items="fundFilterItems"
      :year-items="yearItems"
      :transactions="transactions"
      :is-pending="transactionsPending"
      :error="transactionsError"
      :refresh-error="transactionsRefreshError"
      :dollars="dollars"
      :date-time="shortDateTime"
      :fund-name="fundName"
      :label="label"
      :has-more="transactionPages.hasMore.value"
      :loading-more="transactionPages.loadingMore.value"
      @load-more="transactionPages.loadMore"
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

    <v-card v-if="exportedCsv" class="pa-4 mt-8">
      <AdminPanelHeader :title="exportedFilename || t('Latest CSV export')">
        <template #actions>
          <AdminCopyButton :value="exportedCsv" show-text size="small" />
        </template>
      </AdminPanelHeader>
      <v-textarea
        v-model="exportedCsv"
        class="mt-4"
        rows="8"
        readonly
        density="comfortable"
        variant="outlined"
        hide-details
      />
    </v-card>

    <GivingReconciliationCard
      class="mt-8"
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

    <v-row class="mt-5">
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

    <v-row class="mt-5">
      <v-col cols="12" md="8">
        <GivingStatementsCard
          class="h-100"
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
          :has-more="statementPages.hasMore.value"
          :loading-more="statementPages.loadingMore.value"
          @load-more="statementPages.loadMore"
          @retry="refreshStatements"
        />
      </v-col>
      <v-col cols="12" md="4">
        <GivingStatementGeneratorCard
          class="h-100"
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
      class="mt-8"
      :filters="providerEventFilters"
      :filter-state="providerEventFilterState"
      :events="providerEvents"
      :date-time="shortDateTime"
      :is-pending="providerEventsPending"
      :error="providerEventsError"
      :refresh-error="providerEventsRefreshError"
      :label="label"
      :has-more="providerEventPages.hasMore.value"
      :loading-more="providerEventPages.loadingMore.value"
      @load-more="providerEventPages.loadMore"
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
    />

    <GivingProviderEventDrawer
      v-model="providerEventDrawer"
      :event="selectedProviderEvent"
      :date-time="dateTime"
      :label="label"
    />

    <GivingFundDrawer
      v-model="fundDrawer"
      :fund="selectedFund"
      :can-manage="canManageFunds"
      :errors="fundErrors"
      :dollars="dollars"
      :error="fundSaveError"
      :form="fundForm"
      :is-saving="isSavingFund"
      :save="saveFund"
    />
    <AdminUnsavedChangesDialog :guard="fundEditor" />
  </div>
</template>
