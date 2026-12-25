import type {
  CourseLesson,
  CourseLessonUpdateRequest,
  CourseLessonUpsertRequest
} from "@mbc/api-contracts";
import { and, eq } from "drizzle-orm";

import type { AppDb } from "../../shared/db/client.js";
import { courseLessons } from "../../shared/db/schema/courses.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type { CourseLessonUpdateValidator } from "./course.repository.js";
import { courseLessonFromRow } from "./postgres_course_mappers.js";
import {
  lockCourse,
  selectCourseLessons,
  touchCourse
} from "./postgres_course_queries.js";

/** Lesson changes lock their course first, as every course change does. */
export class PostgresCourseLessonStore {
  constructor(private readonly db: AppDb) {}

  list(courseId: string): Promise<CourseLesson[]> {
    return selectCourseLessons(this.db, courseId);
  }

  async create(
    courseId: string,
    input: CourseLessonUpsertRequest,
    audit: AuditLogBuilder<CourseLesson>
  ): Promise<CourseLesson | null> {
    return this.db.transaction(async (transaction) => {
      if (!(await lockCourse(transaction, courseId))) {
        return null;
      }
      const [row] = await transaction
        .insert(courseLessons)
        .values({
          courseId,
          title: input.title.trim(),
          description: input.description?.trim() ?? "",
          startsAt: input.startsAt ? new Date(input.startsAt) : null,
          status: input.status,
          position: input.position,
          updatedAt: new Date()
        })
        .returning();
      if (!row) {
        throw new Error("Failed to create course lesson.");
      }
      await touchCourse(transaction, courseId);
      const lesson = courseLessonFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(lesson));
      return lesson;
    });
  }

  async update(
    courseId: string,
    lessonId: string,
    input: CourseLessonUpdateRequest,
    validate: CourseLessonUpdateValidator,
    audit: AuditLogBuilder<CourseLesson>
  ): Promise<CourseLesson | null> {
    return this.db.transaction(async (transaction) => {
      if (!(await lockCourse(transaction, courseId))) {
        return null;
      }
      const [existing] = await transaction
        .select()
        .from(courseLessons)
        .where(
          and(
            eq(courseLessons.courseId, courseId),
            eq(courseLessons.id, lessonId)
          )
        )
        .for("update")
        .limit(1);
      if (!existing) {
        return null;
      }
      validate({ status: existing.status });
      const [row] = await transaction
        .update(courseLessons)
        .set({
          title: input.title?.trim() ?? existing.title,
          description:
            input.description === undefined
              ? existing.description
              : input.description.trim(),
          startsAt:
            input.startsAt === undefined
              ? existing.startsAt
              : input.startsAt
                ? new Date(input.startsAt)
                : null,
          status: input.status ?? existing.status,
          position: input.position ?? existing.position,
          updatedAt: new Date()
        })
        .where(eq(courseLessons.id, lessonId))
        .returning();
      if (!row) {
        return null;
      }
      await touchCourse(transaction, courseId);
      const lesson = courseLessonFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(lesson));
      return lesson;
    });
  }
}
