import type {
  SermonDiscussionGuide,
  SermonDiscussionGuideCreateRequest,
  SermonDiscussionGuideListQuery,
  SermonDiscussionGuideUpdateRequest,
  SermonDiscussionResponse,
  SermonDiscussionResponseCreateRequest,
  SermonDiscussionResponseListQuery
} from "@mbc/api-contracts";

import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";

export type SermonDiscussionViewer = {
  userType: "member" | "external";
  userId: string;
};

export class SermonDiscussionPublicGuideConflictError extends Error {
  constructor(readonly sermonId: string) {
    super("A public discussion guide is already published for this sermon.");
    this.name = "SermonDiscussionPublicGuideConflictError";
  }
}

/**
 * createGuide, updateGuide and hideResponse record the row audit builds
 * from their result in the change's transaction; a change that finds
 * nothing to change audits nothing and gives null.
 */
export interface SermonDiscussionGuideRepository {
  listGuides(
    query: SermonDiscussionGuideListQuery
  ): Promise<ListPage<SermonDiscussionGuide>>;
  getGuideById(id: string): Promise<SermonDiscussionGuide | null>;
  getPublishedGuideBySermonId(
    sermonId: string
  ): Promise<SermonDiscussionGuide | null>;
  createGuide(
    input: SermonDiscussionGuideCreateRequest,
    audit: AuditLogBuilder<SermonDiscussionGuide>
  ): Promise<SermonDiscussionGuide>;
  updateGuide(
    id: string,
    input: SermonDiscussionGuideUpdateRequest,
    audit: AuditLogBuilder<SermonDiscussionGuide>
  ): Promise<SermonDiscussionGuide | null>;
  listResponses(
    query: SermonDiscussionResponseListQuery
  ): Promise<ListPage<SermonDiscussionResponse>>;
  // Runs validate, which throws the refusal, on the guide as it is locked
  // while the response is saved. Null when there is no such guide.
  createResponse(
    guideId: string,
    viewer: SermonDiscussionViewer,
    input: SermonDiscussionResponseCreateRequest,
    validate: (guide: SermonDiscussionGuide) => void
  ): Promise<SermonDiscussionResponse | null>;
  /** Hides a response shared with the group; any other is not found. */
  hideResponse(
    id: string,
    audit: AuditLogBuilder<SermonDiscussionResponse>
  ): Promise<SermonDiscussionResponse | null>;
}
