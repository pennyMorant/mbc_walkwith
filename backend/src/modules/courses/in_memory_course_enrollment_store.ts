import type {
  Course,
  CourseEnrollment,
  CourseEnrollmentListQuery
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type {
  CourseEnrollmentAttempt,
  CourseEnrollmentCreateInput,
  CourseEnrollmentStatusDecision,
  CourseEnrollmentUpdateDecision
} from "./course.repository.js";

/**
 * Course enrollments for InMemoryCourseRepository, which runs enroll and
 * update with their audit row.
 */
export class InMemoryCourseEnrollmentStore {
  constructor(private readonly enrollments: Map<string, CourseEnrollment>) {}

  list(
    courseId: string,
    query: CourseEnrollmentListQuery
  ): ListPage<CourseEnrollment> {
    const normalizedQuery = query.query?.trim().toLowerCase();
    const enrollments = [...this.enrollments.values()].filter((enrollment) => {
      if (enrollment.courseId !== courseId) {
        return false;
      }
      if (query.status && enrollment.status !== query.status) {
        return false;
      }
      if (normalizedQuery) {
        return [
          enrollment.memberDisplayName,
          enrollment.memberEmail,
          enrollment.note
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery);
      }
      return true;
    });
    return pageAfterListCursor(
      enrollments,
      (enrollment) => ({ at: enrollment.updatedAt, id: enrollment.id }),
      query
    );
  }

  getById(courseId: string, enrollmentId: string): CourseEnrollment | null {
    const enrollment = this.enrollments.get(enrollmentId);
    return enrollment?.courseId === courseId ? enrollment : null;
  }

  countEnrolled(courseId: string): number {
    return [...this.enrollments.values()].filter(
      (enrollment) =>
        enrollment.courseId === courseId && enrollment.status === "enrolled"
    ).length;
  }

  enroll(
    course: Course,
    input: CourseEnrollmentCreateInput,
    decideStatus: CourseEnrollmentStatusDecision
  ): CourseEnrollmentAttempt {
    const existing = [...this.enrollments.values()].find(
      (enrollment) =>
        enrollment.courseId === course.id &&
        enrollment.userId === input.userId &&
        activeEnrollmentStatuses.has(enrollment.status)
    );
    if (existing) {
      return { enrollment: existing, created: false };
    }
    const status = decideStatus({
      status: course.status,
      visibility: course.visibility,
      capacity: course.capacity,
      enrolledCount: this.countEnrolled(course.id)
    });
    const now = new Date().toISOString();
    const enrollment: CourseEnrollment = {
      id: randomUUID(),
      courseId: course.id,
      userId: input.userId,
      memberDisplayName: input.memberDisplayName,
      memberEmail: input.memberEmail,
      status,
      note: input.note ?? "",
      completedLessonCount: 0,
      createdAt: now,
      updatedAt: now
    };
    this.enrollments.set(enrollment.id, enrollment);
    return { enrollment, created: true };
  }

  update(
    course: Course,
    enrollmentId: string,
    lessonCount: number,
    decide: CourseEnrollmentUpdateDecision
  ): CourseEnrollment | null {
    const existing = this.getById(course.id, enrollmentId);
    if (!existing) {
      return null;
    }
    const canonical = decide({
      courseStatus: course.status,
      capacity: course.capacity,
      enrolledCount: this.countEnrolled(course.id),
      lessonCount,
      enrollment: existing
    });
    const updated: CourseEnrollment = {
      ...existing,
      status: canonical.status,
      completedLessonCount: canonical.completedLessonCount,
      updatedAt: new Date().toISOString()
    };
    this.enrollments.set(enrollmentId, updated);
    return updated;
  }
}

const activeEnrollmentStatuses = new Set(["submitted", "enrolled", "waitlisted"]);
