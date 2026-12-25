import type {
  Course,
  CourseEnrollment,
  CourseEnrollmentListQuery,
  CourseEnrollmentUpdateRequest,
  CourseLesson,
  CourseLessonUpdateRequest,
  CourseListQuery,
  CourseUpdateRequest
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import { InMemoryClientRequests } from "../../shared/idempotency/in_memory_client_requests.js";
import {
  mapListPage,
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type {
  CourseCreateRecord,
  CourseLessonCreateRecord
} from "./course_client_request.js";
import type {
  CourseEnrollmentAttempt,
  CourseEnrollmentCreateInput,
  CourseEnrollmentStatusDecision,
  CourseEnrollmentUpdateDecision,
  CourseLessonUpdateValidator,
  CourseRepository,
  CourseUpdateAttempt,
  CourseUpdateValidator
} from "./course.repository.js";
import { InMemoryCourseEnrollmentStore } from "./in_memory_course_enrollment_store.js";
import {
  inMemoryCourseLessonSeed,
  inMemoryCourseSeed
} from "./in_memory_course_seed.js";

export class InMemoryCourseRepository implements CourseRepository {
  private courses = new Map<string, Course>(
    inMemoryCourseSeed.map((course) => [course.id, course])
  );
  private lessons = new Map<string, CourseLesson>(
    inMemoryCourseLessonSeed.map((lesson) => [lesson.id, lesson])
  );
  private enrollments = new Map<string, CourseEnrollment>();
  private clientRequests = new InMemoryClientRequests();
  private readonly enrollmentStore = new InMemoryCourseEnrollmentStore(
    this.enrollments
  );

  constructor(private readonly audit: AuditLogWriter) {}

  async list(query: CourseListQuery): Promise<ListPage<Course>> {
    return pageAfterListCursor(this.filteredCourses(query), updatedKey, query);
  }

  async listForMember(
    query: CourseListQuery,
    userId: string
  ): Promise<ListPage<Course>> {
    const courses = this.filteredCourses(query, ["public", "members"]).filter(
      (course) => query.status || visibleCourseStatuses.has(course.status)
    );
    return mapListPage(
      pageAfterListCursor(courses, updatedKey, query),
      (course) => this.withMemberState(course, userId)
    );
  }

  async listForPublic(query: CourseListQuery): Promise<ListPage<Course>> {
    const courses = this.filteredCourses(query, ["public"]).filter(
      (course) => query.status || visibleCourseStatuses.has(course.status)
    );
    return pageAfterListCursor(courses, updatedKey, query);
  }

  async listMine(userId: string): Promise<Course[]> {
    const courseIds = new Set(
      [...this.enrollments.values()]
        .filter(
          (enrollment) =>
            enrollment.userId === userId && enrollment.status !== "cancelled"
        )
        .map((enrollment) => enrollment.courseId)
    );
    return [...courseIds]
      .map((courseId) => this.courses.get(courseId))
      .filter((course): course is Course => Boolean(course))
      .map((course) => this.withMemberState(course, userId));
  }

  async getById(id: string): Promise<Course | null> {
    return this.courses.get(id) ?? null;
  }

  async getByIdForMember(
    id: string,
    userId: string
  ): Promise<Course | null> {
    const course = this.courses.get(id);
    if (!course || !["public", "members"].includes(course.visibility)) {
      return null;
    }
    return this.withMemberState(course, userId);
  }

  async getByIdForPublic(id: string): Promise<Course | null> {
    const course = this.courses.get(id);
    return course?.visibility === "public" ? course : null;
  }

  async create(
    input: CourseCreateRecord,
    audit: AuditLogBuilder<Course>
  ): Promise<ClientRequestResult<Course>> {
    const { clientRequest, ...details } = input;
    const now = new Date().toISOString();
    const course: Course = {
      id: randomUUID(),
      ...details,
      enrolledCount: 0,
      lessonCount: 0,
      myEnrollmentStatus: null,
      myCompletedLessonCount: 0,
      createdAt: now,
      updatedAt: now,
      lessons: []
    };
    return this.clientRequests.createOnce(
      "course",
      clientRequest,
      this.courses,
      course.id,
      () =>
        this.auditedChange(course.id, audit, () => {
          this.courses.set(course.id, course);
          return course;
        })
    );
  }

  async update(
    id: string,
    input: CourseUpdateRequest,
    validate: CourseUpdateValidator,
    audit: AuditLogBuilder<CourseUpdateAttempt>
  ): Promise<Course | null> {
    const attempt = await this.auditedChange(id, audit, () =>
      this.updateNow(id, input, validate)
    );
    return attempt?.after ?? null;
  }

  private updateNow(
    id: string,
    input: CourseUpdateRequest,
    validate: CourseUpdateValidator
  ): CourseUpdateAttempt | null {
    const existing = this.courses.get(id);
    if (!existing) {
      return null;
    }
    const before = this.hydrateCourse(existing);
    validate({
      status: before.status,
      enrolledCount: before.enrolledCount
    });
    const updated: Course = {
      ...existing,
      title: input.title?.trim() ?? existing.title,
      description:
        input.description === undefined
          ? existing.description
          : input.description.trim(),
      teacherName:
        input.teacherName === undefined
          ? existing.teacherName
          : input.teacherName.trim(),
      location:
        input.location === undefined ? existing.location : input.location.trim(),
      scheduleText:
        input.scheduleText === undefined
          ? existing.scheduleText
          : input.scheduleText.trim(),
      visibility: input.visibility ?? existing.visibility,
      status: input.status ?? existing.status,
      capacity: input.capacity === undefined ? existing.capacity : input.capacity,
      updatedAt: new Date().toISOString()
    };
    const after = this.hydrateCourse(updated);
    this.courses.set(id, after);
    return { before, after };
  }

  async listLessons(courseId: string): Promise<CourseLesson[]> {
    return this.lessonsForCourse(courseId);
  }

  async createLesson(
    courseId: string,
    input: CourseLessonCreateRecord,
    audit: AuditLogBuilder<CourseLesson>
  ): Promise<ClientRequestResult<CourseLesson> | null> {
    if (!this.courses.has(courseId)) {
      return null;
    }
    const { clientRequest, ...details } = input;
    const now = new Date().toISOString();
    const lesson: CourseLesson = {
      id: randomUUID(),
      courseId,
      ...details,
      createdAt: now,
      updatedAt: now
    };
    return this.clientRequests.createOnce(
      `lesson:${courseId}`,
      clientRequest,
      this.lessons,
      lesson.id,
      () =>
        this.auditedChange(courseId, audit, () => {
          this.lessons.set(lesson.id, lesson);
          this.refreshCourse(courseId);
          return lesson;
        })
    );
  }

  async updateLesson(
    courseId: string,
    lessonId: string,
    input: CourseLessonUpdateRequest,
    validate: CourseLessonUpdateValidator,
    audit: AuditLogBuilder<CourseLesson>
  ): Promise<CourseLesson | null> {
    return this.auditedChange(courseId, audit, () =>
      this.updateLessonNow(courseId, lessonId, input, validate)
    );
  }

  private updateLessonNow(
    courseId: string,
    lessonId: string,
    input: CourseLessonUpdateRequest,
    validate: CourseLessonUpdateValidator
  ): CourseLesson | null {
    const existing = this.lessons.get(lessonId);
    if (!existing || existing.courseId !== courseId) {
      return null;
    }
    validate({ status: existing.status });
    const updated: CourseLesson = {
      ...existing,
      title: input.title?.trim() ?? existing.title,
      description:
        input.description === undefined
          ? existing.description
          : input.description.trim(),
      startsAt:
        input.startsAt === undefined ? existing.startsAt : input.startsAt,
      status: input.status ?? existing.status,
      position: input.position ?? existing.position,
      updatedAt: new Date().toISOString()
    };
    this.lessons.set(lessonId, updated);
    this.refreshCourse(courseId);
    return updated;
  }

  async listEnrollments(
    courseId: string,
    query: CourseEnrollmentListQuery
  ): Promise<ListPage<CourseEnrollment>> {
    return this.enrollmentStore.list(courseId, query);
  }

  async getEnrollmentById(
    courseId: string,
    enrollmentId: string
  ): Promise<CourseEnrollment | null> {
    return this.enrollmentStore.getById(courseId, enrollmentId);
  }

  async enroll(
    input: CourseEnrollmentCreateInput,
    decideStatus: CourseEnrollmentStatusDecision,
    audit: AuditLogBuilder<CourseEnrollmentAttempt>
  ): Promise<CourseEnrollmentAttempt | null> {
    return this.auditedChange(input.courseId, audit, () => {
      const course = this.courses.get(input.courseId);
      if (!course) {
        return null;
      }
      const attempt = this.enrollmentStore.enroll(course, input, decideStatus);
      if (attempt.created) {
        this.refreshCourse(input.courseId);
      }
      return attempt;
    });
  }

  async updateEnrollment(
    courseId: string,
    enrollmentId: string,
    _input: CourseEnrollmentUpdateRequest,
    decide: CourseEnrollmentUpdateDecision,
    audit: AuditLogBuilder<CourseEnrollment>
  ): Promise<CourseEnrollment | null> {
    return this.auditedChange(courseId, audit, () => {
      const course = this.courses.get(courseId);
      const updated = course
        ? this.enrollmentStore.update(
            course,
            enrollmentId,
            this.lessonsForCourse(courseId).length,
            decide
          )
        : null;
      if (updated) {
        this.refreshCourse(courseId);
      }
      return updated;
    });
  }

  async countEnrolled(courseId: string): Promise<number> {
    return this.enrollmentStore.countEnrolled(courseId);
  }

  // Like the Postgres transaction: the change's audit row is written only
  // once it succeeded, and a failed change or audit undoes the change.
  private auditedChange<T, R extends T | null>(
    courseId: string,
    audit: AuditLogBuilder<T>,
    change: () => R
  ): Promise<R> {
    const rollbacks = [
      rememberEntries(this.courses, (_, id) => id === courseId),
      rememberEntries(this.lessons, (item) => item.courseId === courseId),
      rememberEntries(this.enrollments, (item) => item.courseId === courseId)
    ];
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        const result = change();
        if (result) {
          await writer.record(audit(result));
        }
        return result;
      },
      () => rollbacks.forEach((rollback) => rollback())
    );
  }

  private filteredCourses(
    query: CourseListQuery,
    allowedVisibility?: string[]
  ) {
    const normalizedQuery = query.query?.trim().toLowerCase();
    return [...this.courses.values()]
      .map((course) => this.hydrateCourse(course))
      .filter((course) => {
        if (query.status && course.status !== query.status) {
          return false;
        }
        if (query.visibility && course.visibility !== query.visibility) {
          return false;
        }
        if (
          allowedVisibility &&
          !allowedVisibility.includes(course.visibility)
        ) {
          return false;
        }
        if (normalizedQuery) {
          return [
            course.title,
            course.description,
            course.teacherName,
            course.location
          ]
            .join(" ")
            .toLowerCase()
            .includes(normalizedQuery);
        }
        return true;
      });
  }

  private withMemberState(course: Course, userId: string): Course {
    const enrollment = [...this.enrollments.values()]
      .filter((item) => item.courseId === course.id && item.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    return {
      ...this.hydrateCourse(course),
      myEnrollmentStatus: enrollment?.status ?? null,
      myCompletedLessonCount: enrollment?.completedLessonCount ?? 0
    };
  }

  private hydrateCourse(course: Course): Course {
    const lessons = this.lessonsForCourse(course.id);
    return {
      ...course,
      enrolledCount: this.enrollmentStore.countEnrolled(course.id),
      lessonCount: lessons.length,
      lessons
    };
  }

  private lessonsForCourse(courseId: string) {
    return [...this.lessons.values()]
      .filter((lesson) => lesson.courseId === courseId)
      .sort(
        (a, b) =>
          a.position - b.position ||
          a.createdAt.localeCompare(b.createdAt) ||
          a.id.localeCompare(b.id)
      );
  }

  private refreshCourse(courseId: string) {
    const course = this.courses.get(courseId);
    if (course) {
      this.courses.set(courseId, {
        ...this.hydrateCourse(course),
        updatedAt: new Date().toISOString()
      });
    }
  }
}

const visibleCourseStatuses = new Set(["open", "in_progress"]);

function updatedKey(row: { id: string; updatedAt: string }) {
  return { at: row.updatedAt, id: row.id };
}
