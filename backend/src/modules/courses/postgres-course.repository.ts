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
import { and, desc, eq, or } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type {
  AppDb,
  AppDbOrTransaction
} from "../../shared/db/client.js";
import { createForClientRequest } from "../../shared/db/client_request_create.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import {
  courseEnrollments,
  courses
} from "../../shared/db/schema/courses.js";
import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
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
import { PostgresCourseEnrollmentStore } from "./postgres_course_enrollment_store.js";
import { PostgresCourseLessonStore } from "./postgres_course_lesson_store.js";
import {
  countCourseEnrolled,
  selectCourseLessons
} from "./postgres_course_queries.js";

export class PostgresCourseRepository implements CourseRepository {
  private readonly enrollmentStore: PostgresCourseEnrollmentStore;
  private readonly lessonStore: PostgresCourseLessonStore;

  constructor(private readonly db: AppDb) {
    this.enrollmentStore = new PostgresCourseEnrollmentStore(db);
    this.lessonStore = new PostgresCourseLessonStore(db);
  }

  async list(query: CourseListQuery): Promise<ListPage<Course>> {
    return this.coursePage(await this.selectCourses(query));
  }

  async listForMember(
    query: CourseListQuery,
    userId: string
  ): Promise<ListPage<Course>> {
    const page = await this.coursePage(
      await this.selectCourses(query, ["public", "members"], true)
    );
    return {
      items: await Promise.all(
        page.items.map((course) => this.withMemberState(course, userId))
      ),
      nextCursor: page.nextCursor
    };
  }

  async listForPublic(query: CourseListQuery): Promise<ListPage<Course>> {
    return this.coursePage(await this.selectCourses(query, ["public"], true));
  }

  async listMine(userId: string): Promise<Course[]> {
    const rows = await this.db
      .select({ course: courses })
      .from(courseEnrollments)
      .innerJoin(courses, eq(courseEnrollments.courseId, courses.id))
      .where(
        and(
          eq(courseEnrollments.userId, userId),
          or(
            eq(courseEnrollments.status, "submitted"),
            eq(courseEnrollments.status, "enrolled"),
            eq(courseEnrollments.status, "waitlisted"),
            eq(courseEnrollments.status, "completed")
          )
        )
      )
      .orderBy(desc(courseEnrollments.updatedAt));
    const seen = new Set<string>();
    const uniqueRows = rows
      .map((row) => row.course)
      .filter((row) => {
        if (seen.has(row.id)) {
          return false;
        }
        seen.add(row.id);
        return true;
      });
    return Promise.all(
      uniqueRows.map(async (row) =>
        this.withMemberState(await courseFromRow(this.db, row), userId)
      )
    );
  }

  async getById(id: string): Promise<Course | null> {
    const [row] = await this.db
      .select()
      .from(courses)
      .where(eq(courses.id, id))
      .limit(1);
    return row ? courseFromRow(this.db, row) : null;
  }

  async getByIdForMember(
    id: string,
    userId: string
  ): Promise<Course | null> {
    const [row] = await this.db
      .select()
      .from(courses)
      .where(
        and(
          eq(courses.id, id),
          or(eq(courses.visibility, "public"), eq(courses.visibility, "members"))
        )
      )
      .limit(1);
    return row
      ? this.withMemberState(await courseFromRow(this.db, row), userId)
      : null;
  }

  async getByIdForPublic(id: string): Promise<Course | null> {
    const [row] = await this.db
      .select()
      .from(courses)
      .where(and(eq(courses.id, id), eq(courses.visibility, "public")))
      .limit(1);
    return row ? courseFromRow(this.db, row) : null;
  }

  async create(
    input: CourseCreateRecord,
    audit: AuditLogBuilder<Course>
  ): Promise<ClientRequestResult<Course>> {
    const { clientRequest, ...details } = input;
    return this.db.transaction((transaction) =>
      createForClientRequest(transaction, {
        table: courses,
        request: clientRequest,
        toRecord: (row) => courseFromRow(transaction, row),
        create: async (requestValues) => {
          const [row] = await transaction
            .insert(courses)
            .values({ ...details, ...requestValues, updatedAt: new Date() })
            .returning();
          if (!row) {
            throw new Error("Failed to create course.");
          }
          const course = await courseFromRow(transaction, row);
          await new PostgresAuditRepository(transaction).record(audit(course));
          return course;
        }
      })
    );
  }

  async update(
    id: string,
    input: CourseUpdateRequest,
    validate: CourseUpdateValidator,
    audit: AuditLogBuilder<CourseUpdateAttempt>
  ): Promise<Course | null> {
    return this.db.transaction(async (transaction) => {
      const [existing] = await transaction
        .select()
        .from(courses)
        .where(eq(courses.id, id))
        .for("update")
        .limit(1);
      if (!existing) {
        return null;
      }
      const before = await courseFromRow(transaction, existing);
      validate({
        status: before.status,
        enrolledCount: before.enrolledCount
      });
      const [row] = await transaction
        .update(courses)
        .set({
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
            input.location === undefined
              ? existing.location
              : input.location.trim(),
          scheduleText:
            input.scheduleText === undefined
              ? existing.scheduleText
              : input.scheduleText.trim(),
          visibility: input.visibility ?? existing.visibility,
          status: input.status ?? existing.status,
          capacity:
            input.capacity === undefined ? existing.capacity : input.capacity,
          updatedAt: new Date()
        })
        .where(eq(courses.id, id))
        .returning();
      if (!row) {
        return null;
      }
      const after = await courseFromRow(transaction, row);
      await new PostgresAuditRepository(transaction).record(
        audit({ before, after })
      );
      return after;
    });
  }

  async listLessons(courseId: string): Promise<CourseLesson[]> {
    return this.lessonStore.list(courseId);
  }

  async createLesson(
    courseId: string,
    input: CourseLessonCreateRecord,
    audit: AuditLogBuilder<CourseLesson>
  ): Promise<ClientRequestResult<CourseLesson> | null> {
    return this.lessonStore.create(courseId, input, audit);
  }

  async updateLesson(
    courseId: string,
    lessonId: string,
    input: CourseLessonUpdateRequest,
    validate: CourseLessonUpdateValidator,
    audit: AuditLogBuilder<CourseLesson>
  ): Promise<CourseLesson | null> {
    return this.lessonStore.update(courseId, lessonId, input, validate, audit);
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
    return this.enrollmentStore.enroll(input, decideStatus, audit);
  }

  async updateEnrollment(
    courseId: string,
    enrollmentId: string,
    input: CourseEnrollmentUpdateRequest,
    decide: CourseEnrollmentUpdateDecision,
    audit: AuditLogBuilder<CourseEnrollment>
  ): Promise<CourseEnrollment | null> {
    return this.enrollmentStore.update(
      courseId,
      enrollmentId,
      input,
      decide,
      audit
    );
  }

  async countEnrolled(courseId: string): Promise<number> {
    return this.enrollmentStore.countEnrolled(courseId);
  }

  private async selectCourses(
    query: CourseListQuery,
    allowedVisibility?: string[],
    visibleStatusesOnly = false
  ) {
    const filters = [
      query.status
        ? eq(courses.status, query.status)
        : visibleStatusesOnly
          ? or(eq(courses.status, "open"), eq(courses.status, "in_progress"))
          : undefined,
      query.visibility ? eq(courses.visibility, query.visibility) : undefined,
      allowedVisibility?.length === 1
        ? eq(courses.visibility, allowedVisibility[0] as "public")
        : allowedVisibility?.length === 2
          ? or(eq(courses.visibility, "public"), eq(courses.visibility, "members"))
          : undefined,
      query.query
        ? or(
            containsText(courses.title, query.query),
            containsText(courses.description, query.query),
            containsText(courses.teacherName, query.query),
            containsText(courses.location, query.query)
          )
        : undefined,
      afterListCursor(
        courses.updatedAt,
        courses.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(courses)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(courses.updatedAt), desc(courses.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      (row) => row
    );
  }

  private async coursePage(
    page: ListPage<typeof courses.$inferSelect>
  ): Promise<ListPage<Course>> {
    return {
      items: await Promise.all(
        page.items.map((row) => courseFromRow(this.db, row))
      ),
      nextCursor: page.nextCursor
    };
  }

  private async withMemberState(course: Course, userId: string) {
    const enrollment = await this.enrollmentStore.getLatestForUser(
      course.id,
      userId
    );
    return {
      ...course,
      myEnrollmentStatus: enrollment?.status ?? null,
      myCompletedLessonCount: enrollment?.completedLessonCount ?? 0
    };
  }
}

async function courseFromRow(
  db: AppDbOrTransaction,
  row: typeof courses.$inferSelect
): Promise<Course> {
  const lessons = await selectCourseLessons(db, row.id);
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    teacherName: row.teacherName,
    location: row.location,
    scheduleText: row.scheduleText,
    visibility: row.visibility,
    status: row.status,
    capacity: row.capacity,
    enrolledCount: await countCourseEnrolled(db, row.id),
    lessonCount: lessons.length,
    myEnrollmentStatus: null,
    myCompletedLessonCount: 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    lessons
  };
}
