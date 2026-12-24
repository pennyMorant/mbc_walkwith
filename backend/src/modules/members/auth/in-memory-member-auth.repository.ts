import type { MemberCreateRequest, MemberProfile } from "@mbc/api-contracts";

import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../../audit/deferred_audit_writer.js";
import type { MemberRepository } from "../member.repository.js";
import type {
  CreateMemberLoginCodeInput,
  CreateMemberSessionInput,
  CreateMemberWithPasswordInput,
  CompleteMemberPasswordResetInput,
  CompleteMemberRegistrationInput,
  MemberAuthRepository,
  MemberCredentialCreationResult,
  MemberIdentityCreation,
  MemberLoginCodeRecord,
  MemberPasswordCredential,
  PasswordResetChallengeResult,
  MemberPasswordResetCompletionResult,
  MemberRegistrationCompletionResult,
  ResolveExternalIdentityInput,
  ResolveExternalIdentityResult
} from "./member-auth.repository.js";
import { memberAuthCodeMatches } from "./member_auth_code.js";

type MemberSessionRecord = CreateMemberSessionInput & {
  revokedAt: Date | null;
};

export class InMemoryMemberAuthRepository implements MemberAuthRepository {
  private loginCodes: MemberLoginCodeRecord[] = [];
  private sessions = new Map<string, MemberSessionRecord>();
  private credentials = new Map<string, string>();
  private externalIdentities = new Map<
    string,
    { userId: string; provider: string; providerSubject: string }
  >();
  private registrationLock = Promise.resolve();

  constructor(
    private readonly memberRepository: MemberRepository,
    private readonly audit: AuditLogWriter
  ) {}

  findMemberByEmail(email: string): Promise<MemberProfile | null> {
    return this.memberRepository.getByEmail(email);
  }

  findMemberById(id: string): Promise<MemberProfile | null> {
    return this.memberRepository.getById(id);
  }

  async findPasswordCredentialByEmail(
    email: string
  ): Promise<MemberPasswordCredential | null> {
    const member = await this.memberRepository.getByEmail(email);
    if (!member) {
      return null;
    }
    return {
      userId: member.id,
      email: member.email,
      status: member.status,
      passwordHash: this.credentials.get(member.id) ?? null
    };
  }

  createMember(input: MemberCreateRequest): Promise<MemberProfile> {
    return this.memberRepository.create(input);
  }

  resolveExternalIdentity(
    input: ResolveExternalIdentityInput,
    audit: AuditLogBuilder<MemberIdentityCreation>
  ): Promise<ResolveExternalIdentityResult> {
    return this.withRegistrationLock(async () => {
      const identityKey = `${input.provider}:${input.providerSubject}`;
      const linked = this.externalIdentities.get(identityKey);
      if (linked) {
        const member = await this.memberRepository.getById(linked.userId);
        return member
          ? {
              status: "resolved",
              member,
              memberCreated: false,
              identityCreated: false
            }
          : { status: "identity_conflict" };
      }

      const existing = await this.memberRepository.getByEmail(input.email);
      if (existing) {
        const providerAlreadyLinked = [...this.externalIdentities.values()].some(
          (identity) =>
            identity.userId === existing.id &&
            identity.provider === input.provider
        );
        if (providerAlreadyLinked) {
          return { status: "identity_conflict" };
        }
        // Like the Postgres transaction: the link's audit row is written
        // once the identity is linked, and a failed write unlinks it.
        return withDeferredAudit(
          this.audit,
          async (writer) => {
            this.linkIdentity(identityKey, existing.id, input);
            await writer.record(
              audit({
                memberId: existing.id,
                provider: input.provider,
                memberCreated: false
              })
            );
            return {
              status: "resolved",
              member: existing,
              memberCreated: false,
              identityCreated: true
            };
          },
          rememberEntries(
            this.externalIdentities,
            (_, key) => key === identityKey
          )
        );
      }
      if (!input.newMember) {
        return { status: "registration_closed" };
      }
      // The member repository writes the identity's audit row with the
      // member it creates, and a failed write leaves no member; the identity
      // is linked only once both are in.
      const member = await this.memberRepository.create(
        input.newMember,
        (created) =>
          audit({
            memberId: created.id,
            provider: input.provider,
            memberCreated: true
          })
      );
      this.linkIdentity(identityKey, member.id, input);
      return {
        status: "resolved",
        member,
        memberCreated: true,
        identityCreated: true
      };
    });
  }

  createMemberWithPassword(
    input: CreateMemberWithPasswordInput
  ): Promise<MemberCredentialCreationResult> {
    return this.withRegistrationLock(async () => {
      const existing = await this.memberRepository.getByEmail(input.member.email);
      if (existing) {
        return { status: "email_conflict" };
      }
      const member = await this.memberRepository.create(input.member);
      this.credentials.set(member.id, input.passwordHash);
      return { status: "created", member };
    });
  }

  completeRegistration(
    input: CompleteMemberRegistrationInput
  ): Promise<MemberRegistrationCompletionResult> {
    return this.withRegistrationLock(async () => {
      const code = this.loginCodes.find(
        (record) => record.id === input.challengeId
      );
      if (
        !code ||
        code.consumedAt !== null ||
        code.expiresAt <= input.completedAt ||
        code.failedAttempts >= input.maxFailedAttempts ||
        code.purpose !== "registration_email_verification" ||
        !code.passwordHash
      ) {
        return { status: "challenge_invalid" };
      }
      if (!memberAuthCodeMatches(code.codeHash, input.codeHash)) {
        code.failedAttempts += 1;
        return { status: "challenge_invalid" };
      }
      const existing = await this.memberRepository.getByEmail(code.email);
      if (existing) {
        return { status: "email_conflict" };
      }
      const member = await this.memberRepository.create({
        ...input.member,
        email: code.email
      });
      this.credentials.set(member.id, code.passwordHash);
      code.consumedAt = input.completedAt;
      return { status: "created", member };
    });
  }

  completePasswordReset(
    input: CompleteMemberPasswordResetInput
  ): Promise<MemberPasswordResetCompletionResult> {
    return this.withRegistrationLock(async () => {
      const code = this.loginCodes.find((record) => record.id === input.challengeId);
      if (
        !code ||
        code.consumedAt !== null ||
        code.expiresAt <= input.completedAt ||
        code.failedAttempts >= input.maxFailedAttempts ||
        code.purpose !== "password_reset"
      ) {
        return { status: "challenge_invalid" };
      }
      if (!memberAuthCodeMatches(code.codeHash, input.codeHash)) {
        code.failedAttempts += 1;
        return { status: "challenge_invalid" };
      }
      const member = await this.memberRepository.getByEmail(code.email);
      if (!member) {
        return { status: "challenge_invalid" };
      }
      this.credentials.set(member.id, input.passwordHash);
      for (const session of this.sessions.values()) {
        if (session.userId === member.id) {
          session.revokedAt = input.completedAt;
        }
      }
      code.consumedAt = input.completedAt;
      return { status: "completed" };
    });
  }

  async createLoginCode(
    input: CreateMemberLoginCodeInput
  ): Promise<MemberLoginCodeRecord> {
    const record = {
      id: input.id,
      email: input.email,
      purpose: input.purpose,
      displayName: input.displayName ?? null,
      passwordHash: input.passwordHash ?? null,
      codeHash: input.codeHash,
      failedAttempts: 0,
      expiresAt: input.expiresAt,
      consumedAt: null,
      createdAt: new Date()
    };
    this.loginCodes.push(record);
    return record;
  }

  async findLoginCodeById(id: string): Promise<MemberLoginCodeRecord | null> {
    return this.loginCodes.find((code) => code.id === id) ?? null;
  }

  async findActiveLoginCode(
    email: string,
    purpose: string,
    now: Date
  ): Promise<MemberLoginCodeRecord | null> {
    return (
      this.loginCodes.find(
        (code) =>
            code.email === email &&
            code.purpose === purpose &&
            code.consumedAt === null &&
            code.expiresAt > now
      ) ?? null
    );
  }

  createOrGetActivePasswordResetCode(
    input: CreateMemberLoginCodeInput,
    now: Date
  ): Promise<PasswordResetChallengeResult> {
    return this.withRegistrationLock(async () => {
      const existing = await this.findActiveLoginCode(
        input.email,
        "password_reset",
        now
      );
      if (existing) {
        return { status: "existing", code: existing };
      }
      const created = await this.createLoginCode(input);
      return { status: "created", code: created };
    });
  }

  async consumeLoginCode(id: string, consumedAt: Date): Promise<void> {
    const code = this.loginCodes.find((record) => record.id === id);
    if (code) {
      code.consumedAt = consumedAt;
    }
  }

  async createSession(input: CreateMemberSessionInput): Promise<void> {
    await this.withRegistrationLock(async () => {
      const now = new Date();
      for (const session of this.sessions.values()) {
        if (
          session.userId === input.userId &&
          session.ipAddress === input.ipAddress &&
          session.userAgent === input.userAgent &&
          session.revokedAt === null &&
          session.expiresAt > now
        ) {
          session.revokedAt = now;
        }
      }
      this.sessions.set(input.tokenId, { ...input, revokedAt: null });
    });
  }

  async isSessionActive(tokenId: string): Promise<boolean> {
    const session = this.sessions.get(tokenId);
    return Boolean(
      session &&
        session.revokedAt === null &&
        session.expiresAt.getTime() > Date.now()
    );
  }

  async revokeSession(tokenId: string, revokedAt: Date): Promise<void> {
    const session = this.sessions.get(tokenId);
    if (session) {
      session.revokedAt = revokedAt;
    }
  }

  private linkIdentity(
    identityKey: string,
    userId: string,
    input: ResolveExternalIdentityInput
  ) {
    this.externalIdentities.set(identityKey, {
      userId,
      provider: input.provider,
      providerSubject: input.providerSubject
    });
  }

  private async withRegistrationLock<T>(operation: () => Promise<T>): Promise<T> {
    const previous = this.registrationLock;
    let release = () => {};
    this.registrationLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await operation();
    } finally {
      release();
    }
  }
}
