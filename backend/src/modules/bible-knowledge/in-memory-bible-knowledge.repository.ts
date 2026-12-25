import type {
  BibleKnowledgeEntity,
  BibleKnowledgeListQuery,
  BibleKnowledgeUpdateRequest,
  BibleKnowledgeUpsertRequest
} from "@mbc/api-contracts";

import type { ListPage } from "../../shared/pagination/list_cursor.js";
import { pageAfterTextListCursor } from "../../shared/pagination/text_list_cursor.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type {
  BibleKnowledgeKey,
  BibleKnowledgeRepository,
  BibleKnowledgeUpdateAttempt
} from "./bible-knowledge.repository.js";

export class InMemoryBibleKnowledgeRepository
  implements BibleKnowledgeRepository
{
  private entities = new Map<string, BibleKnowledgeEntity>(
    seedEntities.map((entity) => [entityKey(entity), entity])
  );

  constructor(private readonly audit: AuditLogWriter) {}

  async list(
    query: BibleKnowledgeListQuery
  ): Promise<ListPage<BibleKnowledgeEntity>> {
    const normalizedQuery = query.query?.trim().toLowerCase();
    const entities = [...this.entities.values()].filter((entity) => {
      if (entity.locale !== query.locale) {
        return false;
      }
      if (entity.translationId !== query.translationId) {
        return false;
      }
      if (entity.type !== query.type && query.type) {
        return false;
      }
      if (entity.status !== query.status && query.status) {
        return false;
      }
      if (normalizedQuery) {
        const haystack = [
          entity.id,
          entity.type,
          entity.name,
          entity.category,
          entity.summary,
          entity.description,
          entity.aliases.join(" ")
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(normalizedQuery);
      }
      return true;
    });
    return pageAfterTextListCursor(
      entities,
      (entity) => ({ text: entity.name, id: entity.id }),
      query
    );
  }

  async getByKey(
    key: BibleKnowledgeKey
  ): Promise<BibleKnowledgeEntity | null> {
    return this.entities.get(entityKey(key)) ?? null;
  }

  async create(
    input: BibleKnowledgeUpsertRequest,
    audit: AuditLogBuilder<BibleKnowledgeEntity> | null
  ): Promise<BibleKnowledgeEntity | null> {
    // The Postgres primary key.
    if (this.entities.has(entityKey(input))) {
      return null;
    }
    const entity = entityFromInput(input);
    return this.auditedChange(input, async (writer) => {
      this.entities.set(entityKey(input), entity);
      if (audit) {
        await writer.record(audit(entity));
      }
      return entity;
    });
  }

  async update(
    key: BibleKnowledgeKey,
    input: BibleKnowledgeUpdateRequest,
    audit: AuditLogBuilder<BibleKnowledgeUpdateAttempt> | null
  ): Promise<BibleKnowledgeEntity | null> {
    const existing = this.entities.get(entityKey(key));
    if (!existing) {
      return null;
    }
    const updated: BibleKnowledgeEntity = {
      ...existing,
      type: input.type ?? existing.type,
      name: input.name ?? existing.name,
      category: input.category ?? existing.category,
      summary: input.summary ?? existing.summary,
      description: input.description ?? existing.description,
      sections: input.sections ?? existing.sections,
      aliases: input.aliases ?? existing.aliases,
      verseAliases: input.verseAliases ?? existing.verseAliases,
      status: input.status ?? existing.status
    };
    return this.auditedChange(key, async (writer) => {
      this.entities.set(entityKey(key), updated);
      if (audit) {
        await writer.record(audit({ before: existing, after: updated }));
      }
      return updated;
    });
  }

  async delete(
    key: BibleKnowledgeKey,
    audit: AuditLogBuilder<BibleKnowledgeEntity>
  ): Promise<boolean> {
    const existing = this.entities.get(entityKey(key));
    if (!existing) {
      return false;
    }
    return this.auditedChange(key, async (writer) => {
      this.entities.delete(entityKey(key));
      await writer.record(audit(existing));
      return true;
    });
  }

  // Like the Postgres transaction: the audit row is written only once the
  // change was made, and a failed audit undoes it.
  private auditedChange<T>(
    key: BibleKnowledgeKey,
    change: (writer: AuditLogWriter) => Promise<T>
  ): Promise<T> {
    return withDeferredAudit(
      this.audit,
      change,
      rememberEntries(this.entities, (_, id) => id === entityKey(key))
    );
  }
}

function entityFromInput(
  input: BibleKnowledgeUpsertRequest
): BibleKnowledgeEntity {
  return {
    id: input.id,
    type: input.type,
    locale: input.locale,
    translationId: input.translationId,
    name: input.name,
    category: input.category,
    summary: input.summary,
    description: input.description,
    sections: input.sections,
    aliases: input.aliases,
    verseAliases: input.verseAliases,
    status: input.status
  };
}

function entityKey(key: BibleKnowledgeKey) {
  return `${key.id}:${key.locale}:${key.translationId}`;
}

const seedEntities: BibleKnowledgeEntity[] = [
  {
    id: "jesus",
    type: "person",
    locale: "en",
    translationId: "web",
    name: "Jesus",
    category: "Messiah and Son of God",
    summary: "Jesus is the center of the Gospel narratives.",
    description:
      "Jesus Christ is the central person of the New Testament, crucified and risen for salvation.",
    sections: [
      {
        type: "overview",
        title: "Overview",
        body: "Jesus Christ is the central person of the New Testament, crucified and risen for salvation."
      }
    ],
    aliases: ["Jesus Christ", "Christ Jesus", "Jesus", "Christ"],
    verseAliases: {},
    status: "published"
  },
  {
    id: "jerusalem",
    type: "place",
    locale: "en",
    translationId: "web",
    name: "Jerusalem",
    category: "City and temple center",
    summary: "Jerusalem marks worship, conflict, judgment, and witness.",
    description:
      "Jerusalem was the central city of Jewish worship and public life in many New Testament passages.",
    sections: [
      {
        type: "overview",
        title: "Overview",
        body: "Jerusalem was the central city of Jewish worship and public life in many New Testament passages."
      }
    ],
    aliases: ["Jerusalem"],
    verseAliases: {},
    status: "published"
  }
];
