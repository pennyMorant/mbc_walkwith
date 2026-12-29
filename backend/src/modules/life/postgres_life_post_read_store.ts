import { and, eq, inArray } from "drizzle-orm";

import type { AppDb } from "../../shared/db/client.js";
import { lifePostReads } from "../../shared/db/schema/life.js";
import type { LifePostReadState } from "./life-post.repository.js";
import { readStateFromRow } from "./postgres_life_post_mappers.js";

export class PostgresLifePostReadStore {
  constructor(private readonly db: AppDb) {}

  async listReadStates(
    userId: string,
    lifePostIds: readonly string[]
  ): Promise<LifePostReadState[]> {
    if (lifePostIds.length === 0) {
      return [];
    }
    const rows = await this.db
      .select()
      .from(lifePostReads)
      .where(
        and(
          eq(lifePostReads.userId, userId),
          inArray(lifePostReads.lifePostId, [...lifePostIds])
        )
      );
    return rows.map(readStateFromRow);
  }

  async markRead(
    lifePostId: string,
    userId: string
  ): Promise<LifePostReadState> {
    const now = new Date();
    const [row] = await this.db
      .insert(lifePostReads)
      .values({ lifePostId, userId, readAt: now })
      .onConflictDoUpdate({
        target: [lifePostReads.lifePostId, lifePostReads.userId],
        set: { readAt: now }
      })
      .returning();
    if (!row) {
      throw new Error("Failed to mark life post as read.");
    }
    return readStateFromRow(row);
  }
}
