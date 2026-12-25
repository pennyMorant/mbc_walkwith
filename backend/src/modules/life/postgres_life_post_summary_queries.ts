import type { LifePostStatus } from "@mbc/api-contracts";
import { asc, count, desc, eq, or, sql } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb } from "../../shared/db/client.js";
import {
  eventRegistrations,
  publicPosts
} from "../../shared/db/schema/life.js";
import type { LifePostSummary } from "./life-post.repository.js";

export class PostgresLifePostSummaryQueries {
  constructor(private readonly db: AppDb) {}

  async countPosts(): Promise<number> {
    const [row] = await this.db
      .select({ value: sql<number>`count(*)` })
      .from(publicPosts);
    return Number(row?.value ?? 0);
  }

  async countByStatus(status: LifePostStatus): Promise<number> {
    const [row] = await this.db
      .select({ value: count() })
      .from(publicPosts)
      .where(eq(publicPosts.status, status));
    return Number(row?.value ?? 0);
  }

  async searchSummaries(query: string, limit: number): Promise<LifePostSummary[]> {
    const rows = await this.db
      .select(lifePostSummarySelection)
      .from(publicPosts)
      .where(
        or(
          containsText(publicPosts.type, query),
          containsText(publicPosts.title, query),
          containsText(publicPosts.body, query)
        )
      )
      .orderBy(desc(publicPosts.updatedAt), asc(publicPosts.id))
      .limit(limit);
    return rows.map(lifePostSummaryFromRow);
  }

  async listRecentlyUpdatedSummaries(limit: number): Promise<LifePostSummary[]> {
    const rows = await this.db
      .select(lifePostSummarySelection)
      .from(publicPosts)
      .orderBy(desc(publicPosts.updatedAt), asc(publicPosts.id))
      .limit(limit);
    return rows.map(lifePostSummaryFromRow);
  }

  async summarizeEventParticipation() {
    const [row] = await this.db
      .select({
        registrationCount: sql<number>`count(*) filter (where ${eventRegistrations.status} in ('confirmed', 'checked_in'))`,
        attendeeCount: sql<number>`coalesce(sum(case when ${eventRegistrations.status} in ('confirmed', 'checked_in') then ${eventRegistrations.partySize} else 0 end), 0)`,
        checkedInCount: sql<number>`coalesce(sum(case when ${eventRegistrations.status} = 'checked_in' then ${eventRegistrations.partySize} else 0 end), 0)`
      })
      .from(eventRegistrations);
    return {
      registrationCount: Number(row?.registrationCount ?? 0),
      attendeeCount: Number(row?.attendeeCount ?? 0),
      checkedInCount: Number(row?.checkedInCount ?? 0)
    };
  }
}

const lifePostSummarySelection = {
  id: publicPosts.id,
  title: publicPosts.title,
  type: publicPosts.type,
  status: publicPosts.status,
  sourceLocale: publicPosts.sourceLocale,
  updatedAt: publicPosts.updatedAt
};

function lifePostSummaryFromRow(
  row: {
    id: string;
    title: string;
    type: LifePostSummary["type"];
    status: LifePostSummary["status"];
    sourceLocale: string;
    updatedAt: Date;
  }
): LifePostSummary {
  return {
    ...row,
    sourceLocale: row.sourceLocale as LifePostSummary["sourceLocale"],
    updatedAt: row.updatedAt.toISOString()
  };
}
