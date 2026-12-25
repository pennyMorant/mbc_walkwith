import type {
  Course,
  CourseEnrollment,
  CourseEnrollmentListQuery,
  CourseEnrollmentRequest,
  CourseEnrollmentStatus,
  CourseEnrollmentUpdateRequest,
  CourseLesson,
  CourseLessonUpdateRequest,
  CourseListQuery,
  CourseUpdateRequest
} from "@mbc/api-contracts";

import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import type {
  CourseCreateRecord,
  CourseLessonCreateRecord
} from "./course_client_request.js";

/**
 * Every change records the row audit builds from its result in the change's
 * transaction: the change and its audit commit or roll back together. A
 * create first looks, under a lock on its submission's id, for the record an
 * earlier submission with the id made (a lesson's in its course), and returns
 * that as it is now with that submission's hash, writing and auditing nothing.
 */
export interface CourseRepository {
  list(query: CourseListQuery): Promise<ListPage<Course>>;
  listForMember(query: CourseListQuery, userId: string): Promise<ListPage<Course>>;
  listForPublic(query: CourseListQuery): Promise<ListPage<Course>>;
  listMine(userId: string): Promise<Course[]>;
  getById(id: string): Promise<Course | null>;
  getByIdForMember(id: string, userId: string): Promise<Course | null>;
  getByIdForPublic(id: string): Promise<Course | null>;
  create(
    input: CourseCreateRecord,
    audit: AuditLogBuilder<Course>
  ): Promise<ClientRequestResult<Course>>;
  update(
    id: string,
    input: CourseUpdateRequest,
    validate: CourseUpdateValidator,
    audit: AuditLogBuilder<CourseUpdateAttempt>
  ): Promise<Course | null>;
  listLessons(courseId: string): Promise<CourseLesson[]>;
  // Null when there is no such course.
  createLesson(
    courseId: string,
    input: CourseLessonCreateRecord,
    audit: AuditLogBuilder<CourseLesson>
  ): Promise<ClientRequestResult<CourseLesson> | null>;
  updateLesson(
    courseId: string,
    lessonId: string,
    input: CourseLessonUpdateRequest,
    validate: CourseLessonUpdateValidator,
    audit: AuditLogBuilder<CourseLesson>
  ): Promise<CourseLesson | null>;
  listEnrollments(
    courseId: string,
    query: CourseEnrollmentListQuery
  ): Promise<ListPage<CourseEnrollment>>;
  getEnrollmentById(
    courseId: string,
    enrollmentId: string
  ): Promise<CourseEnrollment | null>;
  enroll(
    input: CourseEnrollmentCreateInput,
    decideStatus: CourseEnrollmentStatusDecision,
    audit: AuditLogBuilder<CourseEnrollmentAttempt>
  ): Promise<CourseEnrollmentAttempt | null>;
  updateEnrollment(
    courseId: string,
    enrollmentId: string,
    input: CourseEnrollmentUpdateRequest,
    decide: CourseEnrollmentUpdateDecision,
    audit: AuditLogBuilder<CourseEnrollment>
  ): Promise<CourseEnrollment | null>;
  countEnrolled(courseId: string): Promise<number>;
}

export type CourseEnrollmentCreateInput = CourseEnrollmentRequest & {
  courseId: string;
  userId: string;
  memberDisplayName: string;
  memberEmail: string;
};

export type CourseEnrollmentDecisionContext = {
  status: Course["status"];
  visibility: Course["visibility"];
  capacity: number | null;
  enrolledCount: number;
};

export type CourseEnrollmentStatusDecision = (
  context: CourseEnrollmentDecisionContext
) => CourseEnrollmentStatus;

export type CourseEnrollmentAttempt = {
  enrollment: CourseEnrollment;
  created: boolean;
};

export type CourseUpdateContext = {
  status: Course["status"];
  enrolledCount: number;
};

export type CourseUpdateValidator = (context: CourseUpdateContext) => void;

export type CourseUpdateAttempt = {
  before: Course;
  after: Course;
};

export type CourseLessonUpdateContext = {
  status: CourseLesson["status"];
};

export type CourseLessonUpdateValidator = (
  context: CourseLessonUpdateContext
) => void;

export type CourseEnrollmentUpdateContext = {
  courseStatus: Course["status"];
  capacity: number | null;
  enrolledCount: number;
  lessonCount: number;
  enrollment: CourseEnrollment;
};

export type CourseEnrollmentCanonicalUpdate = {
  status: CourseEnrollmentStatus;
  completedLessonCount: number;
};

export type CourseEnrollmentUpdateDecision = (
  context: CourseEnrollmentUpdateContext
) => CourseEnrollmentCanonicalUpdate;
