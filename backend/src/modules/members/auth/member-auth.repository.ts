import type {
  MemberFederatedAuthProvider,
  MemberProfile
} from "@mbc/api-contracts";

import type { AuditLogBuilder } from "../../audit/audit.repository.js";
import type { MemberCreateInput } from "../member.repository.js";

export type MemberLoginCodeRecord = {
  id: string;
  email: string;
  purpose: string;
  displayName: string | null;
  passwordHash: string | null;
  codeHash: string;
  failedAttempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
};

export type CreateMemberLoginCodeInput = {
  id: string;
  email: string;
  purpose: string;
  displayName?: string | null;
  passwordHash?: string | null;
  codeHash: string;
  createdAt: Date;
  expiresAt: Date;
};

/** How often a password reset may ask for another code. */
export type PasswordResetCodeRules = {
  // A usable code created after this is still the answer.
  resendBefore: Date;
  maxFailedAttempts: number;
  // Codes created after this count towards maxCodes.
  countedSince: Date;
  maxCodes: number;
};

export type MemberPasswordCredential = {
  userId: string;
  email: string;
  status: string;
  passwordHash: string | null;
};

export type OpenMemberSessionInput = {
  userId: string;
  tokenId: string;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
  /** The hash the sign-in's password matched; null when it used none. */
  checkedPasswordHash: string | null;
};

export type OpenMemberSessionResult =
  | "opened"
  | "password_changed"
  | "member_inactive";

export type CreateMemberWithPasswordInput = {
  member: MemberCreateInput;
  passwordHash: string;
  passwordUpdatedAt: Date;
  /** Whether a code sent to the member's email proved it is theirs. */
  emailVerified: boolean;
};

export type CompleteMemberRegistrationInput = {
  challengeId: string;
  completedAt: Date;
  codeHash: string;
  maxFailedAttempts: number;
  member: MemberCreateInput;
};

export type CompleteMemberPasswordResetInput = {
  challengeId: string;
  completedAt: Date;
  codeHash: string;
  passwordHash: string;
  maxFailedAttempts: number;
};

export type MemberCredentialCreationResult =
  | { status: "created"; member: MemberProfile }
  | { status: "email_conflict" };

export type MemberRegistrationCompletionResult =
  | MemberCredentialCreationResult
  | { status: "challenge_invalid" };

export type MemberPasswordResetCompletionResult =
  | { status: "completed" }
  | { status: "challenge_invalid" };

export type PasswordResetChallengeResult =
  | { status: "created"; code: MemberLoginCodeRecord }
  | { status: "existing"; code: MemberLoginCodeRecord }
  // Too many codes: the next one may be made at retryAt.
  | { status: "limited"; retryAt: Date };

export type ResolveExternalIdentityInput = {
  provider: MemberFederatedAuthProvider;
  providerSubject: string;
  email: string;
  newMember: MemberCreateInput | null;
};

/** An external identity a sign-in links to a member for the first time. */
export type MemberIdentityCreation = {
  memberId: string;
  provider: MemberFederatedAuthProvider;
  // Whether the sign-in created the member with the identity.
  memberCreated: boolean;
  // Whether the member had a password set before anyone proved the email.
  passwordCleared: boolean;
};

export type ResolveExternalIdentityResult =
  | {
      status: "resolved";
      member: MemberProfile;
      memberCreated: boolean;
      identityCreated: boolean;
    }
  | { status: "registration_closed" }
  | { status: "identity_conflict" };

export interface MemberAuthRepository {
  findMemberByEmail(email: string): Promise<MemberProfile | null>;
  findMemberById(id: string): Promise<MemberProfile | null>;
  findPasswordCredentialByEmail(
    email: string
  ): Promise<MemberPasswordCredential | null>;
  createMember(input: MemberCreateInput): Promise<MemberProfile>;
  /**
   * Finds the member an external identity signs in as, first linking the
   * identity to the member with its email or creating both. The provider has
   * verified that email. When nobody proved it for the member before, whoever
   * registered the account may not be its owner: linking removes the password
   * and revokes the sessions they hold. A new identity
   * is audited: the row audit builds commits with the identity and the
   * member it created, and a failed audit write leaves neither.
   */
  resolveExternalIdentity(
    input: ResolveExternalIdentityInput,
    audit: AuditLogBuilder<MemberIdentityCreation>
  ): Promise<ResolveExternalIdentityResult>;
  createMemberWithPassword(
    input: CreateMemberWithPasswordInput
  ): Promise<MemberCredentialCreationResult>;
  completeRegistration(
    input: CompleteMemberRegistrationInput
  ): Promise<MemberRegistrationCompletionResult>;
  completePasswordReset(
    input: CompleteMemberPasswordResetInput
  ): Promise<MemberPasswordResetCompletionResult>;
  createLoginCode(
    input: CreateMemberLoginCodeInput
  ): Promise<MemberLoginCodeRecord>;
  findLoginCodeById(id: string): Promise<MemberLoginCodeRecord | null>;
  /**
   * The email's current password reset code while it can be used and was
   * made recently, otherwise the new one, which replaces every earlier one.
   * A new code that was sent also replaces an undelivered one. One lock per
   * email makes this one step.
   */
  requestPasswordResetCode(
    input: CreateMemberLoginCodeInput,
    rules: PasswordResetCodeRules
  ): Promise<PasswordResetChallengeResult>;
  /** Removes a code whose email could not be sent. */
  deleteLoginCode(id: string): Promise<void>;
  /**
   * Opens a session under the member's row lock, as long as the member is
   * active and the password is still the one the sign-in checked. The
   * member's other sessions stay.
   */
  openSession(input: OpenMemberSessionInput): Promise<OpenMemberSessionResult>;
  isSessionActive(tokenId: string): Promise<boolean>;
  revokeSession(tokenId: string, revokedAt: Date): Promise<void>;
  /** Deletes the sessions and the login codes that expired by these times. */
  deleteExpired(sessionsBy: Date, loginCodesBy: Date): Promise<void>;
}
