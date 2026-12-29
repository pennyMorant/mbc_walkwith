import { eq, lte } from "drizzle-orm";

import type { AppDb } from "../../../shared/db/client.js";
import { memberSessions, users } from "../../../shared/db/schema/members.js";
import type {
  OpenMemberSessionInput,
  OpenMemberSessionResult
} from "./member-auth.repository.js";

export class PostgresMemberSessionStore {
  constructor(private readonly db: AppDb) {}

  async openSession({
    checkedPasswordHash,
    ...session
  }: OpenMemberSessionInput): Promise<OpenMemberSessionResult> {
    return this.db.transaction(async (transaction) => {
      // A password reset locks the same row before it revokes the member's
      // sessions: it either revokes this one or is seen here.
      const [user] = await transaction
        .select({ status: users.status, passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.id, session.userId))
        .for("update");
      if (
        checkedPasswordHash !== null &&
        user?.passwordHash !== checkedPasswordHash
      ) {
        return "password_changed";
      }
      if (user?.status !== "active") {
        return "member_inactive";
      }
      await transaction.insert(memberSessions).values(session);
      return "opened";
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

  async deleteExpired(by: Date): Promise<void> {
    await this.db.delete(memberSessions).where(lte(memberSessions.expiresAt, by));
  }
}
