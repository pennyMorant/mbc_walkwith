import type { MemberApproval, MemberApprovalRequest } from "@mbc/api-contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { listMemberApprovals, reviewMember } from "@/core/api/members";
import { useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import { useConfirmAction, withNames } from "@/core/ui/use_confirm_action";

const queryKey = ["member-approvals"] as const;

type Review = { member: MemberApproval } & MemberApprovalRequest;

/** The people who signed up and wait for the church to let them in. */
export function useMemberApprovals() {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  const toast = useAdminToast();
  const reportFailure = useCommandFailure(t);
  const confirm = useConfirmAction();
  const query = useQuery({ queryKey, queryFn: listMemberApprovals });

  const mutation = useMutation({
    mutationFn: ({ member, decision }: Review) =>
      reviewMember(member.id, { decision }),
    onSuccess: (_, { member, decision }) =>
      toast.success(
        withNames(
          t(
            decision === "approve"
              ? "memberApprovals.approved"
              : "memberApprovals.declined"
          ),
          { name: member.displayName }
        )
      ),
    onError: (error) => reportFailure(error, false),
    // Also after a failure: another co-worker may have answered first.
    onSettled: () =>
      Promise.all(
        [queryKey, ["members"], ["admin-dashboard"]].map((key) =>
          queryClient.invalidateQueries({ queryKey: key })
        )
      )
  });

  function decline(member: MemberApproval) {
    confirm.ask({
      title: t("memberApprovals.declineTitle"),
      message: withNames(t("memberApprovals.declineAsk"), {
        name: member.displayName
      }),
      confirmLabel: t("memberApprovals.decline"),
      icon: "mdi-account-remove-outline",
      action: () => mutation.mutate({ member, decision: "decline" })
    });
  }

  const failure = (when: boolean, fallback?: string) =>
    when ? formatApiErrorMessage(query.error.value, t, fallback) : "";

  return {
    approve: (member: MemberApproval) =>
      mutation.mutate({ member, decision: "approve" }),
    /** One at a time, so a second press is no second answer. */
    busy: mutation.isPending,
    confirm,
    decline,
    listError: computed(() =>
      failure(query.isError.value && !query.data.value)
    ),
    members: computed(() => query.data.value ?? []),
    query,
    refresh: () => queryClient.invalidateQueries({ queryKey }),
    refreshError: computed(() =>
      failure(
        query.isError.value && Boolean(query.data.value),
        t("memberApprovals.refreshFailed")
      )
    )
  };
}
