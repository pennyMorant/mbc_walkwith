import type {
  SermonDiscussionGuide,
  SermonDiscussionGuideStatus,
  SermonDiscussionResponse
} from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

// Discussion guide audit rows, each written in the transaction of the change
// it describes: ids, states and counts, never the guide's text, its generated
// metadata, or what a user answered.

export function sermonDiscussionGuideCreateAudit(
  actorAdminUserId: string | null,
  guide: SermonDiscussionGuide
): AuditLogInput {
  return guideAudit(actorAdminUserId, "sermon_discussion_guide.create", guide);
}

/** An update, named by the status the admin asked for, if any. */
export function sermonDiscussionGuideUpdateAudit(
  actorAdminUserId: string | null,
  requestedStatus: SermonDiscussionGuideStatus | undefined,
  guide: SermonDiscussionGuide
): AuditLogInput {
  const action = {
    published: "sermon_discussion_guide.publish",
    archived: "sermon_discussion_guide.archive",
    review: "sermon_discussion_guide.review",
    draft: "sermon_discussion_guide.update"
  }[requestedStatus ?? "draft"];
  return guideAudit(actorAdminUserId, action, guide);
}

export function sermonDiscussionResponseHideAudit(
  actorAdminUserId: string | null,
  response: SermonDiscussionResponse
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "sermon_discussion_response.hide",
    resourceType: "sermon_discussion_response",
    resourceId: response.id,
    afterJson: {
      id: response.id,
      guideId: response.guideId,
      questionId: response.questionId,
      userType: response.userType,
      status: response.status,
      hasContent: response.content.trim().length > 0
    }
  };
}

function guideAudit(
  actorAdminUserId: string | null,
  action: string,
  guide: SermonDiscussionGuide
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action,
    resourceType: "sermon_discussion_guide",
    resourceId: guide.id,
    afterJson: {
      id: guide.id,
      sermonId: guide.sermonId,
      status: guide.status,
      audienceType: guide.audienceType,
      questionCount: guide.questions.length,
      actionStepCount: guide.actionSteps.length,
      hasGeneratedMetadata: Object.keys(guide.generatedMetadata).length > 0
    }
  };
}
