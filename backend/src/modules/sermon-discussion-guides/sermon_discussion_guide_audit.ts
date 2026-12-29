import type { SermonDiscussionGuide } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

/** One save of a sermon's discussion: ids and counts, never its text. */
export function sermonDiscussionGuideAudit(
  actorAdminUserId: string | null,
  guide: SermonDiscussionGuide
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "sermon_discussion_guide.save",
    resourceType: "sermon_discussion_guide",
    resourceId: guide.id,
    afterJson: {
      id: guide.id,
      sermonId: guide.sermonId,
      revision: guide.revision,
      questionCount: guide.questions.length,
      actionStepCount: guide.actionSteps.length,
      prayerPromptCount: guide.prayerPrompts.length
    }
  };
}
