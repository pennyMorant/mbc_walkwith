import type {
  DiscipleshipAssignment,
  DiscipleshipAssignmentListQuery,
  DiscipleshipJourney,
  DiscipleshipJourneyListQuery,
  DiscipleshipJourneyUpdateRequest,
  DiscipleshipStage,
  DiscipleshipTask,
  DiscipleshipTaskProgress,
  DiscipleshipTaskProgressUpdateRequest
} from "@mbc/api-contracts";

import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import type {
  AssignmentCreateRecord,
  JourneyCreateRecord,
  StageCreateRecord,
  TaskCreateRecord
} from "./discipleship_client_request.js";

/**
 * Every change and its audit row commit in one transaction. A create first
 * looks, under a lock on its submission's id, for the record an earlier
 * submission with the id made (a stage's or task's in its journey), and
 * returns that as it is now with that submission's hash, checking, writing
 * and auditing nothing.
 */
export interface DiscipleshipRepository {
  listJourneys(
    query: DiscipleshipJourneyListQuery
  ): Promise<ListPage<DiscipleshipJourney>>;
  getJourneyById(id: string): Promise<DiscipleshipJourney | null>;
  createJourney(
    input: JourneyCreateRecord,
    audit: AuditLogBuilder<DiscipleshipJourney>
  ): Promise<ClientRequestResult<DiscipleshipJourney>>;
  updateJourney(
    id: string,
    input: DiscipleshipJourneyUpdateRequest,
    audit: AuditLogBuilder<DiscipleshipJourney>
  ): Promise<DiscipleshipJourney | null>;
  createStage(
    journeyId: string,
    input: StageCreateRecord,
    audit: AuditLogBuilder<DiscipleshipStage>
  ): Promise<ClientRequestResult<DiscipleshipStage>>;
  listStagesForJourney(journeyId: string): Promise<DiscipleshipStage[]>;
  getStageById(id: string): Promise<DiscipleshipStage | null>;
  /** requireAllowed throws to refuse a new task; a retry is not asked. */
  createTask(
    journeyId: string,
    input: TaskCreateRecord,
    requireAllowed: () => void,
    audit: AuditLogBuilder<DiscipleshipTask>
  ): Promise<ClientRequestResult<DiscipleshipTask>>;
  listTasksForJourney(journeyId: string): Promise<DiscipleshipTask[]>;
  getTaskById(id: string): Promise<DiscipleshipTask | null>;
  listAssignments(
    query: DiscipleshipAssignmentListQuery
  ): Promise<ListPage<DiscipleshipAssignment>>;
  getAssignmentById(id: string): Promise<DiscipleshipAssignment | null>;
  /**
   * requireAssignable sees the journey as the transaction holds it and
   * throws to refuse, so a journey paused meanwhile gets no assignment. A
   * retry is not asked.
   */
  createAssignment(
    input: AssignmentCreateRecord,
    requireAssignable: (journey: DiscipleshipJourney | null) => void,
    audit: AuditLogBuilder<DiscipleshipAssignment>
  ): Promise<ClientRequestResult<DiscipleshipAssignment>>;
  /**
   * Saves the progress and the assignment status it leads to together.
   * Null when the assignment is gone.
   */
  upsertTaskProgress(
    assignmentId: string,
    taskId: string,
    input: DiscipleshipTaskProgressUpdateRequest,
    audit: AuditLogBuilder<DiscipleshipTaskProgress>
  ): Promise<DiscipleshipTaskProgress | null>;
}
