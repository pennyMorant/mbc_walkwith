import { randomUUID } from "node:crypto";
import { memberCreateRequestSchema } from "@mbc/api-contracts";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryMemberAuthRepository } from "../src/modules/members/auth/in-memory-member-auth.repository.js";
import type { MemberAuthRepository } from "../src/modules/members/auth/member-auth.repository.js";
import { MemberAuthService } from "../src/modules/members/auth/member-auth.service.js";
import { PostgresMemberAuthRepository } from "../src/modules/members/auth/postgres-member-auth.repository.js";
import { InMemoryMemberRepository } from "../src/modules/members/in-memory-member.repository.js";
import type { MemberRepository } from "../src/modules/members/member.repository.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import { InMemorySettingsRepository } from "../src/modules/settings/in-memory-settings.repository.js";
import { SettingsService } from "../src/modules/settings/settings.service.js";
import { createManagedDb } from "../src/shared/db/client.js";
import {
  memberLoginCodes,
  memberSessions,
  users
} from "../src/shared/db/schema/members.js";
import { testConfig } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const oldPassword = "OldPass123!";
const newPassword = "NewPass123!";
// Both devices of a member at home look the same to the backend.
const device = { ipAddress: "203.0.113.7", userAgent: "Dart/3.9 (dart:io)" };
const minute = 60_000;

type Mail = { email: string; code: string };

type Setup = {
  auth: MemberAuthRepository;
  members: MemberRepository;
  service: MemberAuthService;
  settings: InMemorySettingsRepository;
  mails: Mail[];
  close: () => Promise<void>;
};

const modes: [string, () => Setup][] = [["in memory", inMemory]];
if (testDatabaseUrl) {
  modes.push(["in Postgres", inPostgres]);
}

describe.each(modes)("member sessions and password resets %s", (_, create) => {
  let setup: Setup;
  let email: string;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });
    setup = create();
    email = `auth-session-${randomUUID()}@example.com`;
  });
  afterEach(async () => {
    vi.useRealTimers();
    await setup.close();
  });

  const pass = (ms: number) => vi.setSystemTime(Date.now() + ms);
  const login = (password = oldPassword) =>
    setup.service.login({ email, password }, device);
  const isSignedIn = (accessToken: string) =>
    setup.service.verifyAccessToken(accessToken).then(
      () => true,
      () => false
    );

  /** Registers the member; without a code nobody proves the email. */
  async function register(verified = true) {
    if (!verified) {
      await setup.settings.update("member.requireEmailVerification", {
        value: false
      });
    }
    const result = await setup.service.register(
      { email, password: oldPassword },
      device
    );
    if (result.status === "signed_in") {
      return result.session;
    }
    if (result.status !== "pending_email_verification") {
      throw new Error("expected a verification code");
    }
    const session = await setup.service.verifyCode(
      {
        challengeId: result.codeRequest.challengeId,
        code: setup.mails.at(-1)!.code
      },
      device
    );
    if (!("accessToken" in session)) {
      throw new Error("expected a session");
    }
    return session;
  }

  async function requestReset(address = email) {
    const result = await setup.service.requestPasswordReset({ email: address });
    if (result.status !== "accepted") {
      throw new Error("expected a password reset challenge");
    }
    return result.response;
  }

  const confirm = (challengeId: string, code: string) =>
    setup.service.confirmPasswordReset({
      challengeId,
      code,
      password: newPassword
    });

  async function useUpAttempts(challengeId: string) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(confirm(challengeId, "000000")).rejects.toMatchObject({
        code: "member_login_code_invalid"
      });
    }
  }

  it("keeps the other devices signed in until sign-out, reset or expiry", async () => {
    await register();
    const phone = await login();
    const tablet = await login();
    expect(await isSignedIn(phone.accessToken)).toBe(true);
    expect(await isSignedIn(tablet.accessToken)).toBe(true);

    const { tokenId } = await setup.service.verifyAccessToken(
      tablet.accessToken
    );
    await setup.service.logout(tokenId);
    expect(await isSignedIn(tablet.accessToken)).toBe(false);
    expect(await isSignedIn(phone.accessToken)).toBe(true);

    const { challengeId } = await requestReset();
    await confirm(challengeId, setup.mails.at(-1)!.code);
    expect(await isSignedIn(phone.accessToken)).toBe(false);

    const later = await login(newPassword);
    pass(31 * 24 * 60 * minute);
    expect(await isSignedIn(later.accessToken)).toBe(false);
  });

  it("opens no session for a password replaced while it was checked", async () => {
    await register();
    const { challengeId } = await requestReset();
    const code = setup.mails.at(-1)!.code;
    // The login has matched the old password when it reads the member.
    const findMember = setup.auth.findMemberById.bind(setup.auth);
    vi.spyOn(setup.auth, "findMemberById").mockImplementationOnce(
      async (id) => {
        await confirm(challengeId, code);
        return findMember(id);
      }
    );
    await expect(login()).rejects.toMatchObject({
      code: "member_credentials_invalid"
    });
    await expect(login(newPassword)).resolves.toMatchObject({
      member: { email }
    });
  });

  it("opens no session for a member disabled while the password was checked", async () => {
    await register();
    const findMember = setup.auth.findMemberById.bind(setup.auth);
    vi.spyOn(setup.auth, "findMemberById").mockImplementationOnce(
      async (id) => {
        const member = await findMember(id);
        await setup.members.update(id, { status: "blocked" });
        return member;
      }
    );
    await expect(login()).rejects.toMatchObject({
      code: "member_account_inactive"
    });
  });

  it("sends a new reset code after the resend time, replacing the old one", async () => {
    await register();
    const mailsBefore = setup.mails.length;
    const first = await requestReset();
    const firstCode = setup.mails.at(-1)!.code;
    pass(minute - 1000);
    expect((await requestReset()).challengeId).toBe(first.challengeId);
    expect(setup.mails).toHaveLength(mailsBefore + 1);

    pass(2000);
    const second = await requestReset();
    expect(second.challengeId).not.toBe(first.challengeId);
    expect(second.expiresInSeconds).toBe(600);
    expect(setup.mails).toHaveLength(mailsBefore + 2);
    await expect(confirm(first.challengeId, firstCode)).rejects.toMatchObject({
      code: "member_login_code_invalid"
    });
    await confirm(second.challengeId, setup.mails.at(-1)!.code);
    await login(newPassword);
  });

  it("sends a new reset code at once when the guesses are used up", async () => {
    await register();
    const first = await requestReset();
    await useUpAttempts(first.challengeId);
    const second = await requestReset();
    expect(second.challengeId).not.toBe(first.challengeId);
    await confirm(second.challengeId, setup.mails.at(-1)!.code);
    await login(newPassword);
  });

  it("answers for an email nobody has like for a member's", async () => {
    await register();
    const unknown = `auth-unknown-${randomUUID()}@example.com`;
    const answers = async (address: string) => {
      const seen: unknown[] = [];
      const ids: string[] = [];
      const ask = async () => {
        const result = await setup.service.requestPasswordReset({
          email: address
        });
        if (result.status === "limited") {
          seen.push(result);
          return;
        }
        const { challengeId, devCode: _, maskedEmail: __, ...rest } =
          result.response;
        if (!ids.includes(challengeId)) {
          ids.push(challengeId);
        }
        seen.push({ challenge: ids.indexOf(challengeId), ...rest });
      };
      const start = Date.now();
      await ask();
      pass(30_000);
      await ask();
      pass(31_000);
      await ask();
      for (let code = 0; code < 4; code += 1) {
        await useUpAttempts(ids.at(-1)!);
        await ask();
      }
      vi.setSystemTime(start);
      return seen;
    };
    const known = await answers(email);
    expect(known).toHaveLength(7);
    expect(await answers(unknown)).toEqual(known);
    expect(setup.mails.some((mail) => mail.email === unknown)).toBe(false);
  });

  it("makes at most five reset codes an hour, 25 guesses", async () => {
    await register();
    for (let code = 0; code < 5; code += 1) {
      await useUpAttempts((await requestReset()).challengeId);
    }
    await expect(
      setup.service.requestPasswordReset({ email })
    ).resolves.toMatchObject({
      status: "limited",
      decision: { allowed: false, limit: 5, retryAfterSeconds: 3600 }
    });
    pass(60 * minute);
    const { challengeId } = await requestReset();
    await confirm(challengeId, setup.mails.at(-1)!.code);
  });

  it("counts no reset code whose email could not be sent", async () => {
    await register();
    const push = vi.spyOn(setup.mails, "push").mockImplementation(() => {
      throw new Error("synthetic mail outage");
    });
    for (let attempt = 0; attempt < 6; attempt += 1) {
      await expect(requestReset()).rejects.toThrow("synthetic mail outage");
    }
    push.mockRestore();
    const { challengeId } = await requestReset();
    await confirm(challengeId, setup.mails.at(-1)!.code);
  });

  it("clears the password and sessions of whoever registered an email they never proved", async () => {
    const stranger = await register(false);
    const owner = await setup.service.signInWithFirebase(
      { idToken: email },
      device
    );
    if (owner.status !== "signed_in") {
      throw new Error("expected a session");
    }
    expect(owner.session.member.id).toBe(stranger.member.id);
    expect(await isSignedIn(stranger.accessToken)).toBe(false);
    expect(await isSignedIn(owner.session.accessToken)).toBe(true);
    await expect(login()).rejects.toMatchObject({
      code: "member_credentials_invalid"
    });
  });

  it.each(["registration", "password reset"])(
    "keeps the password of a member who proved the email by %s",
    async (proof) => {
      const session = await register(proof === "registration");
      let password = oldPassword;
      if (proof === "password reset") {
        const { challengeId } = await requestReset();
        await confirm(challengeId, setup.mails.at(-1)!.code);
        password = newPassword;
      }
      await setup.service.signInWithFirebase({ idToken: email }, device);
      await login(password);
      expect(await isSignedIn(session.accessToken)).toBe(
        proof === "registration"
      );
    }
  );

  it("counts an email an admin changed as unproved", async () => {
    const session = await register();
    email = `auth-changed-${randomUUID()}@example.com`;
    await setup.members.update(session.member.id, { email });
    await setup.service.signInWithFirebase({ idToken: email }, device);
    expect(await isSignedIn(session.accessToken)).toBe(false);
    await expect(login()).rejects.toMatchObject({
      code: "member_credentials_invalid"
    });
  });

  it("restores the password and sessions when the link's audit fails", async () => {
    const session = await register(false);
    await expect(
      setup.auth.resolveExternalIdentity(
        {
          provider: "google",
          providerSubject: `google-${email}`,
          email,
          newMember: null
        },
        () => {
          throw new Error("synthetic audit failure");
        }
      )
    ).rejects.toThrow("synthetic audit failure");
    expect(await isSignedIn(session.accessToken)).toBe(true);
    await login();
  });
});

it("deletes expired sessions and codes in memory, and keeps the others", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });
  try {
    const { auth, service } = inMemory();
    const now = Date.now();
    await auth.createLoginCode(loginCode("expired", now + 10 * minute));
    await auth.createLoginCode(loginCode("counted", now + 90 * minute));
    vi.setSystemTime(now + 80 * minute);
    await service.deleteExpired();
    await expect(auth.findLoginCodeById("expired")).resolves.toBeNull();
    await expect(auth.findLoginCodeById("counted")).resolves.not.toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it.runIf(testDatabaseUrl)(
  "deletes expired sessions and codes in Postgres, and keeps the others",
  async () => {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    const { service, auth, members, close: closeSetup } = inPostgres();
    const email = `auth-cleanup-${randomUUID()}@example.com`;
    try {
      const member = await members.create(
        memberCreateRequestSchema
          .omit({ clientRequestId: true })
          .parse({ email, displayName: "Synthetic Cleanup Member" })
      );
      const session = (tokenId: string, expiresAt: number) =>
        auth.openSession({
          ...device,
          userId: member.id,
          tokenId,
          expiresAt: new Date(expiresAt),
          checkedPasswordHash: null
        });
      const now = Date.now();
      const kept = randomUUID();
      await session(randomUUID(), now - minute);
      await session(kept, now + minute);
      const counted = randomUUID();
      await auth.createLoginCode({
        ...loginCode(randomUUID(), now - 61 * minute),
        email
      });
      await auth.createLoginCode({
        ...loginCode(counted, now - 59 * minute),
        email
      });
      await service.deleteExpired();
      await expect(
        db
          .select({ tokenId: memberSessions.tokenId })
          .from(memberSessions)
          .where(eq(memberSessions.userId, member.id))
      ).resolves.toEqual([{ tokenId: kept }]);
      await expect(
        db
          .select({ id: memberLoginCodes.id })
          .from(memberLoginCodes)
          .where(eq(memberLoginCodes.email, email))
      ).resolves.toEqual([{ id: counted }]);
    } finally {
      await db.delete(memberLoginCodes).where(eq(memberLoginCodes.email, email));
      await db.delete(users).where(eq(users.email, email));
      await closeSetup();
      await close();
    }
  }
);

function loginCode(id: string, expiresAt: number) {
  return {
    id,
    email: "auth-cleanup@example.com",
    purpose: "password_reset",
    codeHash: "synthetic-hash",
    createdAt: new Date(expiresAt - 10 * minute),
    expiresAt: new Date(expiresAt)
  };
}

function inMemory(): Setup {
  const audit = new InMemoryAuditRepository();
  const members = new InMemoryMemberRepository(audit);
  return createSetup(
    new InMemoryMemberAuthRepository(members, audit),
    members,
    async () => undefined
  );
}

function inPostgres(): Setup {
  const { db, close } = createManagedDb(testDatabaseUrl!);
  const members = new PostgresMemberRepository(db);
  return createSetup(new PostgresMemberAuthRepository(db, members), members, close);
}

/** The Google sign-in of a test answers for the email given as its token. */
function createSetup(
  auth: MemberAuthRepository,
  members: MemberRepository,
  close: () => Promise<void>
): Setup {
  const settings = new InMemorySettingsRepository(
    new InMemoryAuditRepository()
  );
  const mails: Mail[] = [];
  const service = new MemberAuthService(
    testConfig,
    auth,
    new SettingsService(settings, {
      assertPublicImageReference: async () => undefined
    }),
    {
      sendVerificationCode: async ({ email, code }) => {
        mails.push({ email, code });
      }
    },
    {
      verifyIdToken: async (email) => ({
        provider: "google",
        providerSubject: `google-${email}`,
        email,
        displayName: "Synthetic Owner"
      })
    }
  );
  return { auth, members, service, settings, mails, close };
}
