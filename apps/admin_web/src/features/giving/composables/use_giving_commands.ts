import type {
  GivingExportResponse,
  GivingFund,
  GivingStatementView
} from "@mbc/api-contracts";
import { useMutation, type QueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, type Ref } from "vue";

import {
  createGivingFund,
  downloadGivingStatement,
  exportGivingTransactions,
  generateGivingStatement,
  updateGivingFund
} from "@/core/api/giving";
import { isApiRequestError } from "@/core/api/api_errors";
import { renewRefusedSubmission } from "@/core/api/submission_id";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { downloadTextFile } from "@/core/files/download_text_file";
import { useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import {
  useDrawerDirtyGuard,
  type SentFormValues
} from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";
import {
  createGivingFundForm,
  createGivingStatementGenerateForm,
  fillGivingFundForm,
  givingFundCreatePayload,
  givingFundFormProblems,
  givingFundUpdatePayload,
  givingStatementGeneratePayload,
  renewGivingStatementGenerateRequest,
  resetGivingFundForm,
  type GivingStatementFilterForm,
  type GivingTransactionFilterForm
} from "../giving_workspace_models";

interface GivingCommandOptions {
  appliedTransactionFilters: Readonly<
    Ref<Readonly<GivingTransactionFilterForm>>
  >;
  reloadStatements: () => Promise<unknown>;
  currentYear: number;
  queryClient: QueryClient;
  statementFilters: GivingStatementFilterForm;
}

type FundSaveIntent = { sent: SentFormValues } & (
  | {
      fundId: null;
      newFundId: number;
      payload: ReturnType<typeof givingFundCreatePayload>;
    }
  | { fundId: string; payload: ReturnType<typeof givingFundUpdatePayload> }
);

export function useGivingCommands(options: GivingCommandOptions) {
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();
  const selectedFund = ref<GivingFund | null>(null);
  const fundDrawer = ref(false);
  const fundSaveError = ref("");
  const reportFailure = useCommandFailure(t);
  // Every new fund is numbered: a late answer to one must not fill the next.
  let newFundId = 0;
  const exportedCsv = ref("");
  const exportedFilename = ref("");
  const statementForm = reactive(
    createGivingStatementGenerateForm(options.currentYear)
  );
  const fundForm = reactive(createGivingFundForm());
  const fundCheck = useFormCheck(() => givingFundFormProblems(fundForm, t));
  const fundEditor = useDrawerDirtyGuard({
    drawer: fundDrawer,
    forms: { fund: () => fundForm }
  });

  // The year of the last generate sent, which a lost answer may have saved.
  let lastSentYear: number | null = null;
  const generateStatementMutation = useMutation({
    onMutate: () => {
      const context = {
        clientRequestId: statementForm.clientRequestId,
        earlierYear: lastSentYear
      };
      lastSentYear = statementForm.year;
      return context;
    },
    mutationFn: () => {
      requireCanExport();
      // Not canGenerateStatement: that is false while this very call runs.
      if (!isValidYear(statementForm.year)) {
        throw new Error(t("givingCommand.statementYearInvalid"));
      }
      return generateGivingStatement(
        statementForm.year,
        givingStatementGeneratePayload(statementForm)
      );
    },
    onSuccess: async (statement) => {
      renewGivingStatementGenerateRequest(statementForm);
      options.statementFilters.year = statement.taxYear;
      await options.reloadStatements();
      toast.success(t("action.saved"));
    },
    // The form keeps its submission id, so generating again cannot add a
    // second statement. When that id already generated a statement for
    // another year or donor, the list shows it and the form gets a new id.
    onError: async (error, _variables, context) => {
      if (
        context &&
        renewRefusedSubmission(statementForm, context.clientRequestId, error) &&
        context.earlierYear !== null
      ) {
        options.statementFilters.year = context.earlierYear;
      }
      if (isApiRequestError(error) && error.nextAction === "refresh") {
        await options.reloadStatements();
      }
    }
  });

  const exportTransactionsMutation = useMutation({
    mutationFn: () => {
      requireCanExport();
      return exportGivingTransactions(options.appliedTransactionFilters.value);
    },
    onSuccess: applyExportResult
  });

  const downloadStatementMutation = useMutation({
    mutationFn: (statement: GivingStatementView) => {
      requireCanExport();
      if (!canDownloadStatement(statement)) {
        throw new Error(t("givingCommand.statementNotReady"));
      }
      return downloadGivingStatement(statement.id);
    },
    onSuccess: applyExportResult
  });

  const saveFundMutation = useMutation({
    mutationFn: (intent: FundSaveIntent) => {
      requireCanManageFunds();
      return intent.fundId === null
        ? createGivingFund(intent.payload)
        : updateGivingFund(intent.fundId, intent.payload);
    },
    onSuccess: async (fund, intent) => {
      if (intent.fundId === null && fundSaveIsOpen(intent)) {
        selectedFund.value = fund;
      }
      showSavedFund(fund, intent.sent);
      await options.queryClient.invalidateQueries({
        queryKey: ["giving-funds"]
      });
      showSavedFund(fund, intent.sent);
      await options.queryClient.invalidateQueries({
        queryKey: ["giving-fund-directory"]
      });
      await options.queryClient.invalidateQueries({
        queryKey: ["giving-transactions"]
      });
      await options.queryClient.invalidateQueries({
        queryKey: ["giving-reconciliation"]
      });
      toast.success(t("action.saved"));
    },
    onError: (error, intent) =>
      reportFailure(
        error,
        fundSaveIsOpen(intent),
        (message) => (fundSaveError.value = message)
      )
  });

  const canExport = computed(() => authStore.can("giving:export"));
  // The statement's member is picked by name, which needs the members list.
  const canPickMember = computed(() => authStore.can("users:read"));
  const canManageFunds = computed(() => authStore.can("giving:manage"));
  const isExportingTransactions = computed(
    () => exportTransactionsMutation.isPending.value
  );
  const isGeneratingStatement = computed(
    () => generateStatementMutation.isPending.value
  );
  const isDownloadingStatement = computed(
    () => downloadStatementMutation.isPending.value
  );
  const downloadingStatementId = computed(
    () => downloadStatementMutation.variables.value?.id ?? null
  );
  const isSavingFund = computed(() => saveFundMutation.isPending.value);
  const canGenerateStatement = computed(
    () =>
      canExport.value &&
      !isGeneratingStatement.value &&
      isValidYear(statementForm.year)
  );

  function exportTransactions() {
    if (canExport.value && !isExportingTransactions.value) {
      exportTransactionsMutation.mutate();
    }
  }

  function generateStatement() {
    if (canGenerateStatement.value) {
      generateStatementMutation.mutate();
    }
  }

  function downloadStatement(statement: GivingStatementView) {
    if (!isDownloadingStatement.value && canDownloadStatement(statement)) {
      downloadStatementMutation.mutate(statement);
    }
  }

  function canDownloadStatement(statement: GivingStatementView) {
    return canExport.value && statement.downloadAvailable;
  }

  /** Whether the drawer shows the fund a save was sent for. */
  function fundSaveIsOpen(intent: FundSaveIntent) {
    return (
      fundDrawer.value &&
      intent.fundId === (selectedFund.value?.id ?? null) &&
      (intent.fundId !== null || intent.newFundId === newFundId)
    );
  }

  /** The saved fund, if its drawer is open now, also when opened since. */
  function showSavedFund(fund: GivingFund, sent: SentFormValues) {
    if (selectedFund.value?.id !== fund.id) return;
    selectedFund.value = fund;
    if (!fundDrawer.value) return;
    fundCheck.reset();
    fundEditor.refill("fund", () => fillGivingFundForm(fundForm, fund), sent);
  }

  function newFund() {
    newFundId += 1;
    fundSaveError.value = "";
    selectedFund.value = null;
    fundCheck.reset();
    resetGivingFundForm(fundForm);
    fundEditor.markClean();
    fundDrawer.value = true;
  }

  function openFund(fund: GivingFund) {
    fundSaveError.value = "";
    selectedFund.value = fund;
    fundCheck.reset();
    fillGivingFundForm(fundForm, fund);
    fundEditor.markClean();
    fundDrawer.value = true;
  }

  function saveFund() {
    if (!canManageFunds.value || isSavingFund.value || !fundCheck.check()) {
      return;
    }
    fundSaveError.value = "";
    const sent = fundEditor.values("fund");
    const fund = selectedFund.value;
    saveFundMutation.mutate(
      fund
        ? { fundId: fund.id, payload: givingFundUpdatePayload(fundForm), sent }
        : {
            fundId: null,
            newFundId,
            payload: givingFundCreatePayload(fundForm),
            sent
          }
    );
  }

  function requireCanExport() {
    if (!canExport.value) {
      throw new Error(t("givingCommand.exportNotAllowed"));
    }
  }

  function requireCanManageFunds() {
    if (!canManageFunds.value) {
      throw new Error(t("givingCommand.fundsNotAllowed"));
    }
  }

  function applyExportResult(result: GivingExportResponse) {
    exportedCsv.value = result.csv;
    exportedFilename.value = result.filename;
    downloadTextFile({
      content: result.csv,
      filename: result.filename,
      contentType: result.contentType
    });
    toast.success(t("action.exported"));
  }

  return {
    canDownloadStatement,
    canExport,
    canPickMember,
    canGenerateStatement,
    canManageFunds,
    downloadStatement,
    downloadingStatementId,
    downloadStatementError: downloadStatementMutation.error,
    exportedCsv,
    exportedFilename,
    exportTransactions,
    exportTransactionsError: exportTransactionsMutation.error,
    fundDrawer: fundEditor.drawer,
    fundEditor,
    fundErrors: fundCheck.errors,
    fundForm,
    fundSaveError,
    generateStatement,
    generateStatementError: generateStatementMutation.error,
    isDownloadingStatement,
    isExportingTransactions,
    isGeneratingStatement,
    isSavingFund,
    newFund,
    openFund,
    saveFund,
    selectedFund,
    statementForm
  };
}

function isValidYear(value: number) {
  return Number.isInteger(value) && value >= 2000 && value <= 2100;
}
