import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryMemberAuthRepository } from "../src/modules/members/auth/in-memory-member-auth.repository.js";
import type {
  CreateMemberLoginCodeInput,
  MemberAuthRepository
} from "../src/modules/members/auth/member-auth.repository.js";
import { MemberAuthService } from "../src/modules/members/auth/member-auth.service.js";
import type { MemberEmailVerificationProvider } from "../src/modules/members/auth/member-email-verification.provider.js";
import { memberLoginCodeCap } from "../src/modules/members/auth/member_login_code_rules.js";
import { PostgresMemberAuthRepository } from "../src/modules/members/auth/postgres-member-auth.repository.js";
import { InMemoryMemberRepository } from "../src/modules/members/in-memory-member.repository.js";
import type { MemberRepository } from "../src/modules/members/member.repository.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import { InMemoryPushRepository } from "../src/modules/notifications/in-memory-push.repository.js";
import { PostgresPushRepository } from "../src/modules/notifications/postgres-push.repository.js";
import type { PushRepository } from "../src/modules/notifications/push.repository.js";
import { InMemorySettingsRepository } from "../src/modules/settings/in-memory-settings.repository.js";
import { SettingsService } from "../src/modules/settings/settings.service.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { testConfig } from "./route_test_harness.js";

export const testDatabaseUrl = process.env.TEST_DATABASE_URL;

/** Every device of a member at home looks the same to the backend. */
export const authTestDevice = {
  ipAddress: "203.0.113.7",
  userAgent: "Dart/3.9 (dart:io)"
};

/** Stores a login code as a request made now would. */
export function seedLoginCode(
  auth: MemberAuthRepository,
  code: CreateMemberLoginCodeInput
) {
  return auth.createLoginCode(code, memberLoginCodeCap(new Date()));
}

type Mail = { email: string; code: string };

export type MemberAuthSetup = {
  auth: MemberAuthRepository;
  members: MemberRepository;
  push: PushRepository;
  service: MemberAuthService;
  settings: InMemorySettingsRepository;
  /** The codes sent; a test replaces the mailer to fail or to wait. */
  mails: Mail[];
  mailer: MemberEmailVerificationProvider;
  warnings: unknown[][];
  close: () => Promise<void>;
};

export const memberAuthModes: [string, () => MemberAuthSetup][] = [
  ["in memory", inMemoryMemberAuth],
  ...(testDatabaseUrl
    ? [["in Postgres", inPostgresMemberAuth] as [string, () => MemberAuthSetup]]
    : [])
];

export function inMemoryMemberAuth(): MemberAuthSetup {
  const audit = new InMemoryAuditRepository();
  const members = new InMemoryMemberRepository(audit);
  const push = new InMemoryPushRepository(members);
  return createSetup({
    auth: new InMemoryMemberAuthRepository(members, audit, push),
    members,
    push,
    close: async () => undefined
  });
}

export function inPostgresMemberAuth(): MemberAuthSetup {
  const { db, close } = createManagedDb(testDatabaseUrl!);
  const members = new PostgresMemberRepository(db);
  return createSetup({
    auth: new PostgresMemberAuthRepository(db, members),
    members,
    push: new PostgresPushRepository(db),
    close
  });
}

/** The Google sign-in of a test answers for the email given as its token. */
function createSetup(
  stores: Pick<MemberAuthSetup, "auth" | "members" | "push" | "close">
): MemberAuthSetup {
  const settings = new InMemorySettingsRepository(
    new InMemoryAuditRepository()
  );
  const mails: Mail[] = [];
  const mailer: MemberEmailVerificationProvider = {
    sendVerificationCode: async ({ email, code }) => {
      mails.push({ email, code });
    }
  };
  const warnings: unknown[][] = [];
  const service = new MemberAuthService(
    testConfig,
    stores.auth,
    new SettingsService(settings, {
      assertPublicImageReference: async () => undefined
    }),
    { warn: (...entry: unknown[]) => warnings.push(entry) },
    mailer,
    {
      verifyIdToken: async (email) => ({
        provider: "google",
        providerSubject: `google-${email}`,
        email,
        displayName: "Synthetic Owner"
      })
    }
  );
  return { ...stores, service, settings, mails, mailer, warnings };
}
