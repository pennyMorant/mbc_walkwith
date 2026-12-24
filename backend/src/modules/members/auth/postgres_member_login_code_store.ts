import { and, eq, gt, isNull, sql } from "drizzle-orm";

import type { AppDb } from "../../../shared/db/client.js";
import { memberLoginCodes } from "../../../shared/db/schema/members.js";
import type {
  CreateMemberLoginCodeInput,
  MemberLoginCodeRecord,
  PasswordResetChallengeResult
} from "./member-auth.repository.js";

export class PostgresMemberLoginCodeStore {
  constructor(private readonly db: AppDb) {}

  async createLoginCode(
    input: CreateMemberLoginCodeInput
  ): Promise<MemberLoginCodeRecord> {
    const [row] = await this.db
      .insert(memberLoginCodes)
      .values(input)
      .returning();
    if (!row) {
      throw new Error("Failed to create member login code.");
    }
    return loginCodeFromRow(row);
  }

  async findLoginCodeById(id: string): Promise<MemberLoginCodeRecord | null> {
    const [row] = await this.db
      .select()
      .from(memberLoginCodes)
      .where(eq(memberLoginCodes.id, id))
      .limit(1);
    return row ? loginCodeFromRow(row) : null;
  }

  async findActiveLoginCode(
    email: string,
    purpose: string,
    now: Date
  ): Promise<MemberLoginCodeRecord | null> {
    const [row] = await this.db
      .select()
      .from(memberLoginCodes)
      .where(
        and(
          eq(memberLoginCodes.email, email),
          eq(memberLoginCodes.purpose, purpose),
          isNull(memberLoginCodes.consumedAt),
          gt(memberLoginCodes.expiresAt, now)
        )
      )
      .orderBy(memberLoginCodes.createdAt)
      .limit(1);
    return row ? loginCodeFromRow(row) : null;
  }

  async createOrGetActivePasswordResetCode(
    input: CreateMemberLoginCodeInput,
    now: Date
  ): Promise<PasswordResetChallengeResult> {
    return this.db.transaction(async (transaction) => {
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtext(${input.email}))`
      );
      const [existing] = await transaction
        .select()
        .from(memberLoginCodes)
        .where(
          and(
            eq(memberLoginCodes.email, input.email),
            eq(memberLoginCodes.purpose, "password_reset"),
            isNull(memberLoginCodes.consumedAt),
            gt(memberLoginCodes.expiresAt, now)
          )
        )
        .orderBy(memberLoginCodes.createdAt)
        .limit(1);
      if (existing) {
        return { status: "existing", code: loginCodeFromRow(existing) };
      }
      const [created] = await transaction
        .insert(memberLoginCodes)
        .values(input)
        .returning();
      if (!created) {
        throw new Error("Failed to create member password reset code.");
      }
      return { status: "created", code: loginCodeFromRow(created) };
    });
  }

  async consumeLoginCode(id: string, consumedAt: Date): Promise<void> {
    await this.db
      .update(memberLoginCodes)
      .set({ consumedAt })
      .where(eq(memberLoginCodes.id, id));
  }
}

type LoginCodeRow = typeof memberLoginCodes.$inferSelect;

function loginCodeFromRow(row: LoginCodeRow): MemberLoginCodeRecord {
  return {
    id: row.id,
    email: row.email,
    purpose: row.purpose,
    displayName: row.displayName,
    passwordHash: row.passwordHash,
    codeHash: row.codeHash,
    failedAttempts: row.failedAttempts,
    expiresAt: row.expiresAt,
    consumedAt: row.consumedAt,
    createdAt: row.createdAt
  };
}
