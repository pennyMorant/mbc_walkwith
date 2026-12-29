import type {
  MemberAuthRegisterRequest,
  MemberAuthRegisterResponse,
  MemberAuthLoginRequest,
  MemberFirebaseAuthRequest,
  MemberFirebaseAuthResponse,
  MemberPasswordResetConfirmRequest,
  MemberPasswordResetRequest,
  MemberAuthRequestCodeResponse,
  MemberAuthSession,
  MemberAuthVerifyCodeRequest,
  MemberAuthVerifyCodeResponse,
  MemberRegistrationSettings
} from "@mbc/api-contracts";
import { randomInt, randomUUID } from "node:crypto";

import type { AppConfig } from "../../../config/env.js";
import type { TokenContext } from "../../admin/auth/admin-auth.service.js";
import {
  memberAccountInactive,
  memberCredentialsInvalid,
  memberEmailVerificationUnavailable,
  memberFirebaseAuthUnavailable,
  memberFirebaseIdentityConflict,
  memberPendingApproval,
  memberFirebaseProviderUnavailable,
  memberFirebaseTokenInvalid,
  memberLoginCodeInvalid,
  memberRegistrationClosed,
  memberRegistrationUnavailable
} from "./member-auth-errors.js";
import type { MemberAuthRepository } from "./member-auth.repository.js";
import type { MemberEmailVerificationProvider } from "./member-email-verification.provider.js";
import {
  FirebaseIdentityProviderUnavailableError,
  InvalidFirebaseTokenError,
  UnverifiedFirebaseEmailError,
  UnsupportedFirebaseProviderError,
  type FirebaseIdentityVerifier,
  type VerifiedFirebaseIdentity
} from "./firebase-identity.verifier.js";
import {
  hashMemberAuthCode,
  maskMemberEmail,
  maxMemberAuthCodeAttempts,
  memberAuthCodeExpiresInSeconds,
  memberAuthCodeResendAfterSeconds,
  memberLoginCodeWindowSeconds
} from "./member_auth_code.js";
import {
  loginCodesLimitedUntil,
  memberLoginCodeCap,
  type MemberLoginCodesLimited
} from "./member_login_code_rules.js";
import type { MemberAuthLogger } from "./member_code_mailer.js";
import {
  MemberAuthSessionService,
  type VerifiedMemberAccessToken
} from "./member_auth_session.service.js";
import { MemberAccountDeletionService } from "./member_account_deletion.service.js";
import {
  MemberCodeChallenges,
  type MemberCodeRequestResult
} from "./member_code_challenges.js";
import { MemberPasswordResetService } from "./member_password_reset.service.js";
import {
  displayNameFromEmail,
  normalizeMemberEmail,
  registrationMemberInput
} from "./member_registration_input.js";
import type { SettingsService } from "../../settings/settings.service.js";
import { memberIdentityAudit } from "../member_audit.js";
import {
  hashPassword,
  verifyPassword
} from "../../../shared/security/password-hasher.js";

export class MemberAuthService {
  private readonly sessions: MemberAuthSessionService;
  private readonly codeChallenges: MemberCodeChallenges;
  private readonly passwordReset: MemberPasswordResetService;
  readonly accountDeletion: MemberAccountDeletionService;

  constructor(
    private readonly config: AppConfig,
    private readonly repository: MemberAuthRepository,
    private readonly settingsService: SettingsService,
    logger: MemberAuthLogger,
    private readonly emailVerificationProvider?: MemberEmailVerificationProvider,
    private readonly firebaseIdentityVerifier?: FirebaseIdentityVerifier
  ) {
    this.sessions = new MemberAuthSessionService(config, repository);
    this.codeChallenges = new MemberCodeChallenges(
      config,
      repository,
      logger,
      emailVerificationProvider
    );
    this.passwordReset = new MemberPasswordResetService(
      repository,
      this.codeChallenges
    );
    this.accountDeletion = new MemberAccountDeletionService(
      repository,
      this.codeChallenges
    );
  }

  async getRegistrationSettings(): Promise<MemberRegistrationSettings> {
    const [mode, requireEmailVerification, requireAdminApproval, helpText] =
      await Promise.all([
        this.settingValue("member.registrationMode", "open"),
        this.settingValue("member.requireEmailVerification", true),
        this.settingValue("member.requireAdminApproval", true),
        this.settingValue("member.registrationHelpText", "")
      ]);
    return {
      mode: mode === "closed" || mode === "admin_only" ? mode : "open",
      requireEmailVerification: Boolean(requireEmailVerification),
      requireAdminApproval: Boolean(requireAdminApproval),
      helpText: typeof helpText === "string" ? helpText : ""
    };
  }

  async register(
    input: MemberAuthRegisterRequest,
    context: TokenContext
  ): Promise<MemberAuthRegisterResponse | MemberLoginCodesLimited> {
    const settings = await this.getRegistrationSettings();
    const email = normalizeMemberEmail(input.email);
    if (settings.mode !== "open") {
      throw memberRegistrationClosed(settings.mode);
    }
    const existingMember = await this.repository.findMemberByEmail(email);
    if (existingMember) {
      throw memberRegistrationUnavailable();
    }
    const displayName =
      input.displayName?.trim() || displayNameFromEmail(email);
    const passwordHash = await hashPassword(input.password);

    if (settings.requireEmailVerification) {
      if (!this.emailVerificationProvider) {
        throw memberEmailVerificationUnavailable();
      }
      const verification = await this.createRegistrationCode({
        email,
        displayName: input.displayName?.trim() || null,
        passwordHash
      });
      if (verification.status === "limited") {
        return verification;
      }
      try {
        await this.emailVerificationProvider.sendVerificationCode({
          email,
          code: verification.code,
          expiresInSeconds: memberAuthCodeExpiresInSeconds,
          purpose: "registration"
        });
      } catch (error) {
        await this.repository.deleteLoginCode(verification.response.challengeId);
        throw error;
      }
      return {
        status: "pending_email_verification",
        codeRequest: verification.response,
        registrationSettings: settings
      };
    }

    const creation = await this.repository.createMemberWithPassword({
      member: registrationMemberInput(
        email,
        displayName,
        settings.requireAdminApproval
      ),
      passwordHash,
      passwordUpdatedAt: new Date(),
      emailVerified: false
    });
    if (creation.status === "email_conflict") {
      throw memberRegistrationUnavailable();
    }
    const member = creation.member;
    if (member.status !== "active") {
      return {
        status: "pending_approval",
        member,
        registrationSettings: settings
      };
    }
    return {
      status: "signed_in",
      session: await this.sessions.createSession(member, context, passwordHash),
      registrationSettings: settings
    };
  }

  async login(
    input: MemberAuthLoginRequest,
    context: TokenContext
  ): Promise<MemberAuthSession> {
    const email = normalizeMemberEmail(input.email);
    const credential = await this.repository.findPasswordCredentialByEmail(
      email
    );
    if (!credential?.passwordHash) {
      throw memberCredentialsInvalid();
    }
    if (!(await verifyPassword(input.password, credential.passwordHash))) {
      throw memberCredentialsInvalid();
    }
    const member = await this.repository.findMemberById(credential.userId);
    if (member?.status === "pending") throw memberPendingApproval();
    if (!member || member.status !== "active") {
      throw memberAccountInactive();
    }
    return this.sessions.createSession(
      member,
      context,
      credential.passwordHash
    );
  }

  async signInWithFirebase(
    input: MemberFirebaseAuthRequest,
    context: TokenContext
  ): Promise<MemberFirebaseAuthResponse> {
    if (!this.firebaseIdentityVerifier) {
      throw memberFirebaseAuthUnavailable();
    }
    let identity: VerifiedFirebaseIdentity;
    try {
      identity = await this.firebaseIdentityVerifier.verifyIdToken(
        input.idToken
      );
    } catch (error) {
      const reason =
        error instanceof UnsupportedFirebaseProviderError
          ? "unsupported_provider"
          : error instanceof UnverifiedFirebaseEmailError
            ? "email_unverified"
            : error instanceof InvalidFirebaseTokenError
              ? error.reason
              : null;
      if (error instanceof FirebaseIdentityProviderUnavailableError) {
        throw memberFirebaseProviderUnavailable(error.reason);
      }
      if (reason === null) {
        throw memberFirebaseProviderUnavailable("unexpected_verifier_failure");
      }
      throw memberFirebaseTokenInvalid(reason);
    }

    const settings = await this.getRegistrationSettings();
    const email = normalizeMemberEmail(identity.email);
    const newMember =
      settings.mode === "open"
        ? registrationMemberInput(
            email,
            identity.displayName ?? displayNameFromEmail(email),
            settings.requireAdminApproval
          )
        : null;
    // A new identity is audited in its transaction, with the member it
    // creates or links.
    const resolution = await this.repository.resolveExternalIdentity(
      {
        provider: identity.provider,
        providerSubject: identity.providerSubject,
        email,
        newMember
      },
      memberIdentityAudit
    );
    if (resolution.status === "registration_closed") {
      throw memberRegistrationClosed(settings.mode);
    }
    if (resolution.status === "identity_conflict") {
      throw memberFirebaseIdentityConflict();
    }
    if (resolution.member.status === "pending") {
      return {
        status: "pending_approval",
        member: resolution.member,
        provider: identity.provider,
        registrationSettings: settings
      };
    }
    if (resolution.member.status !== "active") {
      throw memberAccountInactive();
    }
    return {
      status: "signed_in",
      session: await this.sessions.createSession(
        resolution.member,
        context,
        null
      ),
      provider: identity.provider,
      registrationSettings: settings
    };
  }

  requestPasswordReset(
    input: MemberPasswordResetRequest
  ): Promise<MemberCodeRequestResult> {
    return this.passwordReset.requestPasswordReset(input);
  }

  confirmPasswordReset(
    input: MemberPasswordResetConfirmRequest
  ): Promise<{ accepted: true }> {
    return this.passwordReset.confirmPasswordReset(input);
  }

  /** The email a code challenge was sent to; null for an unknown one. */
  async challengeEmail(challengeId: string): Promise<string | null> {
    const code = await this.repository.findLoginCodeById(challengeId);
    return code?.email ?? null;
  }

  async verifyCode(
    input: MemberAuthVerifyCodeRequest,
    context: TokenContext
  ): Promise<MemberAuthVerifyCodeResponse> {
    const loginCode = await this.repository.findLoginCodeById(
      input.challengeId
    );
    if (!loginCode) {
      throw memberLoginCodeInvalid();
    }
    const now = new Date();
    const settings = await this.getRegistrationSettings();
    if (settings.mode !== "open") {
      throw memberRegistrationClosed(settings?.mode ?? "closed");
    }
    const email = normalizeMemberEmail(loginCode.email);
    const completion = await this.repository.completeRegistration({
      challengeId: loginCode.id,
      completedAt: now,
      codeHash: hashMemberAuthCode(
        this.config.appUserAuthSecret,
        loginCode.id,
        loginCode.email,
        input.code
      ),
      maxFailedAttempts: maxMemberAuthCodeAttempts,
      member: registrationMemberInput(
        email,
        loginCode.displayName ??
          input.displayName ??
          displayNameFromEmail(email),
        settings.requireAdminApproval
      )
    });
    if (completion.status === "challenge_invalid") {
      throw memberLoginCodeInvalid();
    }
    if (completion.status === "email_conflict") {
      throw memberRegistrationUnavailable();
    }
    const member = completion.member;

    if (member.status !== "active") {
      if (settings.requireAdminApproval) {
        return {
          status: "pending_approval",
          member,
          registrationSettings: settings
        };
      }
      throw memberAccountInactive();
    }

    return this.sessions.createSession(member, context, loginCode.passwordHash);
  }

  verifyAccessToken(token: string): Promise<VerifiedMemberAccessToken> {
    return this.sessions.verifyAccessToken(token);
  }

  logout(tokenId: string): Promise<void> {
    return this.sessions.logout(tokenId);
  }

  /** Waits for the emails being sent, when the app closes. */
  stop(): Promise<void> {
    return this.codeChallenges.stop();
  }

  /**
   * Deletes what no longer signs anyone in: expired sessions, and login codes
   * past the hour in which they count for their email's next one.
   */
  deleteExpired(now = new Date()): Promise<void> {
    return this.repository.deleteExpired(
      now,
      new Date(now.getTime() - memberLoginCodeWindowSeconds * 1000)
    );
  }

  private async createRegistrationCode(input: {
    email: string;
    displayName: string | null;
    passwordHash: string;
  }): Promise<
    | {
        status: "created";
        code: string;
        response: MemberAuthRequestCodeResponse;
      }
    | MemberLoginCodesLimited
  > {
    const email = normalizeMemberEmail(input.email);
    const challengeId = randomUUID();
    const code = randomInt(100000, 1000000).toString();
    const createdAt = new Date();
    const creation = await this.repository.createLoginCode(
      {
        id: challengeId,
        email,
        purpose: "registration_email_verification",
        displayName: input.displayName,
        passwordHash: input.passwordHash,
        codeHash: hashMemberAuthCode(
          this.config.appUserAuthSecret,
          challengeId,
          email,
          code
        ),
        createdAt,
        expiresAt: new Date(
          createdAt.getTime() + memberAuthCodeExpiresInSeconds * 1000
        )
      },
      memberLoginCodeCap(createdAt)
    );
    if (creation.status === "limited") {
      return loginCodesLimitedUntil(creation.retryAt, createdAt);
    }

    return {
      status: "created",
      code,
      response: {
        accepted: true,
        challengeId,
        delivery: "email",
        maskedEmail: maskMemberEmail(email),
        expiresInSeconds: memberAuthCodeExpiresInSeconds,
        resendAfterSeconds: memberAuthCodeResendAfterSeconds,
        ...(this.config.nodeEnv === "production"
          ? {}
          : { devCode: code })
      }
    };
  }

  private async settingValue(key: string, fallback: unknown) {
    const setting = await this.settingsService.getByKey(key);
    return setting?.value ?? fallback;
  }
}
