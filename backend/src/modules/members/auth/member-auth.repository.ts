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

/** How many codes of one purpose an email may have. */
export type MemberLoginCodeCap = {
  // Codes created after this count towards maxCodes.
  countedSince: Date;
  maxCodes: number;
};

export type CreateMemberLoginCodeResult =
  | { status: "created"; code: MemberLoginCodeRecord }
  // Too many codes: the next one may be made at retryAt.
  | { status: "limited"; retryAt: Date };

/** What a code emailed to someone who is not signed in lets them do. */
export type MemberCodePurpose = "password_reset" | "account_deletion";

export type RequestMemberCodeInput = {
  id: string;
  email: string;
  purpose: MemberCodePurpose;
  // The hash of the code to send, for the challenge it is sent with; null
  // when the email gets none.
  codeHashFor: ((challengeId: string) => string) | null;
  createdAt: Date;
  expiresAt: Date;
};

/** How often one may ask for another code. */
export type MemberCodeRules = MemberLoginCodeCap & {
  // A usable code created after this is still the answer.
  resendBefore: Date;
  maxFailedAttempts: number;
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

/** A code entered for a challenge, by its hash. */
export type MemberCodeProof = {
  challengeId: string;
  completedAt: Date;
  codeHash: string;
  maxFailedAttempts: number;
};

export type CompleteMemberPasswordResetInput = MemberCodeProof & {
  passwordHash: string;
};

export type MemberCredentialCreationResult =
  | { status: "created"; member: MemberProfile }
  | { status: "email_conflict" };

export type MemberRegistrationCompletionResult =
  | MemberCredentialCreationResult
  | { status: "challenge_invalid" };

export type MemberCodeCompletionResult =
  | { status: "completed" }
  | { status: "challenge_invalid" };

export type MemberCodeChallengeResult =
  | {
      status: "accepted";
      code: MemberLoginCodeRecord;
      // Whether the challenge now has this request's code, to be sent.
      codeIsNew: boolean;
    }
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
  ): Promise<MemberCodeCompletionResult>;
  /**
   * Deletes the member's account, with its sign-ins, sessions, devices and
   * what they wrote or signed up for; gifts and annual statements stay. The
   * audit row commits with it. False when there is no such member.
   */
  deleteAccount(
    memberId: string,
    audit: AuditLogBuilder<string>
  ): Promise<boolean>;
  /** The same for the member whose email the code was sent to. */
  completeAccountDeletion(
    proof: MemberCodeProof,
    audit: AuditLogBuilder<string>
  ): Promise<MemberCodeCompletionResult>;
  /** Creates a code unless the email has its share. One step per email. */
  createLoginCode(
    input: CreateMemberLoginCodeInput,
    cap: MemberLoginCodeCap
  ): Promise<CreateMemberLoginCodeResult>;
  findLoginCodeById(id: string): Promise<MemberLoginCodeRecord | null>;
  /**
   * The email's current challenge of the purpose while it can be used and was
   * made recently, otherwise the new one, which replaces every earlier one.
   * A current challenge whose code was never delivered gets this request's
   * code. One lock per email makes this one step.
   */
  requestMemberCode(
    input: RequestMemberCodeInput,
    rules: MemberCodeRules
  ): Promise<MemberCodeChallengeResult>;
  /**
   * Records that the challenge's code could not be sent, unless it has
   * another one by now: the next request sends a new code for it.
   */
  markLoginCodeUndelivered(id: string, codeHash: string): Promise<void>;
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
