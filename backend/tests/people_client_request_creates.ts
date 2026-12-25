import {
  courseCreateRequestSchema,
  courseLessonCreateRequestSchema,
  discipleshipAssignmentCreateRequestSchema,
  discipleshipJourneyCreateRequestSchema,
  discipleshipStageCreateRequestSchema,
  discipleshipTaskCreateRequestSchema,
  groupMaterialAssignmentCreateRequestSchema,
  ministryGroupCreateRequestSchema,
  newcomerFollowUpCreateRequestSchema,
  servingAdminAssignmentCreateRequestSchema,
  servingAvailabilityUpsertRequestSchema,
  servingRoleCreateRequestSchema,
  servingTeamCreateRequestSchema
} from "@mbc/api-contracts";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";

import type { CourseService } from "../src/modules/courses/course.service.js";
import type { DiscipleshipService } from "../src/modules/discipleship/discipleship.service.js";
import type { GroupService } from "../src/modules/groups/group.service.js";
import type { NewcomerService } from "../src/modules/newcomers/newcomer.service.js";
import type { ServingService } from "../src/modules/serving/serving.service.js";
import { courseLessons, courses } from "../src/shared/db/schema/courses.js";
import {
  discipleshipAssignments,
  discipleshipJourneys,
  discipleshipStages,
  discipleshipTasks
} from "../src/shared/db/schema/discipleship.js";
import {
  groupMaterialAssignments,
  ministryGroups
} from "../src/shared/db/schema/groups.js";
import { newcomerFollowUps } from "../src/shared/db/schema/newcomers.js";
import {
  servingAssignments,
  servingAvailabilityRecords,
  servingRoles,
  servingTeams
} from "../src/shared/db/schema/serving.js";

export type Json = Record<string, unknown>;

/** The records the creates below belong to or name. */
export type Parents = {
  memberId: string;
  courseId: string;
  journeyId: string;
  groupId: string;
  newcomerId: string;
  teamId: string;
  roleId: string;
};

export type PeopleServices = {
  courses: CourseService;
  discipleship: DiscipleshipService;
  groups: GroupService;
  newcomers: NewcomerService;
  serving: ServingService;
};

export type PeopleCreate = {
  what: string;
  action: string;
  resourceType: string;
  /** Under /v1/admin, both the create and the list of what it creates. */
  path: (parents: Parents) => string;
  /** The number tells records of one kind apart that must not overlap. */
  request: (parents: Parents, number: number) => Json;
  /** The same request spelled another way. */
  respelled?: Json;
  /** Asks for something else. */
  change: Json;
  evidence: (id: string, parents: Parents) => Json;
  table: PgTable & { id: PgColumn; clientRequestId: PgColumn };
  submit: (
    services: PeopleServices,
    parents: Parents,
    request: Json
  ) => Promise<{ id: string }>;
};

const actorId = null;

/** Every admin create of this area that a clientRequestId makes safe to retry. */
export const peopleCreates: PeopleCreate[] = [
  {
    what: "a course",
    action: "course.create",
    resourceType: "course",
    path: () => "courses",
    request: (_, number) => ({ title: `Course ${number}`, status: "draft" }),
    respelled: { title: " Course 1 ", description: "", capacity: null },
    change: { capacity: 12 },
    evidence: (courseId) => ({ courseId }),
    table: courses,
    submit: (services, _, request) =>
      services.courses.create(courseCreateRequestSchema.parse(request), actorId)
  },
  {
    what: "a course lesson",
    action: "course.lesson.create",
    resourceType: "course_lesson",
    path: ({ courseId }) => `courses/${courseId}/lessons`,
    request: (_, number) => ({
      title: `Lesson ${number}`,
      startsAt: "2032-01-04T18:00:00.000Z",
      position: number
    }),
    respelled: { startsAt: "2032-01-04T18:00:00Z", status: "scheduled" },
    change: { startsAt: null },
    evidence: (lessonId, { courseId }) => ({ courseId, lessonId }),
    table: courseLessons,
    submit: (services, { courseId }, request) =>
      services.courses.createLesson(
        courseId,
        courseLessonCreateRequestSchema.parse(request),
        actorId
      )
  },
  {
    what: "a discipleship journey",
    action: "discipleship.journey.create",
    resourceType: "discipleship_journey",
    path: () => "discipleship/journeys",
    request: (_, number) => ({ title: `Journey ${number}`, status: "draft" }),
    respelled: { title: " Journey 1 ", description: " " },
    change: { status: "active" },
    evidence: (journeyId) => ({ journeyId }),
    table: discipleshipJourneys,
    submit: (services, _, request) =>
      services.discipleship.createJourney(
        discipleshipJourneyCreateRequestSchema.parse(request),
        actorId
      )
  },
  {
    what: "a discipleship stage",
    action: "discipleship.stage.create",
    resourceType: "discipleship_stage",
    path: ({ journeyId }) => `discipleship/journeys/${journeyId}/stages`,
    request: (_, number) => ({ title: `Stage ${number}`, position: number }),
    respelled: { title: " Stage 1 ", description: "" },
    change: { position: 9 },
    evidence: (stageId, { journeyId }) => ({ journeyId, stageId }),
    table: discipleshipStages,
    submit: (services, { journeyId }, request) =>
      services.discipleship.createStage(
        journeyId,
        discipleshipStageCreateRequestSchema.parse(request),
        actorId
      )
  },
  {
    what: "a discipleship task",
    action: "discipleship.task.create",
    resourceType: "discipleship_task",
    path: ({ journeyId }) => `discipleship/journeys/${journeyId}/tasks`,
    request: (_, number) => ({
      title: `Task ${number}`,
      referenceType: "manual_review"
    }),
    respelled: { stageId: null, referenceId: "", required: true },
    change: { required: false },
    evidence: (taskId, { journeyId }) => ({ journeyId, taskId }),
    table: discipleshipTasks,
    submit: (services, { journeyId }, request) =>
      services.discipleship.createTask(
        journeyId,
        discipleshipTaskCreateRequestSchema.parse(request),
        actorId
      )
  },
  {
    what: "a discipleship assignment",
    action: "discipleship.assignment.create",
    resourceType: "discipleship_assignment",
    path: () => "discipleship/assignments",
    request: ({ journeyId, memberId }, number) => ({
      journeyId,
      userId: memberId,
      sourceType: "member",
      assigneeName: `Leader ${number}`
    }),
    respelled: { sourceId: null, assigneeName: " Leader 1 " },
    change: { assigneeName: "Another leader" },
    evidence: (assignmentId) => ({ assignmentId }),
    table: discipleshipAssignments,
    submit: (services, _, request) =>
      services.discipleship.createAssignment(
        discipleshipAssignmentCreateRequestSchema.parse(request),
        actorId
      )
  },
  {
    what: "a group",
    action: "group.create",
    resourceType: "group",
    path: () => "groups",
    request: (_, number) => ({ name: `Group ${number}`, status: "draft" }),
    respelled: { name: " Group 1 ", capacity: null },
    change: { location: "Another room" },
    evidence: (groupId) => ({ groupId }),
    table: ministryGroups,
    submit: (services, _, request) =>
      services.groups.create(
        ministryGroupCreateRequestSchema.parse(request),
        actorId
      )
  },
  {
    what: "a group material",
    action: "group.material.assign",
    resourceType: "group_material_assignment",
    path: ({ groupId }) => `groups/${groupId}/materials`,
    request: (_, number) => ({
      materialType: "manual",
      materialId: "synthetic-material",
      title: `Material ${number}`,
      dueAt: "2032-01-04T18:00:00.000Z"
    }),
    respelled: { dueAt: "2032-01-04T18:00:00Z", status: "assigned" },
    change: { dueAt: null },
    evidence: (assignmentId, { groupId }) => ({ groupId, assignmentId }),
    table: groupMaterialAssignments,
    submit: (services, { groupId }, request) =>
      services.groups.createMaterialAssignment(
        groupId,
        groupMaterialAssignmentCreateRequestSchema.parse(request),
        actorId
      )
  },
  {
    what: "a newcomer follow-up",
    action: "newcomer.follow_up.create",
    resourceType: "newcomer_follow_up",
    path: ({ newcomerId }) => `newcomers/${newcomerId}/follow-ups`,
    request: (_, number) => ({ note: `Called ${number}`, status: "completed" }),
    respelled: { note: " Called 1 ", plannedAt: null },
    change: { completedAt: "2026-07-05T18:00:00.000Z" },
    evidence: (followUpId, { newcomerId }) => ({ newcomerId, followUpId }),
    table: newcomerFollowUps,
    submit: (services, { newcomerId }, request) =>
      services.newcomers.createFollowUp(
        newcomerId,
        null,
        newcomerFollowUpCreateRequestSchema.parse(request)
      )
  },
  {
    what: "a serving team",
    action: "serving.team.create",
    resourceType: "serving_team",
    path: () => "serving/teams",
    request: (_, number) => ({ name: `Team ${number}` }),
    respelled: { name: " Team 1 ", description: "", status: "active" },
    change: { status: "paused" },
    evidence: (teamId) => ({ teamId }),
    table: servingTeams,
    submit: (services, _, request) =>
      services.serving.createTeam(
        servingTeamCreateRequestSchema.parse(request),
        actorId
      )
  },
  {
    what: "a serving role",
    action: "serving.role.create",
    resourceType: "serving_role",
    path: () => "serving/roles",
    request: ({ teamId }, number) => ({ teamId, name: `Role ${number}` }),
    respelled: { name: " Role 1 ", description: "", status: "active" },
    change: { description: "Another role" },
    evidence: (roleId) => ({ roleId }),
    table: servingRoles,
    submit: (services, _, request) =>
      services.serving.createRole(
        servingRoleCreateRequestSchema.parse(request),
        actorId
      )
  },
  {
    what: "a serving assignment",
    action: "serving.assignment.create",
    resourceType: "serving_assignment",
    path: () => "serving/assignments",
    request: ({ teamId, roleId, memberId }, number) => ({
      teamId,
      roleId,
      userId: memberId,
      title: "Synthetic assignment",
      startsAt: `2032-02-0${number}T09:00:00.000Z`,
      endsAt: `2032-02-0${number}T11:00:00.000Z`
    }),
    respelled: { startsAt: "2032-02-01T09:00:00Z", note: " ", location: "" },
    change: { note: "Another note" },
    evidence: (assignmentId) => ({ assignmentId }),
    table: servingAssignments,
    submit: (services, _, request) =>
      services.serving.createAssignment(
        servingAdminAssignmentCreateRequestSchema.parse(request),
        actorId
      )
  },
  {
    what: "a serving availability record",
    action: "serving.availability.create",
    resourceType: "serving_availability",
    path: () => "serving/availability",
    request: ({ memberId }, number) => ({
      userId: memberId,
      startsAt: `2032-03-0${number}T09:00:00.000Z`,
      endsAt: `2032-03-0${number}T11:00:00.000Z`,
      status: "available",
      note: "Synthetic note"
    }),
    respelled: { startsAt: "2032-03-01T09:00:00Z", note: " Synthetic note " },
    change: { status: "unavailable" },
    evidence: (recordId) => ({ recordId }),
    table: servingAvailabilityRecords,
    submit: (services, { memberId }, request) =>
      services.serving.createAvailability(
        memberId,
        servingAvailabilityUpsertRequestSchema.parse(request),
        memberId
      )
  }
];
