import type {
  MemberServingAssignmentListQuery,
  ServingAssignment,
  ServingAssignmentListQuery,
  ServingAssignmentUpdateRequest,
  ServingAssignmentUpsertRequest,
  ServingCheckInRecord,
  ServingRole,
  ServingTeam
} from "@mbc/api-contracts";

import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { ServingAssignmentWriteDecision } from "./serving.repository.js";
import {
  assignmentAnswerAfter,
  assignmentConflictIds,
  assignmentScheduleState
} from "./serving_schedule_rules.js";

/**
 * Assignments for InMemoryServingRepository, which runs create and update
 * with their audit row.
 */
export class InMemoryServingAssignmentStore {
  constructor(
    private readonly teams: Map<string, ServingTeam>,
    private readonly roles: Map<string, ServingRole>,
    private readonly assignments: Map<string, ServingAssignment>,
    private readonly checkIns: Map<string, ServingCheckInRecord>
  ) {}

  get(assignmentId: string): ServingAssignment | null {
    const assignment = this.assignments.get(assignmentId);
    return assignment ? this.withCurrentNames(assignment) : null;
  }

  // The team's and role's names as they are now, like the Postgres join.
  private withCurrentNames(assignment: ServingAssignment): ServingAssignment {
    return {
      ...assignment,
      teamName: this.teams.get(assignment.teamId)?.name ?? "",
      roleName: this.roles.get(assignment.roleId)?.name ?? ""
    };
  }

  list(query: ServingAssignmentListQuery): ListPage<ServingAssignment> {
    return schedulePage(this.filtered(query), query);
  }

  listForUser(
    userId: string,
    query: MemberServingAssignmentListQuery
  ): ListPage<ServingAssignment> {
    return schedulePage(
      this.filtered({ ...query, userId }).filter(
        (assignment) => assignment.status !== "cancelled"
      ),
      query
    );
  }

  private filtered(query: ServingAssignmentListQuery): ServingAssignment[] {
    const needle = query.query?.trim().toLowerCase();
    return [...this.assignments.values()]
      .map((assignment) => this.withCurrentNames(assignment))
      .filter((assignment) => {
        if (query.status && assignment.status !== query.status) {
          return false;
        }
        if (query.userId && assignment.userId !== query.userId) {
          return false;
        }
        return needle
          ? [
              assignment.title,
              assignment.teamName,
              assignment.roleName,
              assignment.memberDisplayName,
              assignment.memberEmail
            ]
              .join(" ")
              .toLowerCase()
              .includes(needle)
          : true;
      });
  }

  create(
    id: string,
    input: ServingAssignmentUpsertRequest,
    decide: ServingAssignmentWriteDecision
  ): ServingAssignment {
    const now = new Date().toISOString();
    const assignment = this.assignmentFromInput(id, input, now, now);
    decide(this.assignmentWriteContext(null, assignment));
    this.assignments.set(assignment.id, assignment);
    return assignment;
  }

  update(
    assignmentId: string,
    input: ServingAssignmentUpdateRequest,
    decide: ServingAssignmentWriteDecision
  ): ServingAssignment | null {
    const existing = this.assignments.get(assignmentId);
    if (!existing) {
      return null;
    }
    const answer = assignmentAnswerAfter(existing, input);
    const merged = {
      teamId: input.teamId ?? existing.teamId,
      roleId: input.roleId ?? existing.roleId,
      userId: input.userId ?? existing.userId,
      memberDisplayName:
        input.memberDisplayName ?? existing.memberDisplayName,
      memberEmail: input.memberEmail ?? existing.memberEmail,
      title: input.title ?? existing.title,
      startsAt: input.startsAt ?? existing.startsAt,
      endsAt: input.endsAt === undefined ? existing.endsAt : input.endsAt,
      location: input.location ?? existing.location,
      status: answer.status,
      note: input.note ?? existing.note
    };
    const updated: ServingAssignment = {
      ...this.assignmentFromInput(
        assignmentId,
        merged,
        existing.createdAt,
        new Date().toISOString()
      ),
      responseNote: answer.responseNote
    };
    decide(this.assignmentWriteContext(existing, updated));
    this.assignments.set(assignmentId, updated);
    if (answer.reassigned) {
      this.checkIns.delete(assignmentId);
    }
    return updated;
  }

  private assignmentWriteContext(
    current: ServingAssignment | null,
    next: ServingAssignment
  ) {
    const nextState = assignmentScheduleState(next);
    return {
      current: current ? assignmentScheduleState(current) : null,
      next: nextState,
      nextTeamId: next.teamId,
      nextRoleId: next.roleId,
      nextRoleTeamId: this.roles.get(next.roleId)?.teamId ?? null,
      conflictingAssignmentIds: assignmentConflictIds(
        [...this.assignments.values()],
        nextState,
        next.id
      )
    };
  }

  private assignmentFromInput(
    id: string,
    input: ServingAssignmentUpsertRequest,
    createdAt: string,
    updatedAt: string
  ): ServingAssignment {
    const team = this.teams.get(input.teamId);
    const role = this.roles.get(input.roleId);
    return {
      id,
      teamId: input.teamId,
      teamName: team?.name ?? "",
      roleId: input.roleId,
      roleName: role?.name ?? "",
      userId: input.userId,
      memberDisplayName: input.memberDisplayName.trim(),
      memberEmail: input.memberEmail.trim(),
      title: input.title.trim(),
      startsAt: input.startsAt,
      endsAt: input.endsAt ?? null,
      location: input.location?.trim() ?? "",
      status: input.status,
      note: input.note?.trim() ?? "",
      responseNote: "",
      createdAt,
      updatedAt
    };
  }
}

function schedulePage(
  assignments: ServingAssignment[],
  query: { limit: number; cursor?: string | undefined }
) {
  return pageAfterListCursor(
    assignments,
    (assignment) => ({ at: assignment.startsAt, id: assignment.id }),
    query,
    "oldest_first"
  );
}
