import type { MemberProfile } from "@mbc/api-contracts";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import type { AppDb, AppTransaction } from "../../../shared/db/client.js";
import {
  memberExternalIdentities,
  memberLoginCodes,
  memberSessions,
  users
} from "../../../shared/db/schema/members.js";
import type { AuditLogBuilder } from "../../audit/audit.repository.js";
import { PostgresAuditRepository } from "../../audit/postgres-audit.repository.js";
import { PostgresPushRepository } from "../../notifications/postgres-push.repository.js";
import type {
  MemberCreateInput,
  MemberRepository
} from "../member.repository.js";
import { nextMemberUpdatedAt } from "../member_updated_at.js";
import { isPostgresMemberEmailConflict } from "../postgres_member_errors.js";
import type {
  CreateMemberLoginCodeInput,
  CreateMemberLoginCodeResult,
  CreateMemberWithPasswordInput,
  CompleteMemberPasswordResetInput,
  CompleteMemberRegistrationInput,
  MemberAuthRepository,
  MemberCredentialCreationResult,
  MemberIdentityCreation,
  MemberLoginCodeCap,
  MemberLoginCodeRecord,
  MemberPasswordCredential,
  MemberCodeChallengeResult,
  MemberCodeCompletionResult,
  MemberCodeProof,
  MemberRegistrationCompletionResult,
  OpenMemberSessionInput,
  OpenMemberSessionResult,
  MemberCodeRules,
  RequestMemberCodeInput,
  ResolveExternalIdentityInput,
  ResolveExternalIdentityResult
} from "./member-auth.repository.js";
import { memberAuthCodeMatches } from "./member_auth_code.js";
import { insertMember } from "./postgres_member_insert.js";
import { deleteMemberAccount } from "./postgres_member_account_deletion.js";
import {
  consumeMemberCode,
  PostgresMemberLoginCodeStore
} from "./postgres_member_login_code_store.js";
import { PostgresMemberSessionStore } from "./postgres_member_session_store.js";

export class PostgresMemberAuthRepository implements MemberAuthRepository {
  private readonly loginCodes: PostgresMemberLoginCodeStore;
  private readonly sessions: PostgresMemberSessionStore;

  constructor(
    private readonly db: AppDb,
    private readonly memberRepository: MemberRepository
  ) {
    this.loginCodes = new PostgresMemberLoginCodeStore(db);
    this.sessions = new PostgresMemberSessionStore(db);
  }

  findMemberByEmail(email: string): Promise<MemberProfile | null> {
    return this.memberRepository.getByEmail(email);
  }

  findMemberById(id: string): Promise<MemberProfile | null> {
    return this.memberRepository.getById(id);
  }

  async findPasswordCredentialByEmail(
    email: string
  ): Promise<MemberPasswordCredential | null> {
    const [row] = await this.db
      .select({
        userId: users.id,
        email: users.email,
        status: users.status,
        passwordHash: users.passwordHash
      })
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()))
      .limit(1);
    return row ?? null;
  }

  createMember(input: MemberCreateInput): Promise<MemberProfile> {
    return this.memberRepository.create(input);
  }

  async resolveExternalIdentity(
    input: ResolveExternalIdentityInput,
    audit: AuditLogBuilder<MemberIdentityCreation>
  ): Promise<ResolveExternalIdentityResult> {
    const result = await this.db.transaction(async (transaction) => {
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`${input.provider}:${input.providerSubject}`}))`
      );
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtext(${input.email}))`
      );

      const [linked] = await transaction
        .select({ userId: memberExternalIdentities.userId })
        .from(memberExternalIdentities)
        .where(
          and(
            eq(memberExternalIdentities.provider, input.provider),
            eq(memberExternalIdentities.providerSubject, input.providerSubject)
          )
        )
        .limit(1);
      if (linked) {
        return {
          status: "resolved" as const,
          userId: linked.userId,
          memberCreated: false,
          identityCreated: false
        };
      }

      const [existingUser] = await transaction
        .select({
          id: users.id,
          verifiedEmail: users.verifiedEmail,
          passwordHash: users.passwordHash
        })
        .from(users)
        .where(eq(users.email, input.email))
        .limit(1)
        .for("update");
      let userId = existingUser?.id;
      let created = false;
      let passwordCleared = false;
      if (userId) {
        const [providerIdentity] = await transaction
          .select({ id: memberExternalIdentities.id })
          .from(memberExternalIdentities)
          .where(
            and(
              eq(memberExternalIdentities.userId, userId),
              eq(memberExternalIdentities.provider, input.provider)
            )
          )
          .limit(1);
        if (providerIdentity) {
          return { status: "identity_conflict" as const };
        }
        if (existingUser?.verifiedEmail !== input.email) {
          passwordCleared = Boolean(existingUser?.passwordHash);
          await transaction
            .update(users)
            .set({
              verifiedEmail: input.email,
              passwordHash: null,
              passwordUpdatedAt: null
            })
            .where(eq(users.id, userId));
          await transaction
            .update(memberSessions)
            .set({ revokedAt: new Date() })
            .where(
              and(
                eq(memberSessions.userId, userId),
                isNull(memberSessions.revokedAt)
              )
            );
          await new PostgresPushRepository(transaction).unlinkMemberDevices(
            userId
          );
        }
      } else {
        if (!input.newMember) {
          return { status: "registration_closed" as const };
        }
        userId = await insertMember(transaction, input.newMember, true);
        created = true;
      }

      await transaction.insert(memberExternalIdentities).values({
        userId,
        provider: input.provider,
        providerSubject: input.providerSubject,
        email: input.email,
        updatedAt: new Date()
      });
      await new PostgresAuditRepository(transaction).record(
        audit({
          memberId: userId,
          provider: input.provider,
          memberCreated: created,
          passwordCleared
        })
      );
      return {
        status: "resolved" as const,
        userId,
        memberCreated: created,
        identityCreated: true
      };
    });
    if (result.status !== "resolved") {
      return result;
    }
    const member = await this.memberRepository.getById(result.userId);
    if (!member) {
      throw new Error("Resolved external member profile could not be loaded.");
    }
    return {
      status: "resolved",
      member,
      memberCreated: result.memberCreated,
      identityCreated: result.identityCreated
    };
  }

  async createMemberWithPassword(
    input: CreateMemberWithPasswordInput
  ): Promise<MemberCredentialCreationResult> {
    let memberId: string;
    try {
      memberId = await this.db.transaction((transaction) =>
        insertMember(transaction, input.member, input.emailVerified, input)
      );
    } catch (error) {
      if (
        isPostgresMemberEmailConflict(error) &&
        (await this.memberRepository.getByEmail(input.member.email))
      ) {
        return { status: "email_conflict" };
      }
      throw error;
    }
    const member = await this.memberRepository.getById(memberId);
    if (!member) {
      throw new Error("Created member profile could not be loaded.");
    }
    return { status: "created", member };
  }

  async completeRegistration(
    input: CompleteMemberRegistrationInput
  ): Promise<MemberRegistrationCompletionResult> {
    let result:
      | { status: "challenge_invalid" | "email_conflict" }
      | { status: "created"; memberId: string };
    try {
      result = await this.db.transaction(async (transaction) => {
        const [code] = await transaction
          .select()
          .from(memberLoginCodes)
          .where(eq(memberLoginCodes.id, input.challengeId))
          .for("update");
        if (
          !code ||
          code.consumedAt !== null ||
          code.expiresAt <= input.completedAt ||
          code.failedAttempts >= input.maxFailedAttempts ||
          code.purpose !== "registration_email_verification" ||
          !code.passwordHash
        ) {
          return { status: "challenge_invalid" as const };
        }
        if (!memberAuthCodeMatches(code.codeHash, input.codeHash)) {
          await transaction
            .update(memberLoginCodes)
            .set({
              failedAttempts: sql`${memberLoginCodes.failedAttempts} + 1`
            })
            .where(eq(memberLoginCodes.id, input.challengeId));
          return { status: "challenge_invalid" as const };
        }
        const [existing] = await transaction
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, code.email))
          .limit(1);
        if (existing) {
          return { status: "email_conflict" as const };
        }
        const memberId = await insertMember(
          transaction,
          { ...input.member, email: code.email },
          true,
          {
            passwordHash: code.passwordHash,
            passwordUpdatedAt: input.completedAt
          }
        );
        await transaction
          .update(memberLoginCodes)
          .set({ consumedAt: input.completedAt })
          .where(eq(memberLoginCodes.id, input.challengeId));
        return { status: "created" as const, memberId };
      });
    } catch (error) {
      if (isPostgresMemberEmailConflict(error)) {
        return { status: "email_conflict" };
      }
      throw error;
    }
    if (result.status !== "created") {
      return result;
    }
    const member = await this.memberRepository.getById(result.memberId);
    if (!member) {
      throw new Error("Completed member profile could not be loaded.");
    }
    return { status: "created", member };
  }

  completePasswordReset(
    input: CompleteMemberPasswordResetInput
  ): Promise<MemberCodeCompletionResult> {
    return this.db.transaction(async (transaction) => {
      const email = await consumeMemberCode(
        transaction,
        input,
        "password_reset"
      );
      if (email === null) {
        return { status: "challenge_invalid" };
      }
      const [user] = await transaction
        .select({ id: users.id, updatedAt: users.updatedAt })
        .from(users)
        .where(eq(users.email, email))
        .limit(1)
        .for("update");
      if (!user) {
        return { status: "challenge_invalid" };
      }
      await transaction
        .update(users)
        .set({
          passwordHash: input.passwordHash,
          passwordUpdatedAt: input.completedAt,
          verifiedEmail: email,
          updatedAt: nextMemberUpdatedAt(user.updatedAt, input.completedAt)
        })
        .where(eq(users.id, user.id));
      await transaction
        .update(memberSessions)
        .set({ revokedAt: input.completedAt })
        .where(eq(memberSessions.userId, user.id));
      await new PostgresPushRepository(transaction).unlinkMemberDevices(
        user.id
      );
      return { status: "completed" };
    });
  }

  deleteAccount(
    memberId: string,
    audit: AuditLogBuilder<string>
  ): Promise<boolean> {
    return this.db.transaction((transaction) =>
      deleteAudited(transaction, memberId, audit)
    );
  }

  completeAccountDeletion(
    proof: MemberCodeProof,
    audit: AuditLogBuilder<string>
  ): Promise<MemberCodeCompletionResult> {
    return this.db.transaction(async (transaction) => {
      const email = await consumeMemberCode(
        transaction,
        proof,
        "account_deletion"
      );
      const [user] =
        email === null
          ? []
          : await transaction
              .select({ id: users.id })
              .from(users)
              .where(
                // Blocked since the code was sent: the church decides.
                and(
                  eq(users.email, email),
                  inArray(users.status, ["active", "pending"])
                )
              )
              .for("update");
      return user && (await deleteAudited(transaction, user.id, audit))
        ? { status: "completed" }
        : { status: "challenge_invalid" };
    });
  }

  createLoginCode(
    input: CreateMemberLoginCodeInput,
    cap: MemberLoginCodeCap
  ): Promise<CreateMemberLoginCodeResult> {
    return this.loginCodes.createLoginCode(input, cap);
  }

  findLoginCodeById(id: string): Promise<MemberLoginCodeRecord | null> {
    return this.loginCodes.findLoginCodeById(id);
  }

  requestMemberCode(
    input: RequestMemberCodeInput,
    rules: MemberCodeRules
  ): Promise<MemberCodeChallengeResult> {
    return this.loginCodes.requestMemberCode(input, rules);
  }

  markLoginCodeUndelivered(id: string, codeHash: string): Promise<void> {
    return this.loginCodes.markLoginCodeUndelivered(id, codeHash);
  }

  deleteLoginCode(id: string): Promise<void> {
    return this.loginCodes.deleteLoginCode(id);
  }

  openSession(input: OpenMemberSessionInput): Promise<OpenMemberSessionResult> {
    return this.sessions.openSession(input);
  }

  isSessionActive(tokenId: string): Promise<boolean> {
    return this.sessions.isSessionActive(tokenId);
  }

  revokeSession(tokenId: string, revokedAt: Date): Promise<void> {
    return this.sessions.revokeSession(tokenId, revokedAt);
  }

  async deleteExpired(sessionsBy: Date, loginCodesBy: Date): Promise<void> {
    await this.sessions.deleteExpired(sessionsBy);
    await this.loginCodes.deleteExpired(loginCodesBy);
  }
}

async function deleteAudited(
  transaction: AppTransaction,
  memberId: string,
  audit: AuditLogBuilder<string>
) {
  const deleted = await deleteMemberAccount(transaction, memberId);
  if (deleted) {
    await new PostgresAuditRepository(transaction).record(audit(memberId));
  }
  return deleted;
}
