import type {
  SermonDiscussionGuide,
  SermonDiscussionResponse
} from "@mbc/api-contracts";

import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import type { SermonDiscussionResponseCreateRecord } from "./sermon_discussion_response_client_request.js";

export type SermonDiscussionViewer = {
  userType: "member" | "external";
  userId: string;
};

/** What a sermon's discussion asks, as it is stored. */
export type SermonDiscussionContent = Pick<
  SermonDiscussionGuide,
  "questions" | "actionSteps" | "prayerPrompts"
>;

export function hasDiscussion(content: SermonDiscussionContent) {
  return (
    content.questions.length > 0 ||
    content.actionSteps.length > 0 ||
    content.prayerPrompts.length > 0
  );
}

/** A sermon has one discussion at most; it shows wherever the sermon does. */
export interface SermonDiscussionGuideRepository {
  getBySermonId(sermonId: string): Promise<SermonDiscussionGuide | null>;
  getGuideById(id: string): Promise<SermonDiscussionGuide | null>;
  /**
   * Replaces the sermon's discussion with its audit row, while it still has
   * the expected revision (null: none was saved yet). Null when it has not.
   */
  save(
    sermonId: string,
    expectedRevision: number | null,
    content: SermonDiscussionContent,
    audit: AuditLogBuilder<SermonDiscussionGuide>
  ): Promise<SermonDiscussionGuide | null>;
  // Returns the response the viewer's earlier submission with the same id
  // made, as it is now, with that submission's hash, and writes nothing.
  // Otherwise runs validate, which throws the refusal, on the guide as it is
  // locked while the response is saved. Null when there is no such guide.
  createResponse(
    response: SermonDiscussionResponseCreateRecord,
    validate: (guide: SermonDiscussionGuide) => void
  ): Promise<ClientRequestResult<SermonDiscussionResponse> | null>;
}
