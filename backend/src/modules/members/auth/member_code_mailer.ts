import type { FastifyBaseLogger } from "fastify";

import { loggableError } from "../../../shared/db/database_error_log.js";
import { settledWithin } from "../../../shared/scheduling/settled_within.js";
import type {
  MemberAuthRepository,
  MemberCodePurpose
} from "./member-auth.repository.js";
import type { MemberEmailVerificationProvider } from "./member-email-verification.provider.js";

export type MemberAuthLogger = Pick<FastifyBaseLogger, "warn">;

type MemberCodeMail = {
  purpose: MemberCodePurpose;
  challengeId: string;
  codeHash: string;
  email: string;
  code: string;
  expiresInSeconds: number;
};

// Closing the app waits this long for the emails being sent.
const stopTimeoutMs = 5_000;

/**
 * Sends the codes members ask for after their requests were answered, so that
 * neither the time nor the failure of a delivery tells who is a member. A
 * failed one is logged, without the address or the code, and the next request
 * for the challenge sends again.
 */
export class MemberCodeMailer {
  private readonly sending = new Set<Promise<void>>();
  private stopped = false;

  constructor(
    private readonly repository: Pick<
      MemberAuthRepository,
      "markLoginCodeUndelivered"
    >,
    private readonly provider: MemberEmailVerificationProvider,
    private readonly logger: MemberAuthLogger
  ) {}

  send(mail: MemberCodeMail) {
    const sending = this.deliver(mail).finally(() => {
      this.sending.delete(sending);
    });
    this.sending.add(sending);
  }

  /** Waits for the emails being sent and logs those it gives up. */
  async stop() {
    this.stopped = true;
    if (!(await settledWithin(Promise.all(this.sending), stopTimeoutMs))) {
      this.logger.warn(
        { count: this.sending.size },
        "member code emails still being sent at shutdown may be lost"
      );
    }
  }

  private async deliver({ challengeId, codeHash, ...mail }: MemberCodeMail) {
    try {
      if (this.stopped) {
        throw new Error("The backend is shutting down.");
      }
      await this.provider.sendVerificationCode(mail);
    } catch (error) {
      this.logger.warn(
        { err: loggableError(error), purpose: mail.purpose },
        "member code email not sent"
      );
      await this.repository
        .markLoginCodeUndelivered(challengeId, codeHash)
        .catch((markError: unknown) => {
          this.logger.warn(
            { err: loggableError(markError) },
            "member code not marked as undelivered"
          );
        });
    }
  }
}
