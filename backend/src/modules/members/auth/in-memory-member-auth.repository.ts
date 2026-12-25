import type { MemberProfile } from "@mbc/api-contracts";

import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../../audit/deferred_audit_writer.js";
import type { InMemoryPushRepository } from "../../notifications/in-memory-push.repository.js";
import type {
  MemberCreateInput,
  MemberRepository
} from "../member.repository.js";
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
  PasswordResetChallengeResult,
  MemberPasswordResetCompletionResult,
  MemberRegistrationCompletionResult,
  OpenMemberSessionInput,
  OpenMemberSessionResult,
  PasswordResetCodeRules,
  RequestPasswordResetCodeInput,
  ResolveExternalIdentityInput,
  ResolveExternalIdentityResult
} from "./member-auth.repository.js";
import {
  memberAuthCodeMatches,
  undeliveredCodeHash
} from "./member_auth_code.js";
import {
  nextLoginCodeAt,
  passwordResetCodeDecision
} from "./member_login_code_rules.js";

type MemberSessionRecord = Omit<
  OpenMemberSessionInput,
  "checkedPasswordHash"
> & {
  revokedAt: Date | null;
};

export class InMemoryMemberAuthRepository implements MemberAuthRepository {
  private loginCodes: MemberLoginCodeRecord[] = [];
  private sessions = new Map<string, MemberSessionRecord>();
  private credentials = new Map<string, string>();
  // By member, the email its owner proved to receive mail at.
  private verifiedEmails = new Map<string, string>();
  private externalIdentities = new Map<
    string,
    { userId: string; provider: string; providerSubject: string }
  >();
  private registrationLock = Promise.resolve();

  constructor(
    private readonly memberRepository: MemberRepository,
    private readonly audit: AuditLogWriter,
    private readonly devices: Pick<InMemoryPushRepository, "unlinkMemberDevices">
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

  createMember(input: MemberCreateInput): Promise<MemberProfile> {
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
        // once the identity is linked, and a failed write undoes the link.
        const ofMember = (_: unknown, id: string) => id === existing.id;
        const rollbacks = [
          rememberEntries(
            this.externalIdentities,
            (_, key) => key === identityKey
          ),
          rememberEntries(this.credentials, ofMember),
          rememberEntries(this.verifiedEmails, ofMember),
          rememberEntries(
            this.sessions,
            (session) => session.userId === existing.id
          )
        ];
        return withDeferredAudit(
          this.audit,
          async (writer) => {
            this.linkIdentity(identityKey, existing.id, input);
            const claimed = await this.claimEmail(existing);
            rollbacks.push(claimed.relinkDevices);
            const { passwordCleared } = claimed;
            await writer.record(
              audit({
                memberId: existing.id,
                provider: input.provider,
                memberCreated: false,
                passwordCleared
              })
            );
            return {
              status: "resolved",
              member: existing,
              memberCreated: false,
              identityCreated: true
            };
          },
          () => rollbacks.forEach((rollback) => rollback())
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
            memberCreated: true,
            passwordCleared: false
          })
      );
      this.linkIdentity(identityKey, member.id, input);
      this.verifiedEmails.set(member.id, member.email);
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
      if (input.emailVerified) {
        this.verifiedEmails.set(member.id, member.email);
      }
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
      this.verifiedEmails.set(member.id, member.email);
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
      this.verifiedEmails.set(member.id, member.email);
      this.revokeSessionsOf(member.id, input.completedAt);
      await this.devices.unlinkMemberDevices(member.id);
      code.consumedAt = input.completedAt;
      return { status: "completed" };
    });
  }

  createLoginCode(
    input: CreateMemberLoginCodeInput,
    cap: MemberLoginCodeCap
  ): Promise<CreateMemberLoginCodeResult> {
    return this.withRegistrationLock(async () => {
      const retryAt = nextLoginCodeAt(
        this.countedCodes(input.email, input.purpose, cap),
        cap
      );
      return retryAt
        ? { status: "limited", retryAt }
        : { status: "created", code: this.addLoginCode(input) };
    });
  }

  async findLoginCodeById(id: string): Promise<MemberLoginCodeRecord | null> {
    return this.loginCodes.find((code) => code.id === id) ?? null;
  }

  requestPasswordResetCode(
    { codeHashFor, ...input }: RequestPasswordResetCodeInput,
    rules: PasswordResetCodeRules
  ): Promise<PasswordResetChallengeResult> {
    return this.withRegistrationLock(async () => {
      const decision = passwordResetCodeDecision(
        this.countedCodes(input.email, "password_reset", rules),
        input.createdAt,
        rules
      );
      if (decision.status === "limited") {
        return decision;
      }
      if (decision.status === "existing") {
        const { code } = decision;
        const codeIsNew =
          codeHashFor !== null && code.codeHash === undeliveredCodeHash;
        if (codeIsNew) {
          code.codeHash = codeHashFor(code.id);
        }
        return { status: "accepted", code, codeIsNew };
      }
      for (const code of this.loginCodes) {
        if (code.email === input.email && code.purpose === "password_reset") {
          code.consumedAt ??= input.createdAt;
        }
      }
      const code = this.addLoginCode({
        ...input,
        purpose: "password_reset",
        codeHash: codeHashFor?.(input.id) ?? undeliveredCodeHash
      });
      return { status: "accepted", code, codeIsNew: codeHashFor !== null };
    });
  }

  async markLoginCodeUndelivered(id: string, codeHash: string): Promise<void> {
    const code = this.loginCodes.find((record) => record.id === id);
    if (code?.codeHash === codeHash) {
      code.codeHash = undeliveredCodeHash;
    }
  }

  async deleteLoginCode(id: string): Promise<void> {
    this.loginCodes = this.loginCodes.filter((code) => code.id !== id);
  }

  openSession({
    checkedPasswordHash,
    ...session
  }: OpenMemberSessionInput): Promise<OpenMemberSessionResult> {
    return this.withRegistrationLock(async () => {
      if (
        checkedPasswordHash !== null &&
        this.credentials.get(session.userId) !== checkedPasswordHash
      ) {
        return "password_changed";
      }
      const member = await this.memberRepository.getById(session.userId);
      if (member?.status !== "active") {
        return "member_inactive";
      }
      this.sessions.set(session.tokenId, { ...session, revokedAt: null });
      return "opened";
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

  async deleteExpired(sessionsBy: Date, loginCodesBy: Date): Promise<void> {
    for (const [tokenId, session] of this.sessions) {
      if (session.expiresAt <= sessionsBy) {
        this.sessions.delete(tokenId);
      }
    }
    this.loginCodes = this.loginCodes.filter(
      (code) => code.expiresAt > loginCodesBy
    );
  }

  /**
   * Records that the member's email is proved. Unless it was before, the
   * password and the sessions go, and the devices are the member's no more;
   * returns whether there was a password.
   */
  private async claimEmail(
    member: MemberProfile
  ): Promise<{ passwordCleared: boolean; relinkDevices: () => void }> {
    if (this.verifiedEmails.get(member.id) === member.email) {
      return { passwordCleared: false, relinkDevices: () => undefined };
    }
    this.verifiedEmails.set(member.id, member.email);
    this.revokeSessionsOf(member.id, new Date());
    return {
      passwordCleared: this.credentials.delete(member.id),
      relinkDevices: await this.devices.unlinkMemberDevices(member.id)
    };
  }

  private revokeSessionsOf(userId: string, revokedAt: Date) {
    for (const [tokenId, session] of this.sessions) {
      if (session.userId === userId) {
        this.sessions.set(tokenId, { ...session, revokedAt });
      }
    }
  }

  /** The email's codes of the purpose that count for the cap, oldest first. */
  private countedCodes(
    email: string,
    purpose: string,
    cap: MemberLoginCodeCap
  ) {
    return this.loginCodes.filter(
      (code) =>
        code.email === email &&
        code.purpose === purpose &&
        code.createdAt > cap.countedSince
    );
  }

  private addLoginCode(
    input: CreateMemberLoginCodeInput
  ): MemberLoginCodeRecord {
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
      createdAt: input.createdAt
    };
    this.loginCodes.push(record);
    return record;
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
