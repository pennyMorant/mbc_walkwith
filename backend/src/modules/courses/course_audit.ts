import type { CourseEnrollment } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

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
      id: enrollment.id,
      courseId: enrollment.courseId,
      userId: enrollment.userId,
      status: enrollment.status,
      completedLessonCount: enrollment.completedLessonCount,
      hasNote: enrollment.note.trim().length > 0
    }
  };
}
