import type { CourseLesson } from "@mbc/api-contracts";
import { and, asc, eq, sql } from "drizzle-orm";

import type {
  AppDbOrTransaction,
  AppTransaction
} from "../../shared/db/client.js";
import {
  courseEnrollments,
  courseLessons,
  courses
} from "../../shared/db/schema/courses.js";
import { courseLessonFromRow } from "./postgres_course_mappers.js";

export async function countCourseEnrolled(
  db: AppDbOrTransaction,
  courseId: string
): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`count(*)` })
    .from(courseEnrollments)
    .where(
      and(
        eq(courseEnrollments.courseId, courseId),
        eq(courseEnrollments.status, "enrolled")
      )
    );
  return Number(row?.total ?? 0);
}

export async function selectCourseLessons(
  db: AppDbOrTransaction,
  courseId: string
): Promise<CourseLesson[]> {
  const rows = await db
    .select()
    .from(courseLessons)
    .where(eq(courseLessons.courseId, courseId))
    .orderBy(
      asc(courseLessons.position),
      asc(courseLessons.createdAt),
      asc(courseLessons.id)
    );
  return rows.map(courseLessonFromRow);
}

/** Locks the course until the transaction ends; false when there is none. */
export async function lockCourse(
  transaction: AppTransaction,
  courseId: string
): Promise<boolean> {
  const [course] = await transaction
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.id, courseId))
    .for("update");
  return course !== undefined;
}

export async function touchCourse(
  transaction: AppTransaction,
  courseId: string
): Promise<void> {
  await transaction
    .update(courses)
    .set({ updatedAt: new Date() })
    .where(eq(courses.id, courseId));
}
