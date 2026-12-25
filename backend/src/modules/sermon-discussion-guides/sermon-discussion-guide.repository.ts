import type {
  SermonDiscussionGuide,
  SermonDiscussionGuideCreateRequest,
  SermonDiscussionGuideListQuery,
  SermonDiscussionGuideUpdateRequest,
  SermonDiscussionResponse,
  SermonDiscussionResponseListQuery
} from "@mbc/api-contracts";

import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import type { SermonDiscussionResponseCreateRecord } from "./sermon_discussion_response_client_request.js";

export type SermonDiscussionViewer = {
  userType: "member" | "external";
  userId: string;
};

/** A new guide as it is stored: its text trimmed, no audience id as null. */
export type SermonDiscussionGuideDraft = Omit<
  SermonDiscussionGuideCreateRequest,
  "clientRequestId" | "audienceId"
> & { audienceId: string | null };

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
  // Returns the guide an earlier request with the client request's id
  // created, writing and auditing nothing; otherwise assertAllowed throws
  // the refusal when the guide may not be created.
  createGuide(
    draft: SermonDiscussionGuideDraft,
    clientRequest: ClientRequest,
    assertAllowed: () => void,
    audit: AuditLogBuilder<SermonDiscussionGuide>
  ): Promise<ClientRequestResult<SermonDiscussionGuide>>;
  updateGuide(
    id: string,
    input: SermonDiscussionGuideUpdateRequest,
    audit: AuditLogBuilder<SermonDiscussionGuide>
  ): Promise<SermonDiscussionGuide | null>;
  listResponses(
    query: SermonDiscussionResponseListQuery
  ): Promise<ListPage<SermonDiscussionResponse>>;
  // Returns the response the viewer's earlier submission with the same id
  // made, as it is now, with that submission's hash, and writes nothing.
  // Otherwise runs validate, which throws the refusal, on the guide as it is
  // locked while the response is saved. Null when there is no such guide.
  createResponse(
    response: SermonDiscussionResponseCreateRecord,
    validate: (guide: SermonDiscussionGuide) => void
  ): Promise<ClientRequestResult<SermonDiscussionResponse> | null>;
  /** Hides a response shared with the group; any other is not found. */
  hideResponse(
    id: string,
    audit: AuditLogBuilder<SermonDiscussionResponse>
  ): Promise<SermonDiscussionResponse | null>;
}
