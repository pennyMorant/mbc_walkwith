import type {
  BibleKnowledgeListQuery,
  BibleKnowledgeUpdateRequest,
  BibleKnowledgeUpsertRequest
} from "@mbc/api-contracts";

import {
  bibleKnowledgeAlreadyExists,
  bibleKnowledgeNotFound
} from "./bible-knowledge-errors.js";
import type {
  BibleKnowledgeKey,
  BibleKnowledgeRepository
} from "./bible-knowledge.repository.js";
import {
  bibleKnowledgeCreateAudit,
  bibleKnowledgeDeleteAudit,
  bibleKnowledgeUpdateAudit
} from "./bible_knowledge_audit.js";

/** Bible knowledge entities; each admin change is audited in its transaction. */
export class BibleKnowledgeService {
  constructor(private readonly repository: BibleKnowledgeRepository) {}

  list(query: BibleKnowledgeListQuery) {
    return this.repository.list(query);
  }

  async create(
    input: BibleKnowledgeUpsertRequest,
    actorAdminUserId: string | null
  ) {
    const entity = await this.repository.create(input, (created) =>
      bibleKnowledgeCreateAudit(actorAdminUserId, created)
    );
    if (!entity) {
      throw bibleKnowledgeAlreadyExists(errorKey(input));
    }
    return entity;
  }

  async update(
    key: BibleKnowledgeKey,
    input: BibleKnowledgeUpdateRequest,
    actorAdminUserId: string | null
  ) {
    const entity = await this.repository.update(key, input, (change) =>
      bibleKnowledgeUpdateAudit(actorAdminUserId, change)
    );
    if (!entity) {
      throw notFound(key);
    }
    return entity;
  }

  async delete(key: BibleKnowledgeKey, actorAdminUserId: string | null) {
    const deleted = await this.repository.delete(key, (entity) =>
      bibleKnowledgeDeleteAudit(actorAdminUserId, entity)
    );
    if (!deleted) {
      throw notFound(key);
    }
    return { deleted: true };
  }
}

function notFound(key: BibleKnowledgeKey) {
  return bibleKnowledgeNotFound(errorKey(key));
}

function errorKey({ id, locale, translationId }: BibleKnowledgeKey) {
  return { entityId: id, locale, translationId };
}
