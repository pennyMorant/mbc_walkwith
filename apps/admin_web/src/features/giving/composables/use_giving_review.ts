import type { GivingTransaction } from "@mbc/api-contracts";
import { useMutation, type QueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import { isApiRequestError } from "@/core/api/api_errors";
import {
  getGivingTransaction,
  reviewGivingTransaction
} from "@/core/api/giving";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useCommandFailure } from "@/core/ui/use_command_failure";

type GivingReview = { id: string; reviewKey: string };

/** The gift the drawer shows, and marking what it shows as reviewed. */
export function useGivingReview(queryClient: QueryClient) {
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();
  const reportFailure = useCommandFailure(t);
  const selectedTransaction = ref<GivingTransaction | null>(null);
  const transactionDrawer = ref(false);
  const reviewError = ref("");

  const reviewMutation = useMutation({
    mutationFn: ({ id, reviewKey }: GivingReview) =>
      reviewGivingTransaction(id, { reviewKey }),
    onSuccess: async (transaction) => {
      show(transaction);
      toast.success(t("action.saved"));
      await refreshLists();
    },
    onError: async (error, { id }) => {
      reportFailure(
        error,
        transactionDrawer.value && selectedTransaction.value?.id === id,
        (message) => (reviewError.value = message)
      );
      // The gift has changed since it was opened: show it as it is now.
      if (isApiRequestError(error) && error.nextAction === "refresh") {
        await Promise.all([
          getGivingTransaction(id).then(show, () => {}),
          refreshLists()
        ]);
      }
    }
  });

  const canReview = computed(
    () =>
      authStore.can("giving:manage") &&
      selectedTransaction.value?.reconciliationStatus === "needs_review"
  );

  function show(transaction: GivingTransaction) {
    if (selectedTransaction.value?.id === transaction.id) {
      selectedTransaction.value = transaction;
    }
  }

  function refreshLists() {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: ["giving-transactions"] }),
      queryClient.invalidateQueries({ queryKey: ["giving-reconciliation"] })
    ]);
  }

  function openTransaction(transaction: GivingTransaction) {
    reviewError.value = "";
    selectedTransaction.value = transaction;
    transactionDrawer.value = true;
  }

  function reviewTransaction() {
    const gift = selectedTransaction.value;
    if (canReview.value && gift?.reviewKey && !reviewMutation.isPending.value) {
      reviewError.value = "";
      reviewMutation.mutate({ id: gift.id, reviewKey: gift.reviewKey });
    }
  }

  return {
    canReview,
    isReviewing: computed(() => reviewMutation.isPending.value),
    openTransaction,
    reviewError,
    reviewTransaction,
    selectedTransaction,
    transactionDrawer
  };
}
