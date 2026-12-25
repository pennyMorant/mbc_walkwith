import { appError } from "../../shared/http/app-error.js";

export function bibleKnowledgeNotFound(input: {
  entityId: string;
  locale: string;
  translationId: string;
}) {
  return appError({
    code: "bible_knowledge_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Bible knowledge entity not found.",
    recoverable: true,
    retryable: false,
    evidence: input,
    nextAction: "refresh"
  });
}

/** A new entity whose id, locale and translation another one already has. */
export function bibleKnowledgeAlreadyExists(input: {
  entityId: string;
  locale: string;
  translationId: string;
}) {
  return appError({
    code: "bible_knowledge_already_exists",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message:
      "A Bible knowledge entity with this id already exists for this locale and translation.",
    recoverable: true,
    retryable: false,
    evidence: input,
    nextAction: "review_request"
  });
}
