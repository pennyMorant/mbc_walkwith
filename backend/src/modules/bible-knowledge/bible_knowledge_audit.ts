import type { BibleKnowledgeEntity } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";
import type { BibleKnowledgeUpdateAttempt } from "./bible-knowledge.repository.js";

// Bible knowledge is public reference text, so its audit rows hold the whole
// entity. Each is written in the transaction of the change it describes.

export function bibleKnowledgeCreateAudit(
  actorAdminUserId: string | null,
  entity: BibleKnowledgeEntity
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "bible_knowledge.create",
    resourceType: "bible_knowledge",
    resourceId: entity.id,
    afterJson: entity
  };
}

export function bibleKnowledgeUpdateAudit(
  actorAdminUserId: string | null,
  { before, after }: BibleKnowledgeUpdateAttempt
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "bible_knowledge.update",
    resourceType: "bible_knowledge",
    resourceId: after.id,
    beforeJson: before,
    afterJson: after
  };
}

export function bibleKnowledgeDeleteAudit(
  actorAdminUserId: string | null,
  deleted: BibleKnowledgeEntity
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "bible_knowledge.delete",
    resourceType: "bible_knowledge",
    resourceId: deleted.id,
    beforeJson: deleted
  };
}
