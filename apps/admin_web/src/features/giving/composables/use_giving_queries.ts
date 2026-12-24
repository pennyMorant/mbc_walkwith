import { useQuery, type QueryClient } from "@tanstack/vue-query";
import { reactive } from "vue";

import {
  getGivingReconciliation,
  listGivingFunds,
  listGivingStatements,
  listGivingTransactions,
  listPaymentProviderEvents
} from "@/core/api/giving";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createGivingFundFilters,
  createGivingProviderEventFilters,
  createGivingReconciliationFilters,
  createGivingStatementFilters,
  createGivingTransactionFilters,
  givingFilterSnapshot,
  sameGivingFilters
} from "../giving_workspace_models";

type GivingQueryClient = Pick<QueryClient, "invalidateQueries">;

export function useGivingQueries(
  queryClient: GivingQueryClient,
  currentYear: number
) {
  const filters = reactive(createGivingTransactionFilters(currentYear));
  const statementFilters = reactive(createGivingStatementFilters(currentYear));
  const providerEventFilters = reactive(createGivingProviderEventFilters());
  const fundFilters = reactive(createGivingFundFilters());
  const reconciliationFilters = reactive(
    createGivingReconciliationFilters(currentYear)
  );

  // Each card's filters apply as they change: selects at once, typed
  // fields once typing pauses. The queries key on the applied snapshots.
  const transactionFilterState = useAdminFilters({
    form: filters,
    defaults: () => createGivingTransactionFilters(currentYear),
    snapshot: givingFilterSnapshot,
    same: sameGivingFilters,
    searchKeys: ["query"],
    textKeys: ["category"]
  });
  const statementFilterState = useAdminFilters({
    form: statementFilters,
    defaults: () => createGivingStatementFilters(currentYear),
    snapshot: givingFilterSnapshot,
    same: sameGivingFilters,
    searchKeys: ["query"]
  });
  const providerEventFilterState = useAdminFilters({
    form: providerEventFilters,
    defaults: createGivingProviderEventFilters,
    snapshot: givingFilterSnapshot,
    same: sameGivingFilters,
    searchKeys: ["query"]
  });
  const fundFilterState = useAdminFilters({
    form: fundFilters,
    defaults: createGivingFundFilters,
    snapshot: givingFilterSnapshot,
    same: sameGivingFilters,
    searchKeys: ["query"]
  });
  const reconciliationFilterState = useAdminFilters({
    form: reconciliationFilters,
    defaults: () => createGivingReconciliationFilters(currentYear),
    snapshot: givingFilterSnapshot,
    same: sameGivingFilters
  });

  const appliedTransactionFilters = transactionFilterState.applied;
  const appliedStatementFilters = statementFilterState.applied;
  const appliedProviderEventFilters = providerEventFilterState.applied;
  const appliedFundFilters = fundFilterState.applied;
  const appliedReconciliationFilters = reconciliationFilterState.applied;

  const transactionsQuery = useQuery({
    queryKey: ["giving-transactions", appliedTransactionFilters],
    queryFn: ({ queryKey }) =>
      listGivingTransactions({
        ...(queryKey[1] as typeof appliedTransactionFilters.value),
        limit: 50
      })
  });
  const statementsQuery = useQuery({
    queryKey: ["giving-statements", appliedStatementFilters],
    queryFn: ({ queryKey }) =>
      listGivingStatements({
        ...(queryKey[1] as typeof appliedStatementFilters.value),
        limit: 50
      })
  });
  const providerEventsQuery = useQuery({
    queryKey: ["giving-provider-events", appliedProviderEventFilters],
    queryFn: ({ queryKey }) =>
      listPaymentProviderEvents({
        ...(queryKey[1] as typeof appliedProviderEventFilters.value),
        limit: 50
      })
  });
  const fundsQuery = useQuery({
    queryKey: ["giving-funds", appliedFundFilters],
    queryFn: ({ queryKey }) =>
      listGivingFunds({
        ...(queryKey[1] as typeof appliedFundFilters.value),
        limit: 50
      })
  });
  const fundDirectoryQuery = useQuery({
    queryKey: ["giving-fund-directory"],
    queryFn: () => listGivingFunds({ limit: 200 })
  });
  const reconciliationQuery = useQuery({
    queryKey: ["giving-reconciliation", appliedReconciliationFilters],
    queryFn: ({ queryKey }) =>
      getGivingReconciliation(
        queryKey[1] as typeof appliedReconciliationFilters.value
      )
  });

  function refreshTransactions() {
    return invalidate("giving-transactions", appliedTransactionFilters.value);
  }
  function refreshStatements() {
    return invalidate("giving-statements", appliedStatementFilters.value);
  }
  /** Show the statements as the form now reads and load them again. */
  function reloadStatements() {
    statementFilterState.flush();
    return refreshStatements();
  }
  function refreshProviderEvents() {
    return invalidate(
      "giving-provider-events",
      appliedProviderEventFilters.value
    );
  }
  function refreshFunds() {
    return invalidate("giving-funds", appliedFundFilters.value);
  }
  function refreshReconciliation() {
    return invalidate(
      "giving-reconciliation",
      appliedReconciliationFilters.value
    );
  }
  function refreshFundDirectory() {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["giving-fund-directory"]
    });
  }
  function refreshAll() {
    return Promise.all([
      refreshTransactions(),
      refreshStatements(),
      refreshProviderEvents(),
      refreshFunds(),
      refreshReconciliation(),
      refreshFundDirectory()
    ]);
  }

  function invalidate(key: string, snapshot: object) {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: [key, snapshot]
    });
  }

  return {
    filters,
    statementFilters,
    providerEventFilters,
    fundFilters,
    reconciliationFilters,
    transactionFilterState,
    statementFilterState,
    providerEventFilterState,
    fundFilterState,
    reconciliationFilterState,
    appliedTransactionFilters,
    transactionsQuery,
    statementsQuery,
    providerEventsQuery,
    fundsQuery,
    fundDirectoryQuery,
    reconciliationQuery,
    refreshTransactions,
    refreshStatements,
    reloadStatements,
    refreshProviderEvents,
    refreshFunds,
    refreshReconciliation,
    refreshFundDirectory,
    refreshAll
  };
}
