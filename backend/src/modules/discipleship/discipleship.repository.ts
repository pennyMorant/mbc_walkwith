import type {
  DiscipleshipAssignment,
  DiscipleshipAssignmentCreateRequest,
  DiscipleshipAssignmentListQuery,
  DiscipleshipJourney,
  DiscipleshipJourneyCreateRequest,
  DiscipleshipJourneyListQuery,
  DiscipleshipJourneyUpdateRequest,
  DiscipleshipStage,
  DiscipleshipStageCreateRequest,
  DiscipleshipTask,
  DiscipleshipTaskCreateRequest,
  DiscipleshipTaskProgress,
  DiscipleshipTaskProgressUpdateRequest
} from "@mbc/api-contracts";

import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";

/** Every change and its audit row commit in one transaction. */
export interface DiscipleshipRepository {
  listJourneys(
    query: DiscipleshipJourneyListQuery
  ): Promise<ListPage<DiscipleshipJourney>>;
  getJourneyById(id: string): Promise<DiscipleshipJourney | null>;
  createJourney(
    input: DiscipleshipJourneyCreateRequest,
    audit: AuditLogBuilder<DiscipleshipJourney>
  ): Promise<DiscipleshipJourney>;
  updateJourney(
    id: string,
    input: DiscipleshipJourneyUpdateRequest,
    audit: AuditLogBuilder<DiscipleshipJourney>
  ): Promise<DiscipleshipJourney | null>;
  createStage(
    journeyId: string,
    input: DiscipleshipStageCreateRequest,
    audit: AuditLogBuilder<DiscipleshipStage>
  ): Promise<DiscipleshipStage>;
  listStagesForJourney(journeyId: string): Promise<DiscipleshipStage[]>;
  getStageById(id: string): Promise<DiscipleshipStage | null>;
  createTask(
    journeyId: string,
    input: DiscipleshipTaskCreateRequest,
    audit: AuditLogBuilder<DiscipleshipTask>
  ): Promise<DiscipleshipTask>;
  listTasksForJourney(journeyId: string): Promise<DiscipleshipTask[]>;
  getTaskById(id: string): Promise<DiscipleshipTask | null>;
  listAssignments(
    query: DiscipleshipAssignmentListQuery
  ): Promise<ListPage<DiscipleshipAssignment>>;
  getAssignmentById(id: string): Promise<DiscipleshipAssignment | null>;
  /**
   * requireAssignable sees the journey as the transaction holds it and
   * throws to refuse, so a journey paused meanwhile gets no assignment.
   */
  createAssignment(
    input: DiscipleshipAssignmentCreateRequest,
    requireAssignable: (journey: DiscipleshipJourney | null) => void,
    audit: AuditLogBuilder<DiscipleshipAssignment>
  ): Promise<DiscipleshipAssignment>;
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
