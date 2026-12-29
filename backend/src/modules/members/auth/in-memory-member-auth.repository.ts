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
import type { InMemoryMemberRepository } from "../in-memory-member.repository.js";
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
  MemberCodeChallengeResult,
  MemberCodeCompletionResult,
  MemberCodeProof,
  MemberCodePurpose,
  MemberRegistrationCompletionResult,
  OpenMemberSessionInput,
  OpenMemberSessionResult,
  MemberCodeRules,
  RequestMemberCodeInput,
  ResolveExternalIdentityInput,
  ResolveExternalIdentityResult
} from "./member-auth.repository.js";
import { memberAuthCodeMatches } from "./member_auth_code.js";
import { InMemoryMemberLoginCodeStore } from "./in_memory_member_login_code_store.js";

type MemberSessionRecord = Omit<
  OpenMemberSessionInput,
  "checkedPasswordHash"
> & {
  revokedAt: Date | null;
};

export class InMemoryMemberAuthRepository implements MemberAuthRepository {
  private readonly loginCodes = new InMemoryMemberLoginCodeStore();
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
    private readonly memberRepository: MemberRepository &
      Pick<InMemoryMemberRepository, "remove">,
    private readonly audit: AuditLogWriter,
    private readonly devices: Pick<InMemoryPushRepository, "unlinkMemberDevices">
  ) {}

  /** The email the member proved to own, if any. */
  provedEmailOf(userId: string): string | null {
    return this.verifiedEmails.get(userId) ?? null;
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
      const code = this.loginCodes.find(input.challengeId);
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
  ): Promise<MemberCodeCompletionResult> {
    return this.withRegistrationLock(async () => {
      const member = await this.consumeMemberCode(input, "password_reset");
      if (!member) {
        return { status: "challenge_invalid" };
      }
      this.credentials.set(member.id, input.passwordHash);
      this.verifiedEmails.set(member.id, member.email);
      this.revokeSessionsOf(member.id, input.completedAt);
      await this.devices.unlinkMemberDevices(member.id);
      return { status: "completed" };
    });
  }

  /**
   * Deletes the account itself. What the member left in other in-memory
   * repositories stays, under an id nobody has.
   */
  async deleteAccount(
    memberId: string,
    audit: AuditLogBuilder<string>
  ): Promise<boolean> {
    const member = await this.memberRepository.getById(memberId);
    if (!member) {
      return false;
    }
    await this.audit.record(audit(memberId));
    this.memberRepository.remove(memberId);
    this.credentials.delete(memberId);
    this.verifiedEmails.delete(memberId);
    this.loginCodes.remove((code) => code.email === member.email);
    for (const owned of [this.sessions, this.externalIdentities]) {
      for (const [key, { userId }] of owned) {
        if (userId === memberId) {
          owned.delete(key);
        }
      }
    }
    await this.devices.unlinkMemberDevices(memberId);
    return true;
  }

  completeAccountDeletion(
    proof: MemberCodeProof,
    audit: AuditLogBuilder<string>
  ): Promise<MemberCodeCompletionResult> {
    return this.withRegistrationLock(async () => {
      const member = await this.consumeMemberCode(proof, "account_deletion");
      // Blocked since the code was sent: the church decides.
      const isOpen = member?.status === "active" || member?.status === "pending";
      return isOpen && (await this.deleteAccount(member.id, audit))
        ? { status: "completed" }
        : { status: "challenge_invalid" };
    });
  }

  createLoginCode(
    input: CreateMemberLoginCodeInput,
    cap: MemberLoginCodeCap
  ): Promise<CreateMemberLoginCodeResult> {
    return this.withRegistrationLock(async () =>
      this.loginCodes.create(input, cap)
    );
  }

  async findLoginCodeById(id: string): Promise<MemberLoginCodeRecord | null> {
    return this.loginCodes.find(id);
  }

  requestMemberCode(
    input: RequestMemberCodeInput,
    rules: MemberCodeRules
  ): Promise<MemberCodeChallengeResult> {
    return this.withRegistrationLock(async () =>
      this.loginCodes.request(input, rules)
    );
  }

  async markLoginCodeUndelivered(id: string, codeHash: string): Promise<void> {
    this.loginCodes.markUndelivered(id, codeHash);
  }

  async deleteLoginCode(id: string): Promise<void> {
    this.loginCodes.remove((code) => code.id === id);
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
    this.loginCodes.remove((code) => code.expiresAt <= loginCodesBy);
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

  /** The member the entered code proves, consuming the challenge. */
  private async consumeMemberCode(
    proof: MemberCodeProof,
    purpose: MemberCodePurpose
  ): Promise<MemberProfile | null> {
    const email = this.loginCodes.consume(proof, purpose);
    return email === null ? null : this.memberRepository.getByEmail(email);
  }

  private revokeSessionsOf(userId: string, revokedAt: Date) {
    for (const [tokenId, session] of this.sessions) {
      if (session.userId === userId) {
        this.sessions.set(tokenId, { ...session, revokedAt });
      }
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
