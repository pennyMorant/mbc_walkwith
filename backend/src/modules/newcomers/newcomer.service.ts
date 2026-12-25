import type {
  NewcomerCreateRequest,
  NewcomerFollowUpCreateRequest,
  NewcomerListQuery,
  NewcomerSubmission,
  NewcomerUpdateRequest
} from "@mbc/api-contracts";

import { settleClientRequest } from "../../shared/idempotency/client_request.js";
import {
  newcomerAssigneeInvalid,
  newcomerFollowUpInvalid,
  newcomerFollowUpRequestConflict,
  newcomerNotFound,
  newcomerSubmissionConflict
} from "./newcomer-errors.js";
import type {
  NewcomerRepository,
  NewcomerStatus
} from "./newcomer.repository.js";
import {
  newcomerFollowUpAudits,
  newcomerSubmitAudit,
  newcomerUpdateAudit
} from "./newcomer_audit.js";
import {
  newcomerCreateRecord,
  newcomerFollowUpCreateRecord,
  newcomerSubmissionAsSent
} from "./newcomer_client_request.js";

type AssigneeDirectory = {
  userExists(adminUserId: string): Promise<boolean>;
};

export class NewcomerService {
  constructor(
    private readonly repository: NewcomerRepository,
    private readonly admins: AssigneeDirectory
  ) {}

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

  /** An admin's profile update, audited in its transaction. */
  async update(
    id: string,
    input: NewcomerUpdateRequest,
    actorAdminUserId: string | null
  ) {
    const assigneeId = input.assigneeAdminUserId;
    if (assigneeId && !(await this.admins.userExists(assigneeId))) {
      throw newcomerAssigneeInvalid(assigneeId);
    }
    const newcomer = await this.repository.update(id, input, (change) =>
      newcomerUpdateAudit(actorAdminUserId, change)
    );
    if (!newcomer) {
      throw newcomerNotFound(id);
    }
    return newcomer;
  }

  async listFollowUps(newcomerId: string) {
    await this.getById(newcomerId);
    return this.repository.listFollowUps(newcomerId);
  }

  /**
   * An admin's follow-up, audited in its transaction. A completed one moves
   * a newcomer nobody had contacted yet to contacted in the same
   * transaction, with an audit row of its own. Its clientRequestId, unique
   * for the newcomer, makes it idempotent as in create.
   */
  async createFollowUp(
    newcomerId: string,
    actor: { id: string; name: string } | null,
    input: NewcomerFollowUpCreateRequest
  ) {
    await this.getById(newcomerId);
    validateFollowUpLifecycle(newcomerId, input);
    const record = newcomerFollowUpCreateRecord(newcomerId, actor, input);
    const result = await this.repository.createFollowUp(
      record,
      (current) => statusAfterFollowUp(record.status, current),
      (attempt) => newcomerFollowUpAudits(record.authorAdminUserId, attempt)
    );
    if (!result) {
      throw newcomerNotFound(newcomerId);
    }
    return settleClientRequest(result, record.clientRequest, (earlier) =>
      newcomerFollowUpRequestConflict(newcomerId, earlier.id)
    );
  }
}

// Null keeps the current status.
function statusAfterFollowUp(
  followUpStatus: NewcomerFollowUpCreateRequest["status"],
  current: NewcomerStatus
): NewcomerStatus | null {
  return followUpStatus === "completed" &&
    (current === "new" || current === "assigned")
    ? "contacted"
    : null;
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
