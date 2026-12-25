import type {
  ReadingPlan,
  ReadingPlanAssignment,
  ReadingPlanAssignmentCreateRequest,
  ReadingPlanAssignmentListQuery,
  ReadingPlanAssignmentStatus,
  ReadingPlanCreateRequest,
  ReadingPlanDay,
  ReadingPlanDayProgress,
  ReadingPlanDayProgressUpdateRequest,
  ReadingPlanDayUpsertRequest,
  ReadingPlanListQuery,
  ReadingPlanMyAssignmentListQuery,
  ReadingPlanUpdateRequest,
  ReadingPlanUserType
} from "@mbc/api-contracts";

import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";

export type ReadingPlanViewer = {
  userType: ReadingPlanUserType;
  userId: string;
};

/**
 * A plan as a change to its structure finds it, locked: its days, and
 * whether anyone was ever assigned to it.
 */
export type ReadingPlanStructure = {
  plan: ReadingPlan;
  days: ReadingPlanDay[];
  hasAssignments: boolean;
};

/** Throws the refusal when the locked plan does not allow the change. */
export type ReadingPlanStructureValidator = (
  structure: ReadingPlanStructure
) => void;

/** A new plan as it is stored: its text trimmed. */
export type ReadingPlanDraft = Omit<ReadingPlanCreateRequest, "clientRequestId">;

export type ReadingPlanAssignmentPage = ListPage<ReadingPlanAssignment>;

export type ReadingPlanDayProgressWriteResult =
  | { kind: "updated"; progress: ReadingPlanDayProgress }
  | { kind: "closed" }
  | { kind: "missing" };

/**
 * createPlan, updatePlan, upsertDay and createAssignment record the row
 * audit builds from their result in the change's transaction. The last
 * three run validate there too, with the plan locked, so a plan is never
 * changed after its first assignment, nor assigned once it is closed. They
 * return null when the plan does not exist.
 */
export interface ReadingPlanRepository {
  listPlans(query: ReadingPlanListQuery): Promise<ListPage<ReadingPlan>>;
  getPlanById(id: string): Promise<ReadingPlan | null>;
  // Returns the plan an earlier request with the client request's id
  // created, writing and auditing nothing.
  createPlan(
    draft: ReadingPlanDraft,
    clientRequest: ClientRequest,
    audit: AuditLogBuilder<ReadingPlan>
  ): Promise<ClientRequestResult<ReadingPlan>>;
  updatePlan(
    id: string,
    input: ReadingPlanUpdateRequest,
    validate: ReadingPlanStructureValidator,
    audit: AuditLogBuilder<ReadingPlan>
  ): Promise<ReadingPlan | null>;
  listDays(planId: string): Promise<ReadingPlanDay[]>;
  getDayById(dayId: string): Promise<ReadingPlanDay | null>;
  upsertDay(
    planId: string,
    input: ReadingPlanDayUpsertRequest,
    validate: ReadingPlanStructureValidator,
    audit: AuditLogBuilder<ReadingPlanDay>
  ): Promise<ReadingPlanDay | null>;
  listAssignments(
    query: ReadingPlanAssignmentListQuery
  ): Promise<ReadingPlanAssignmentPage>;
  listAssignmentsForViewer(
    viewer: ReadingPlanViewer,
    query: ReadingPlanMyAssignmentListQuery
  ): Promise<ReadingPlanAssignmentPage>;
  getAssignmentById(id: string): Promise<ReadingPlanAssignment | null>;
  // Returns the user's open assignment to the plan when there is one,
  // writing and auditing nothing. A null audit (self-assign) audits nothing.
  createAssignment(
    input: ReadingPlanAssignmentCreateRequest,
    validate: (plan: ReadingPlan) => void,
    audit: AuditLogBuilder<ReadingPlanAssignment> | null
  ): Promise<ReadingPlanAssignment | null>;
  findOpenAssignmentForViewer(
    planId: string,
    viewer: ReadingPlanViewer
  ): Promise<ReadingPlanAssignment | null>;
  updateAssignmentStatus(
    assignmentId: string,
    expectedStatus: ReadingPlanAssignmentStatus,
    status: ReadingPlanAssignmentStatus
  ): Promise<ReadingPlanAssignment | null>;
  upsertDayProgress(
    assignmentId: string,
    dayId: string,
    input: ReadingPlanDayProgressUpdateRequest
  ): Promise<ReadingPlanDayProgressWriteResult>;
}
