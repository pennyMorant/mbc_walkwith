import type {
  MemberAccountDeletionConfirmRequest,
  MemberAccountDeletionRequest
} from "@mbc/api-contracts";

import type { AuditLogInput } from "../../audit/audit.repository.js";
import { memberLoginCodeInvalid } from "./member-auth-errors.js";
import type { MemberAuthRepository } from "./member-auth.repository.js";
import type {
  MemberCodeChallenges,
  MemberCodeRequestResult
} from "./member_code_challenges.js";

/**
 * Deletes a member's account when they ask: signed in to the App, or on the
 * public site with a code sent to the account's email.
 */
export class MemberAccountDeletionService {
  constructor(
    private readonly repository: MemberAuthRepository,
    private readonly challenges: MemberCodeChallenges
  ) {}

  async deleteOwn(memberId: string): Promise<{ accepted: true }> {
    await this.repository.deleteAccount(memberId, (id) =>
      accountDeletionAudit(id, "app")
    );
    return { accepted: true };
  }

  /**
   * An account the church blocked or closed is not deleted here: its owner
   * would sign up again.
   */
  request(
    input: MemberAccountDeletionRequest
  ): Promise<MemberCodeRequestResult> {
    return this.challenges.request(
      { email: input.email, purpose: "account_deletion" },
      async (email) => {
        const member = await this.repository.findMemberByEmail(email);
        return member?.status === "active" || member?.status === "pending";
      }
    );
  }

  async confirm(
    input: MemberAccountDeletionConfirmRequest
  ): Promise<{ accepted: true }> {
    const completion = await this.repository.completeAccountDeletion(
      await this.challenges.proof(input, "account_deletion"),
      (id) => accountDeletionAudit(id, "website")
    );
    if (completion.status !== "completed") {
      throw memberLoginCodeInvalid();
    }
    return { accepted: true };
  }
}

/** Names the account by its id only; nothing of the person is kept. */
function accountDeletionAudit(
  memberId: string,
  requestedOn: "app" | "website"
): AuditLogInput {
  return {
    actorUserId: memberId,
    action: "member.account.delete",
    resourceType: "member",
    resourceId: memberId,
    afterJson: { requestedOn }
  };
}
