import type {
  CourseEnrollment,
  CourseEnrollmentListQuery,
  CourseEnrollmentUpdateRequest
} from "@mbc/api-contracts";
import { and, desc, eq, or, sql } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb } from "../../shared/db/client.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import {
  courseEnrollments,
  courseLessons,
  courses
} from "../../shared/db/schema/courses.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type {
  CourseEnrollmentAttempt,
  CourseEnrollmentCreateInput,
  CourseEnrollmentStatusDecision,
  CourseEnrollmentUpdateDecision
} from "./course.repository.js";
import { courseEnrollmentFromRow } from "./postgres_course_mappers.js";
import { countCourseEnrolled, touchCourse } from "./postgres_course_queries.js";

export class PostgresCourseEnrollmentStore {
  constructor(private readonly db: AppDb) {}

  async list(
    courseId: string,
    query: CourseEnrollmentListQuery
  ): Promise<ListPage<CourseEnrollment>> {
    const filters = [
      eq(courseEnrollments.courseId, courseId),
      query.status ? eq(courseEnrollments.status, query.status) : undefined,
      query.query
        ? or(
            containsText(courseEnrollments.memberDisplayName, query.query),
            containsText(courseEnrollments.memberEmail, query.query),
            containsText(courseEnrollments.note, query.query)
          )
        : undefined,
      afterListCursor(
        courseEnrollments.updatedAt,
        courseEnrollments.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(courseEnrollments)
      .where(and(...filters))
      .orderBy(desc(courseEnrollments.updatedAt), desc(courseEnrollments.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      courseEnrollmentFromRow
    );
  }

  async getById(courseId: string, enrollmentId: string) {
    const [row] = await this.db
      .select()
      .from(courseEnrollments)
      .where(
        and(
          eq(courseEnrollments.courseId, courseId),
          eq(courseEnrollments.id, enrollmentId)
        )
      )
      .limit(1);
    return row ? courseEnrollmentFromRow(row) : null;
  }

  async getLatestForUser(courseId: string, userId: string) {
    const [row] = await this.db
      .select()
      .from(courseEnrollments)
      .where(
        and(
          eq(courseEnrollments.courseId, courseId),
          eq(courseEnrollments.userId, userId)
        )
      )
      .orderBy(desc(courseEnrollments.updatedAt))
      .limit(1);
    return row ? courseEnrollmentFromRow(row) : null;
  }

  async enroll(
    input: CourseEnrollmentCreateInput,
    decideStatus: CourseEnrollmentStatusDecision,
    audit: AuditLogBuilder<CourseEnrollmentAttempt>
  ): Promise<CourseEnrollmentAttempt | null> {
    return this.db.transaction(async (transaction) => {
      const audited = async (attempt: CourseEnrollmentAttempt) => {
        await new PostgresAuditRepository(transaction).record(audit(attempt));
        return attempt;
      };
      const [course] = await transaction
        .select({
          status: courses.status,
          visibility: courses.visibility,
          capacity: courses.capacity
        })
        .from(courses)
        .where(eq(courses.id, input.courseId))
        .for("update")
        .limit(1);
      if (!course) {
        return null;
      }
      const [existing] = await transaction
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.courseId, input.courseId),
            eq(courseEnrollments.userId, input.userId),
            or(
              eq(courseEnrollments.status, "submitted"),
              eq(courseEnrollments.status, "enrolled"),
              eq(courseEnrollments.status, "waitlisted")
            )
          )
        )
        .orderBy(desc(courseEnrollments.updatedAt))
        .limit(1);
      if (existing) {
        return audited({
          enrollment: courseEnrollmentFromRow(existing),
          created: false
        });
      }
      const status = decideStatus({
        status: course.status,
        visibility: course.visibility,
        capacity: course.capacity,
        enrolledCount: await countCourseEnrolled(transaction, input.courseId)
      });
      const [row] = await transaction
        .insert(courseEnrollments)
        .values({
          courseId: input.courseId,
          userId: input.userId,
          memberDisplayName: input.memberDisplayName,
          memberEmail: input.memberEmail,
          status,
          note: input.note?.trim() ?? "",
          updatedAt: new Date()
        })
        .returning();
      if (!row) {
        throw new Error("Failed to create course enrollment.");
      }
      await touchCourse(transaction, input.courseId);
      return audited({
        enrollment: courseEnrollmentFromRow(row),
        created: true
      });
    });
  }

  async update(
    courseId: string,
    enrollmentId: string,
    _input: CourseEnrollmentUpdateRequest,
    decide: CourseEnrollmentUpdateDecision,
    audit: AuditLogBuilder<CourseEnrollment>
  ): Promise<CourseEnrollment | null> {
    return this.db.transaction(async (transaction) => {
      const [course] = await transaction
        .select({ status: courses.status, capacity: courses.capacity })
        .from(courses)
        .where(eq(courses.id, courseId))
        .for("update")
        .limit(1);
      if (!course) {
        return null;
      }
      const [enrollment] = await transaction
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.courseId, courseId),
            eq(courseEnrollments.id, enrollmentId)
          )
        )
        .for("update")
        .limit(1);
      if (!enrollment) {
        return null;
      }
      const [lessonCountRow] = await transaction
        .select({ total: sql<number>`count(*)` })
        .from(courseLessons)
        .where(eq(courseLessons.courseId, courseId));
      const canonical = decide({
        courseStatus: course.status,
        capacity: course.capacity,
        enrolledCount: await countCourseEnrolled(transaction, courseId),
        lessonCount: Number(lessonCountRow?.total ?? 0),
        enrollment: courseEnrollmentFromRow(enrollment)
      });
      const [row] = await transaction
        .update(courseEnrollments)
        .set({
          status: canonical.status,
          completedLessonCount: canonical.completedLessonCount,
          updatedAt: new Date()
        })
        .where(eq(courseEnrollments.id, enrollmentId))
        .returning();
      if (!row) {
        return null;
      }
      await touchCourse(transaction, courseId);
      const updated = courseEnrollmentFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(updated));
      return updated;
    });
  }

  countEnrolled(courseId: string) {
    return countCourseEnrolled(this.db, courseId);
  }
}
