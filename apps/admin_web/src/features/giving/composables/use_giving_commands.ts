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
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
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

export function useGivingCommands(options: GivingCommandOptions) {
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();
  const selectedFund = ref<GivingFund | null>(null);
  const fundDrawer = ref(false);
  // Raised by every opened fund, so a late save cannot fill the next one.
  let fundEditorVersion = 0;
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
    onMutate: () => ({ editorVersion: fundEditorVersion }),
    mutationFn: () => {
      requireCanManageFunds();
      if (!fundCheck.ready.value) {
        throw new Error(t("givingCommand.fundCodeAndNameRequired"));
      }
      return selectedFund.value
        ? updateGivingFund(
            selectedFund.value.id,
            givingFundUpdatePayload(fundForm)
          )
        : createGivingFund(givingFundCreatePayload(fundForm));
    },
    onSuccess: async (fund, _variables, context) => {
      if (context.editorVersion === fundEditorVersion) {
        selectedFund.value = fund;
        fundCheck.reset();
        fillGivingFundForm(fundForm, fund);
        fundEditor.markClean();
      }
      await options.queryClient.invalidateQueries({
        queryKey: ["giving-funds"]
      });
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
    }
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

  function newFund() {
    fundEditorVersion += 1;
    saveFundMutation.reset();
    selectedFund.value = null;
    fundCheck.reset();
    resetGivingFundForm(fundForm);
    fundEditor.markClean();
    fundDrawer.value = true;
  }

  function openFund(fund: GivingFund) {
    fundEditorVersion += 1;
    saveFundMutation.reset();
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
    saveFundMutation.mutate();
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
    fundSaveError: saveFundMutation.error,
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
