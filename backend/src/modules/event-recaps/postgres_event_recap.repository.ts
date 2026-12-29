import type { ContentLocale, EventRecapStatus } from "@mbc/api-contracts";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";

import type { AppDb, AppDbOrTransaction, AppTransaction } from "../../shared/db/client.js";
import {
  eventRecapPhotos,
  eventRecaps
} from "../../shared/db/schema/event_recaps.js";
import { publicPosts } from "../../shared/db/schema/life.js";
import {
  decodeListCursor,
  type ListPage,
  listPageFromRows
} from "../../shared/pagination/list_cursor.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import { postFromRow } from "../life/postgres_life_post_mappers.js";
import {
  type EventRecapAudit,
  type EventRecapContent,
  type EventRecapListQuery,
  type EventRecapRecord,
  type EventRecapRepository,
  nextTextVersion,
  type PublishedEventRecap
} from "./event_recap.repository.js";

type RecapRow = typeof eventRecaps.$inferSelect;

export class PostgresEventRecapRepository implements EventRecapRepository {
  constructor(private readonly db: AppDb) {}

  async getById(id: string): Promise<EventRecapRecord | null> {
    const rows = await this.db
      .select()
      .from(eventRecaps)
      .where(eq(eventRecaps.id, id));
    return (await withPhotos(this.db, rows))[0] ?? null;
  }

  getByLifePostId(lifePostId: string): Promise<EventRecapRecord | null> {
    return recapOf(this.db, lifePostId);
  }

  save(
    lifePostId: string,
    { photos, ...content }: EventRecapContent,
    expectedRevision: number,
    audit: EventRecapAudit
  ): Promise<EventRecapRecord | null> {
    return this.change(
      lifePostId,
      expectedRevision,
      audit,
      async (transaction, before) => {
        const values = {
          ...content,
          revision: expectedRevision + 1,
          textVersion: before ? nextTextVersion(before, { ...content, photos }) : 1,
          updatedAt: new Date()
        };
        const [row] = await transaction
          .insert(eventRecaps)
          .values({ lifePostId, ...values })
          .onConflictDoUpdate({ target: eventRecaps.lifePostId, set: values })
          .returning({ id: eventRecaps.id });
        const eventRecapId = row!.id;
        await transaction
          .delete(eventRecapPhotos)
          .where(eq(eventRecapPhotos.eventRecapId, eventRecapId));
        if (photos.length > 0) {
          await transaction
            .insert(eventRecapPhotos)
            .values(
              photos.map((photo, position) => ({
                eventRecapId,
                position,
                ...photo
              }))
            );
        }
        return true;
      }
    );
  }

  setStatus(
    lifePostId: string,
    status: EventRecapStatus,
    expectedRevision: number,
    audit: EventRecapAudit
  ): Promise<EventRecapRecord | null> {
    return this.change(
      lifePostId,
      expectedRevision,
      audit,
      async (transaction, before) => {
        if (!before) return false;
        const now = new Date();
        await transaction
          .update(eventRecaps)
          .set({
            status,
            publishedAt: status === "published" ? now : null,
            revision: expectedRevision + 1,
            updatedAt: now
          })
          .where(eq(eventRecaps.id, before.id));
        return true;
      }
    );
  }

  async listPublished(
    query: EventRecapListQuery,
    now: Date
  ): Promise<ListPage<PublishedEventRecap>> {
    // Whole milliseconds, as the cursor carries them.
    const happenedAt = sql`date_trunc('milliseconds', coalesce(${publicPosts.startsAt}, ${eventRecaps.publishedAt}))`;
    const cursor = query.cursor ? decodeListCursor(query.cursor) : null;
    const rows = await this.db
      .select({
        post: publicPosts,
        recap: eventRecaps,
        happenedAt: sql<string>`to_char(${happenedAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`
      })
      .from(eventRecaps)
      .innerJoin(publicPosts, eq(publicPosts.id, eventRecaps.lifePostId))
      .where(
        and(
          eq(eventRecaps.status, "published"),
          eq(publicPosts.type, "event"),
          eq(publicPosts.status, "published"),
          eq(publicPosts.visibility, "public"),
          sql`${happenedAt} <= ${now.toISOString()}::timestamptz`,
          cursor
            ? sql`(${happenedAt}, ${publicPosts.id}) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)`
            : undefined
        )
      )
      .orderBy(desc(happenedAt), desc(publicPosts.id))
      .limit(query.limit + 1);
    const recaps = await withPhotos(
      this.db,
      rows.map((row) => row.recap)
    );
    return listPageFromRows(
      rows.map((row, index) => ({ ...row, recap: recaps[index]! })),
      query.limit,
      (row) => ({ at: row.happenedAt, id: row.post.id }),
      (row) => ({ ...row, post: postFromRow(row.post) })
    );
  }

  listPostsByMediaId(mediaId: string) {
    return this.db
      .select({ lifePostId: publicPosts.id, title: publicPosts.title })
      .from(eventRecapPhotos)
      .innerJoin(eventRecaps, eq(eventRecaps.id, eventRecapPhotos.eventRecapId))
      .innerJoin(publicPosts, eq(publicPosts.id, eventRecaps.lifePostId))
      .where(eq(eventRecapPhotos.mediaId, mediaId))
      .orderBy(desc(eventRecaps.updatedAt), asc(publicPosts.id));
  }

  /** Changes of one event's recap run one after another: they lock the event. */
  private change(
    lifePostId: string,
    expectedRevision: number,
    audit: EventRecapAudit,
    apply: (
      transaction: AppTransaction,
      before: EventRecapRecord | null
    ) => Promise<boolean>
  ): Promise<EventRecapRecord | null> {
    return this.db.transaction(async (transaction) => {
      const [post] = await transaction
        .select({ id: publicPosts.id })
        .from(publicPosts)
        .where(eq(publicPosts.id, lifePostId))
        .for("no key update");
      if (!post) return null;
      const before = await recapOf(transaction, lifePostId);
      if ((before?.revision ?? 0) !== expectedRevision) return null;
      if (!(await apply(transaction, before))) return null;
      const after = (await recapOf(transaction, lifePostId))!;
      await new PostgresAuditRepository(transaction).record(audit(before, after));
      return after;
    });
  }
}

async function recapOf(db: AppDbOrTransaction, lifePostId: string) {
  const rows = await db
    .select()
    .from(eventRecaps)
    .where(eq(eventRecaps.lifePostId, lifePostId));
  return (await withPhotos(db, rows))[0] ?? null;
}

async function withPhotos(
  db: AppDbOrTransaction,
  rows: RecapRow[]
): Promise<EventRecapRecord[]> {
  if (rows.length === 0) return [];
  const photos = await db
    .select()
    .from(eventRecapPhotos)
    .where(
      inArray(
        eventRecapPhotos.eventRecapId,
        rows.map((row) => row.id)
      )
    )
    .orderBy(asc(eventRecapPhotos.position));
  return rows.map((row) => ({
    id: row.id,
    lifePostId: row.lifePostId,
    revision: row.revision,
    textVersion: row.textVersion,
    sourceLocale: row.sourceLocale as ContentLocale,
    body: row.body,
    videoUrl: row.videoUrl,
    albumUrl: row.albumUrl,
    coverMediaId: row.coverMediaId,
    photos: photos
      .filter((photo) => photo.eventRecapId === row.id)
      .map(({ mediaId, caption }) => ({ mediaId, caption })),
    status: row.status,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString()
  }));
}
