import { and, asc, eq, gt, isNull, lte, sql } from "drizzle-orm";

import type { AppDb, AppTransaction } from "../../../shared/db/client.js";
import { memberLoginCodes } from "../../../shared/db/schema/members.js";
import type {
  CreateMemberLoginCodeInput,
  CreateMemberLoginCodeResult,
  MemberLoginCodeCap,
  MemberLoginCodeRecord,
  PasswordResetChallengeResult,
  PasswordResetCodeRules,
  RequestPasswordResetCodeInput
} from "./member-auth.repository.js";
import { undeliveredCodeHash } from "./member_auth_code.js";
import {
  nextLoginCodeAt,
  passwordResetCodeDecision
} from "./member_login_code_rules.js";

export class PostgresMemberLoginCodeStore {
  constructor(private readonly db: AppDb) {}

  createLoginCode(
    input: CreateMemberLoginCodeInput,
    cap: MemberLoginCodeCap
  ): Promise<CreateMemberLoginCodeResult> {
    return this.db.transaction(async (transaction) => {
      const retryAt = nextLoginCodeAt(
        await lockedCodes(transaction, input.email, input.purpose, cap),
        cap
      );
      return retryAt
        ? { status: "limited", retryAt }
        : { status: "created", code: await insertCode(transaction, input) };
    });
  }

  async findLoginCodeById(id: string): Promise<MemberLoginCodeRecord | null> {
    const [row] = await this.db
      .select()
      .from(memberLoginCodes)
      .where(eq(memberLoginCodes.id, id))
      .limit(1);
    return row ? loginCodeFromRow(row) : null;
  }

  requestPasswordResetCode(
    { codeHashFor, ...input }: RequestPasswordResetCodeInput,
    rules: PasswordResetCodeRules
  ): Promise<PasswordResetChallengeResult> {
    return this.db.transaction(async (transaction) => {
      const decision = passwordResetCodeDecision(
        await lockedCodes(transaction, input.email, "password_reset", rules),
        input.createdAt,
        rules
      );
      if (decision.status === "limited") {
        return decision;
      }
      if (decision.status === "existing") {
        const { code } = decision;
        if (!codeHashFor || code.codeHash !== undeliveredCodeHash) {
          return { status: "accepted", code, codeIsNew: false };
        }
        const codeHash = codeHashFor(code.id);
        await transaction
          .update(memberLoginCodes)
          .set({ codeHash })
          .where(eq(memberLoginCodes.id, code.id));
        return {
          status: "accepted",
          code: { ...code, codeHash },
          codeIsNew: true
        };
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
      const code = await insertCode(transaction, {
        ...input,
        purpose: "password_reset",
        codeHash: codeHashFor?.(input.id) ?? undeliveredCodeHash
      });
      return { status: "accepted", code, codeIsNew: codeHashFor !== null };
    });
  }

  async markLoginCodeUndelivered(id: string, codeHash: string): Promise<void> {
    await this.db
      .update(memberLoginCodes)
      .set({ codeHash: undeliveredCodeHash })
      .where(
        and(
          eq(memberLoginCodes.id, id),
          eq(memberLoginCodes.codeHash, codeHash)
        )
      );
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

/** The email's counted codes, oldest first, locking out other requests. */
async function lockedCodes(
  transaction: AppTransaction,
  email: string,
  purpose: string,
  cap: MemberLoginCodeCap
): Promise<MemberLoginCodeRecord[]> {
  await transaction.execute(
    sql`select pg_advisory_xact_lock(hashtext(${email}))`
  );
  const rows = await transaction
    .select()
    .from(memberLoginCodes)
    .where(
      and(
        eq(memberLoginCodes.email, email),
        eq(memberLoginCodes.purpose, purpose),
        gt(memberLoginCodes.createdAt, cap.countedSince)
      )
    )
    .orderBy(asc(memberLoginCodes.createdAt));
  return rows.map(loginCodeFromRow);
}

async function insertCode(
  transaction: AppTransaction,
  input: CreateMemberLoginCodeInput
): Promise<MemberLoginCodeRecord> {
  const [row] = await transaction
    .insert(memberLoginCodes)
    .values(input)
    .returning();
  if (!row) {
    throw new Error("Failed to create member login code.");
  }
  return loginCodeFromRow(row);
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
