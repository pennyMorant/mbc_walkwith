import { getCurrentScope, onScopeDispose } from "vue";

import { formatApiErrorMessage, type ApiErrorTranslate } from "@/core/api/api_errors";

import { useAdminToast } from "./use_admin_toast";

/**
 * Reports a failed command where the admin can see it: beside the form it was
 * sent from while that form is on screen, else (its drawer was closed, another
 * record was opened, the page was left) in the shared toast.
 */
export function useCommandFailure(t: ApiErrorTranslate) {
  const toast = useAdminToast();
  let left = false;
  if (getCurrentScope()) onScopeDispose(() => (left = true));

  return (
    /** What was thrown, or the reason already in words. */
    error: unknown,
    onScreen: boolean,
    show: (message: string) => void = () => {}
  ) => {
    const reason =
      typeof error === "string" ? error : formatApiErrorMessage(error, t);
    if (onScreen && !left) show(reason);
    else toast.error(t("action.notSaved").replace("{reason}", reason), 8000);
  };
}
