import { and, eq, gt, isNull, sql } from "drizzle-orm";

import type { AppDb } from "../../../shared/db/client.js";
import { memberSessions } from "../../../shared/db/schema/members.js";
import type { CreateMemberSessionInput } from "./member-auth.repository.js";

export class PostgresMemberSessionStore {
  constructor(private readonly db: AppDb) {}

  async createSession(input: CreateMemberSessionInput): Promise<void> {
    const now = new Date();
    await this.db.transaction(async (transaction) => {
      const clientKey = [
        "member_session",
        input.userId,
        input.ipAddress ?? "unknown_ip",
        input.userAgent ?? "unknown_agent"
      ].join(":");
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtext(${clientKey}))`
      );
      await transaction
        .update(memberSessions)
        .set({ revokedAt: now })
        .where(
          and(
            eq(memberSessions.userId, input.userId),
            input.ipAddress === null
              ? isNull(memberSessions.ipAddress)
              : eq(memberSessions.ipAddress, input.ipAddress),
            input.userAgent === null
              ? isNull(memberSessions.userAgent)
              : eq(memberSessions.userAgent, input.userAgent),
            isNull(memberSessions.revokedAt),
            gt(memberSessions.expiresAt, now)
          )
        );
      await transaction.insert(memberSessions).values(input);
    });
  }

  async isSessionActive(tokenId: string): Promise<boolean> {
    const [row] = await this.db
      .select()
      .from(memberSessions)
      .where(eq(memberSessions.tokenId, tokenId))
      .limit(1);
    return Boolean(
      row && row.revokedAt === null && row.expiresAt.getTime() > Date.now()
    );
  }

  async revokeSession(tokenId: string, revokedAt: Date): Promise<void> {
    await this.db
      .update(memberSessions)
      .set({ revokedAt })
      .where(eq(memberSessions.tokenId, tokenId));
  }
}
