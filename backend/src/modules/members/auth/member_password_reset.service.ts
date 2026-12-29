import type {
  MemberPasswordResetConfirmRequest,
  MemberPasswordResetRequest
} from "@mbc/api-contracts";

import { hashPassword } from "../../../shared/security/password-hasher.js";
import { memberLoginCodeInvalid } from "./member-auth-errors.js";
import type { MemberAuthRepository } from "./member-auth.repository.js";
import type {
  MemberCodeChallenges,
  MemberCodeRequestResult
} from "./member_code_challenges.js";

export class MemberPasswordResetService {
  constructor(
    private readonly repository: MemberAuthRepository,
    private readonly challenges: MemberCodeChallenges
  ) {}

  /** Sends a reset code to an active member with a password. */
  requestPasswordReset(
    input: MemberPasswordResetRequest
  ): Promise<MemberCodeRequestResult> {
    return this.challenges.request(
      { email: input.email, purpose: "password_reset" },
      async (email) => {
        const credential =
          await this.repository.findPasswordCredentialByEmail(email);
        return Boolean(
          credential?.passwordHash && credential.status === "active"
        );
      }
    );
  }

  async confirmPasswordReset(
    input: MemberPasswordResetConfirmRequest
  ): Promise<{ accepted: true }> {
    const completion = await this.repository.completePasswordReset({
      ...(await this.challenges.proof(input, "password_reset")),
      passwordHash: await hashPassword(input.password)
    });
    if (completion.status !== "completed") {
      throw memberLoginCodeInvalid();
    }
    return { accepted: true };
  }
}
