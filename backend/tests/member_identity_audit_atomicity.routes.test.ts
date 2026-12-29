import {
  auditLogListResponseSchema,
  memberFirebaseAuthResponseSchema,
  memberListResponseSchema,
  type MemberFederatedAuthProvider
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

// The verifier the app builds trusts the token it is given: a token here is
// `provider|subject|email`, a synthetic identity Firebase would have
// verified.
vi.mock(
  "../src/modules/members/auth/firebase-identity.verifier.js",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("../src/modules/members/auth/firebase-identity.verifier.js")
      >();
    return {
      ...original,
      createFirebaseIdentityVerifier: () => ({
        async verifyIdToken(idToken: string) {
          const [provider, providerSubject, email] = idToken.split("|");
          return {
            provider: provider as MemberFederatedAuthProvider,
            providerSubject: providerSubject!,
            email: email!,
            displayName: "Synthetic Identity Member"
          };
        }
      })
    };
  }
);

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

type IdentityChange = {
  change: string;
  action: string;
  provider: MemberFederatedAuthProvider;
  providerSubject: string;
  email: string;
  // Whether the member signed up with a password before the first sign-in.
  existingMember: boolean;
};

/**
 * A first external sign-in links the identity, creating the member when
 * there is none, in one transaction with its audit row. When the audit
 * write fails, the request answers a retryable 500 and leaves no identity
 * and no member it created; the retry links the identity once and audits it
 * once.
 */
const identityChanges: IdentityChange[] = [
  {
    change: "a first sign-in that creates the member",
    action: "member.identity.create_with_member",
    provider: "google",
    providerSubject: "synthetic-google-subject",
    email: "identity-created@example.com",
    existingMember: false
  },
  {
    change: "a first sign-in that links an existing member",
    action: "member.identity.link",
    provider: "apple",
    providerSubject: "synthetic-apple-subject",
    email: "identity-linked@example.com",
    existingMember: true
  }
];

describe("member identity audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(identityChanges)(
    "rolls $change back with its failed audit and audits the retry once",
    async (identity) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const admin = await login(app);
      const existingMemberId = identity.existingMember
        ? (
            await loginMember(app, {
              email: identity.email,
              displayName: "Synthetic Password Member"
            })
          ).memberId
        : null;
      const membersBefore = identity.existingMember ? [identity.email] : [];
      const signIn = () =>
        app.inject({
          method: "POST",
          url: "/v1/member/auth/firebase",
          payload: {
            idToken: [
              identity.provider,
              identity.providerSubject,
              identity.email
            ].join("|")
          }
        });

      const auditWrite = vi
        .spyOn(InMemoryAuditRepository.prototype, "record")
        .mockRejectedValueOnce(new Error("audit store unavailable"));
      const failed = await signIn();
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error).toMatchObject({ retryable: true });
      auditWrite.mockRestore();
      expect(await memberEmails(app, admin.accessToken, identity.email)).toEqual(
        membersBefore
      );
      expect(await auditRows(app, admin.accessToken, identity.action)).toEqual(
        []
      );

      const retried = expectResponseData(
        await signIn(),
        memberFirebaseAuthResponseSchema,
        "member Firebase sign-in"
      );
      if (retried.status !== "signed_in") {
        throw new Error("expected a signed-in member");
      }
      const memberId = retried.session.member.id;
      if (existingMemberId) {
        expect(memberId).toBe(existingMemberId);
      }
      expect(await memberEmails(app, admin.accessToken, identity.email)).toEqual(
        [identity.email]
      );
      const rows = await auditRows(app, admin.accessToken, identity.action);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        actorUserId: memberId,
        resourceId: `${memberId}:${identity.provider}`,
        beforeJson: null,
        afterJson: {
          provider: identity.provider,
          memberCreated: !identity.existingMember,
          passwordCleared: false
        }
      });
      const serialized = JSON.stringify(rows);
      expect(serialized).not.toContain(identity.email);
      expect(serialized).not.toContain(identity.providerSubject);

      // The identity is linked now: signing in again audits nothing.
      const again = expectResponseData(
        await signIn(),
        memberFirebaseAuthResponseSchema,
        "member Firebase sign-in again"
      );
      expect(again).toMatchObject({
        status: "signed_in",
        session: { member: { id: memberId } }
      });
      expect(
        await auditRows(app, admin.accessToken, identity.action)
      ).toHaveLength(1);

      await harness.close();
    }
  );
});

async function memberEmails(app: TestApp, adminToken: string, email: string) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/members?query=${encodeURIComponent(email)}`,
      headers: authorization(adminToken)
    }),
    memberListResponseSchema,
    "identity member list"
  ).items.map((member) => member.email);
}

async function auditRows(app: TestApp, adminToken: string, action: string) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: "/v1/admin/audit-logs?resourceType=member_external_identity&limit=50",
      headers: authorization(adminToken)
    }),
    auditLogListResponseSchema,
    "member identity audit"
  ).items.filter((row) => row.action === action);
}

function authorization(token: string) {
  return { authorization: `Bearer ${token}` };
}
