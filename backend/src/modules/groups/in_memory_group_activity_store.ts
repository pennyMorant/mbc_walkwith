import type {
  GroupAttendance,
  GroupMeeting,
  GroupMeetingListQuery,
  GroupMaterialAssignment,
  GroupMaterialAssignmentListQuery,
  GroupMaterialAssignmentUpdateRequest
} from "@mbc/api-contracts";

import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import { rememberEntries } from "../audit/deferred_audit_writer.js";
import { attendanceRoster, attendanceToSave } from "./group_attendance_roster.js";
import type { GroupMaterialCreateRecord } from "./group_client_request.js";

/**
 * Group materials and attendance for InMemoryGroupRepository, which runs the
 * changes with their audit row.
 */
export class InMemoryGroupActivityStore {
  readonly materialAssignments = new Map<
    string,
    GroupMaterialAssignment
  >();
  /** Each group's meetings, by date, as they were last saved. */
  private readonly meetings = new Map<
    string,
    GroupAttendance & { groupId: string }
  >();

  /** Remembers the group's activity; the returned rollback puts it back. */
  remember(groupId: string): () => void {
    const rollbacks = [
      rememberEntries(
        this.materialAssignments,
        (item) => item.groupId === groupId
      ),
      rememberEntries(this.meetings, (item) => item.groupId === groupId)
    ];
    return () => rollbacks.forEach((rollback) => rollback());
  }

  async listMaterialAssignments(
    groupId: string,
    query: GroupMaterialAssignmentListQuery
  ): Promise<ListPage<GroupMaterialAssignment>> {
    const assignments = [...this.materialAssignments.values()].filter((assignment) => {
      if (assignment.groupId !== groupId) {
        return false;
      }
      if (query.status && assignment.status !== query.status) {
        return false;
      }
      return !query.materialType || assignment.materialType === query.materialType;
    });
    return pageAfterListCursor(
      assignments,
      (assignment) => ({ at: assignment.updatedAt, id: assignment.id }),
      query
    );
  }

  createMaterialAssignment(
    id: string,
    groupId: string,
    input: GroupMaterialCreateRecord
  ): GroupMaterialAssignment {
    const { clientRequest: _, ...details } = input;
    const now = new Date().toISOString();
    const assignment: GroupMaterialAssignment = {
      id,
      groupId,
      ...details,
      createdAt: now,
      updatedAt: now
    };
    this.materialAssignments.set(id, assignment);
    return assignment;
  }

  async getMaterialAssignment(
    groupId: string,
    assignmentId: string
  ): Promise<GroupMaterialAssignment | null> {
    const assignment = this.materialAssignments.get(assignmentId);
    return assignment?.groupId === groupId ? assignment : null;
  }

  updateMaterialAssignment(
    groupId: string,
    assignmentId: string,
    input: GroupMaterialAssignmentUpdateRequest
  ): GroupMaterialAssignment | null {
    const existing = this.materialAssignments.get(assignmentId);
    if (!existing || existing.groupId !== groupId) {
      return null;
    }
    const updated: GroupMaterialAssignment = {
      ...existing,
      materialType: input.materialType ?? existing.materialType,
      materialId:
        input.materialId === undefined
          ? existing.materialId
          : input.materialId.trim(),
      title: input.title === undefined ? existing.title : input.title.trim(),
      status: input.status ?? existing.status,
      dueAt: input.dueAt === undefined ? existing.dueAt : (input.dueAt ?? null),
      updatedAt: new Date().toISOString()
    };
    this.materialAssignments.set(assignmentId, updated);
    return updated;
  }

  listMeetings(
    groupId: string,
    query: GroupMeetingListQuery
  ): ListPage<GroupMeeting> {
    const meetings = [...this.meetings.values()]
      .filter(
        (meeting) =>
          meeting.groupId === groupId &&
          (!query.cursor || meeting.date < query.cursor)
      )
      .sort((first, second) => second.date.localeCompare(first.date));
    const items = meetings.slice(0, query.limit).map(({ date, members }) => ({
      date,
      presentCount: members.filter((member) => member.present).length,
      memberCount: members.length
    }));
    return {
      items,
      nextCursor: meetings.length > query.limit ? items.at(-1)!.date : null
    };
  }

  /** `members` are the group's members now. */
  getAttendance(
    groupId: string,
    date: string,
    members: { userId: string; displayName: string }[]
  ): GroupAttendance {
    return attendanceRoster(date, this.savedMembers(groupId, date), members);
  }

  saveAttendance(
    groupId: string,
    date: string,
    presentUserIds: string[],
    members: { userId: string; displayName: string }[]
  ): GroupAttendance | { unknownUserId: string } {
    const saved = this.savedMembers(groupId, date);
    const result = attendanceToSave(
      attendanceRoster(date, saved, members),
      saved,
      presentUserIds
    );
    if ("unknownUserId" in result) {
      return result;
    }
    if (result.members.length > 0) {
      this.meetings.set(`${groupId}:${date}`, {
        groupId,
        date,
        saved: true,
        members: result.members
      });
    }
    return attendanceRoster(date, result.members, members);
  }

  private savedMembers(groupId: string, date: string) {
    return this.meetings.get(`${groupId}:${date}`)?.members ?? [];
  }
}
