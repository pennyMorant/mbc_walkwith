import type {
  Course,
  CourseEnrollment,
  CourseLesson
} from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";
import type { CourseUpdateAttempt } from "./course.repository.js";

export function courseCreateAudit(
  actorAdminUserId: string | null,
  course: Course
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "course.create",
    resourceType: "course",
    resourceId: course.id,
    afterJson: courseSnapshot(course)
  };
}

export function courseUpdateAudit(
  actorAdminUserId: string | null,
  { before, after }: CourseUpdateAttempt
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "course.update",
    resourceType: "course",
    resourceId: after.id,
    beforeJson: courseSnapshot(before),
    afterJson: courseSnapshot(after)
  };
}

export function courseLessonAudit(
  action: "course.lesson.create" | "course.lesson.update",
  actorAdminUserId: string | null,
  lesson: CourseLesson
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action,
    resourceType: "course_lesson",
    resourceId: lesson.id,
    afterJson: {
      id: lesson.id,
      courseId: lesson.courseId,
      status: lesson.status,
      position: lesson.position
    }
  };
}

/** The audit row for an admin's change to an enrollment. */
export function courseEnrollmentUpdateAudit(
  actorAdminUserId: string | null,
  enrollment: CourseEnrollment
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "course.enrollment.update",
    resourceType: "course_enrollment",
    resourceId: enrollment.id,
    afterJson: enrollmentSnapshot(enrollment)
  };
}

/**
 * The audit row for a member's enrollment intent: the enrollment it created,
 * or the active one it repeated. The repository writes it in the
 * enrollment's transaction, so it commits with the enrollment.
 */
export function courseEnrollmentAudit(
  action: "course.enrollment.submit" | "course.enrollment.duplicate",
  memberId: string,
  enrollment: CourseEnrollment
): AuditLogInput {
  return {
    actorUserId: memberId,
    action,
    resourceType: "course_enrollment",
    resourceId: enrollment.id,
    // Whether there is a note, never its text.
    afterJson: {
      ...enrollmentSnapshot(enrollment),
      hasNote: enrollment.note.trim().length > 0
    }
  };
}

function courseSnapshot(course: Course) {
  return {
    id: course.id,
    status: course.status,
    visibility: course.visibility,
    capacity: course.capacity,
    enrolledCount: course.enrolledCount,
    lessonCount: course.lessonCount
  };
}

function enrollmentSnapshot(enrollment: CourseEnrollment) {
  return {
    id: enrollment.id,
    courseId: enrollment.courseId,
    userId: enrollment.userId,
    status: enrollment.status,
    completedLessonCount: enrollment.completedLessonCount
  };
}
