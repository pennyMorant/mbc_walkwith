import type {
  SermonDiscussionResponse,
  SermonDiscussionResponseCreateRequest
} from "@mbc/api-contracts";

import {
  keyedCreate,
  type KeyedCreate
} from "../../shared/idempotency/keyed_create.js";
import type { SermonDiscussionViewer } from "./sermon-discussion-guide.repository.js";

/**
 * A new response as it is stored: its text trimmed, no question as null,
 * and the submission's id with its hash.
 */
export type SermonDiscussionResponseCreateRecord = KeyedCreate<{
  guideId: string;
  questionId: string | null;
  status: SermonDiscussionResponseCreateRequest["status"];
  content: string;
}> & { viewer: SermonDiscussionViewer };

/**
 * The response a viewer sends, with its submission id and the hash of what
 * it asks for, the guide included. The viewer is not in the hash: the id is
 * unique for each of them.
 */
export function sermonDiscussionResponseCreateRecord(
  guideId: string,
  viewer: SermonDiscussionViewer,
  input: SermonDiscussionResponseCreateRequest
): SermonDiscussionResponseCreateRecord {
  const requested = keyedCreate(input.clientRequestId, {
    guideId,
    questionId: input.questionId ?? null,
    status: input.status,
    content: input.content.trim()
  });
  return { ...requested, viewer };
}

/**
 * The answer the first submission got, for a retry of it: what it sent,
 * with the id and time of the response it made, not how staff changed it
 * since.
 */
export function sermonDiscussionResponseAsSubmitted(
  earlier: SermonDiscussionResponse,
  record: SermonDiscussionResponseCreateRecord
): SermonDiscussionResponse {
  return {
    ...earlier,
    status: record.status,
    content: record.content,
    updatedAt: earlier.createdAt
  };
}
