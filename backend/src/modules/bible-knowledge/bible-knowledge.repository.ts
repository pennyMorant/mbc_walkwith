import type {
  BibleKnowledgeEntity,
  BibleKnowledgeListQuery,
  BibleKnowledgeUpdateRequest,
  BibleKnowledgeUpsertRequest
} from "@mbc/api-contracts";

import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";

export type BibleKnowledgeKey = {
  id: string;
  locale: string;
  translationId: string;
};

/** An entity before and after an update. */
export type BibleKnowledgeUpdateAttempt = {
  before: BibleKnowledgeEntity;
  after: BibleKnowledgeEntity;
};

/**
 * Every change records the row audit builds from its result in the change's
 * transaction; an unknown entity changes and audits nothing. The asset
 * import passes null: no admin acts in it, and it audits nothing.
 */
export interface BibleKnowledgeRepository {
  /** By name, then id. */
  list(query: BibleKnowledgeListQuery): Promise<ListPage<BibleKnowledgeEntity>>;
  getByKey(key: BibleKnowledgeKey): Promise<BibleKnowledgeEntity | null>;
  /** Null when the key is taken: that entity stays, and nothing is audited. */
  create(
    input: BibleKnowledgeUpsertRequest,
    audit: AuditLogBuilder<BibleKnowledgeEntity> | null
  ): Promise<BibleKnowledgeEntity | null>;
  update(
    key: BibleKnowledgeKey,
    input: BibleKnowledgeUpdateRequest,
    audit: AuditLogBuilder<BibleKnowledgeUpdateAttempt> | null
  ): Promise<BibleKnowledgeEntity | null>;
  /** Audits the entity as it was deleted, and tells whether there was one. */
  delete(
    key: BibleKnowledgeKey,
    audit: AuditLogBuilder<BibleKnowledgeEntity>
  ): Promise<boolean>;
}
