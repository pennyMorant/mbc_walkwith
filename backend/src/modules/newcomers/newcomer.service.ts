import type {
  NewcomerCreateRequest,
  NewcomerFollowUpCreateRequest,
  NewcomerListQuery,
  NewcomerSubmission,
  NewcomerUpdateRequest
} from "@mbc/api-contracts";

import { settleClientRequest } from "../../shared/idempotency/client_request.js";
import {
  newcomerFollowUpInvalid,
  newcomerNotFound,
  newcomerSubmissionConflict
} from "./newcomer-errors.js";
import type { NewcomerRepository } from "./newcomer.repository.js";
import { newcomerSubmitAudit } from "./newcomer_audit.js";
import {
  newcomerCreateRecord,
  newcomerSubmissionAsSent
} from "./newcomer_client_request.js";

export class NewcomerService {
  constructor(private readonly repository: NewcomerRepository) {}

  list(query: NewcomerListQuery) {
    return this.repository.list(query);
  }

  async getById(id: string) {
    const newcomer = await this.repository.getById(id);
    if (!newcomer) {
      throw newcomerNotFound(id);
    }
    return newcomer;
  }

  /**
   * A guest's newcomer form, audited in its transaction. Its
   * clientRequestId makes it idempotent: the same submission again (a retry
   * after a lost answer, a second tap) writes and audits nothing and gets
   * the first answer. The same id with other details is refused with
   * idempotency_conflict.
   */
  async create(input: NewcomerCreateRequest): Promise<NewcomerSubmission> {
    const record = newcomerCreateRecord(input);
    const result = await this.repository.create(record, newcomerSubmitAudit);
    const newcomer = settleClientRequest(
      result,
      record.clientRequest,
      newcomerSubmissionConflict
    );
    return newcomerSubmissionAsSent(newcomer, record);
  }

  async update(id: string, input: NewcomerUpdateRequest) {
    const newcomer = await this.repository.update(id, input);
    if (!newcomer) {
      throw newcomerNotFound(id);
    }
    return newcomer;
  }

  async listFollowUps(newcomerId: string) {
    await this.getById(newcomerId);
    return this.repository.listFollowUps(newcomerId);
  }

  async createFollowUp(
    newcomerId: string,
    actor: { id: string; name: string } | null,
    input: NewcomerFollowUpCreateRequest
  ) {
    await this.getById(newcomerId);
    validateFollowUpLifecycle(newcomerId, input);
    const followUp = await this.repository.createFollowUp({
      ...input,
      newcomerId,
      authorAdminUserId: actor?.id ?? null,
      authorName: actor?.name ?? ""
    });
    if (input.status === "completed") {
      const current = await this.getById(newcomerId);
      if (current.status === "new" || current.status === "assigned") {
        await this.repository.update(newcomerId, { status: "contacted" });
      }
    }
    return followUp;
  }
}

function validateFollowUpLifecycle(
  newcomerId: string,
  input: NewcomerFollowUpCreateRequest
) {
  if (input.status !== "completed" && input.completedAt) {
    throw newcomerFollowUpInvalid(
      newcomerId,
      "completedAt requires completed status"
    );
  }
  if (input.status !== "completed" && !input.plannedAt) {
    throw newcomerFollowUpInvalid(
      newcomerId,
      "non-completed follow-up requires plannedAt"
    );
  }
}
