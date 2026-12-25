import { and, asc, eq, gt, isNull, lte, sql } from "drizzle-orm";

import type { AppDb } from "../../../shared/db/client.js";
import { memberLoginCodes } from "../../../shared/db/schema/members.js";
import type {
  CreateMemberLoginCodeInput,
  MemberLoginCodeRecord,
  PasswordResetChallengeResult,
  PasswordResetCodeRules
} from "./member-auth.repository.js";
import { passwordResetCodeDecision } from "./password_reset_code_rules.js";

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

  async requestPasswordResetCode(
    input: CreateMemberLoginCodeInput,
    rules: PasswordResetCodeRules
  ): Promise<PasswordResetChallengeResult> {
    return this.db.transaction(async (transaction) => {
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtext(${input.email}))`
      );
      const codes = await transaction
        .select()
        .from(memberLoginCodes)
        .where(
          and(
            eq(memberLoginCodes.email, input.email),
            eq(memberLoginCodes.purpose, "password_reset"),
            gt(memberLoginCodes.createdAt, rules.countedSince)
          )
        )
        .orderBy(asc(memberLoginCodes.createdAt));
      const decision = passwordResetCodeDecision(
        codes.map(loginCodeFromRow),
        input,
        rules
      );
      if (decision.status !== "create") {
        return decision;
      }
      await transaction
        .update(memberLoginCodes)
        .set({ consumedAt: input.createdAt })
        .where(
          and(
            eq(memberLoginCodes.email, input.email),
            eq(memberLoginCodes.purpose, "password_reset"),
            isNull(memberLoginCodes.consumedAt)
          )
        );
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

  async deleteLoginCode(id: string): Promise<void> {
    await this.db.delete(memberLoginCodes).where(eq(memberLoginCodes.id, id));
  }

  async deleteExpired(by: Date): Promise<void> {
    await this.db
      .delete(memberLoginCodes)
      .where(lte(memberLoginCodes.expiresAt, by));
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
