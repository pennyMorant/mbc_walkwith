import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InMemoryPushRepository } from "../src/modules/notifications/in-memory-push.repository.js";
import { isPostgresPushDeviceConflict } from "../src/modules/notifications/postgres_notification_errors.js";
import {
  authTestDevice,
  memberAuthModes,
  type MemberAuthSetup
} from "./member_auth_test_harness.js";
import { buildTestApp, loginMember } from "./route_test_harness.js";

const password = "OldPass123!";

function registration(installationId: string, pushToken = randomUUID()) {
  return {
    installationId,
    pushToken,
    platform: "ios" as const,
    provider: "fcm" as const,
    permissionStatus: "authorized" as const,
    locale: "en" as const,
    appVersion: null
  };
}

describe.each(memberAuthModes)("a member's push devices %s", (_, create) => {
  let setup: MemberAuthSetup;
  let email: string;
  let userId: string;

  beforeEach(async () => {
    setup = create();
    email = `auth-devices-${randomUUID()}@example.com`;
    await setup.settings.update("member.requireEmailVerification", {
      value: false
    });
    const result = await setup.service.register(
      { email, password },
      authTestDevice
    );
    if (result.status !== "signed_in") {
      throw new Error("expected a session");
    }
    userId = result.session.member.id;
  });
  afterEach(async () => {
    vi.useRealTimers();
    await setup.close();
  });

  /** Whom a push for this audience reaches on the installation. */
  async function reached(
    installationId: string,
    audience: "public" | "members" = "public"
  ) {
    return (await setup.push.listActiveTargets({ audience }))
      .filter((target) => target.device.installationId === installationId)
      .map((target) => [target.userId, target.device.pushToken]);
  }

  async function requestReset() {
    const request = await setup.service.requestPasswordReset({ email });
    if (request.status !== "accepted") {
      throw new Error("expected a password reset challenge");
    }
    const { challengeId } = request.response;
    const { code } = setup.mails.at(-1)!;
    return () =>
      setup.service.confirmPasswordReset({
        challengeId,
        code,
        password: "NewPass123!"
      });
  }

  async function resetPassword() {
    const confirm = await requestReset();
    await confirm();
  }

  const linkGoogle = () =>
    setup.service.signInWithFirebase({ idToken: email }, authTestDevice);

  it.each([
    ["a password reset", resetPassword],
    ["linking an account whose email nobody proved", linkGoogle]
  ])("are guest devices after %s, until they sign in again", async (__, end) => {
    const [phone, tablet] = [
      registration(randomUUID()),
      registration(randomUUID())
    ];
    const own = await setup.push.upsertMemberDevice({ ...phone, userId });
    await setup.push.upsertMemberDevice({ ...tablet, userId });

    await end();

    for (const device of [phone, tablet]) {
      expect(await reached(device.installationId)).toEqual([
        [null, device.pushToken]
      ]);
      expect(await reached(device.installationId, "members")).toEqual([]);
    }
    const again = await setup.push.upsertMemberDevice({ ...phone, userId });
    expect(again.id).toBe(own.id);
    expect(await reached(phone.installationId)).toEqual([
      [userId, phone.pushToken]
    ]);
  });

  it("stay the member's when linking an account whose email was proved", async () => {
    await resetPassword();
    const phone = registration(randomUUID());
    await setup.push.upsertMemberDevice({ ...phone, userId });
    await linkGoogle();
    expect(await reached(phone.installationId)).toEqual([
      [userId, phone.pushToken]
    ]);
  });

  it("stay the member's when the link's audit fails", async () => {
    const phone = registration(randomUUID());
    await setup.push.upsertMemberDevice({ ...phone, userId });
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
    expect(await reached(phone.installationId)).toEqual([
      [userId, phone.pushToken]
    ]);
  });

  it("leave one guest registration of a device that has both", async () => {
    const pause = () => new Promise((resolve) => setTimeout(resolve, 5));
    const memberLast = registration(randomUUID());
    const guestLast = registration(randomUUID());
    const signedOut = registration(randomUUID());
    const guest = async (device: typeof memberLast) => {
      const next = registration(device.installationId);
      await setup.push.upsertGuestDevice(next);
      return next.pushToken;
    };
    await guest(memberLast);
    await pause();
    await setup.push.upsertMemberDevice({ ...memberLast, userId });
    await setup.push.upsertMemberDevice({ ...guestLast, userId });
    await setup.push.upsertMemberDevice({ ...signedOut, userId });
    await setup.push.revokeMemberDevice(userId, signedOut.installationId);
    await pause();
    const guestToken = await guest(guestLast);
    const signedOutToken = await guest(signedOut);

    await resetPassword();

    expect(await reached(memberLast.installationId)).toEqual([
      [null, memberLast.pushToken]
    ]);
    expect(await reached(guestLast.installationId)).toEqual([
      [null, guestToken]
    ]);
    expect(await reached(signedOut.installationId)).toEqual([
      [null, signedOutToken]
    ]);
  });

  it("settle when they register while the password is reset", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });
    const installationId = randomUUID();
    const devices = [0, 1, 2].map(() => registration(installationId));
    for (let round = 0; round < 5; round += 1) {
      const confirm = await requestReset();
      let confirmed = false;
      const registerUntilConfirmed = async (device: (typeof devices)[0]) => {
        while (!confirmed) {
          // Registrations of one installation may refuse each other; the App
          // sends them one at a time.
          await Promise.all([
            setup.push.upsertMemberDevice({ ...device, userId }),
            setup.push.upsertGuestDevice(device)
          ]).catch((error: unknown) => {
            if (!isPostgresPushDeviceConflict(error)) {
              throw error;
            }
          });
          await new Promise((resolve) => setImmediate(resolve));
        }
      };
      await Promise.all([
        confirm().finally(() => {
          confirmed = true;
        }),
        ...devices.map(registerUntilConfirmed)
      ]);
      vi.setSystemTime(Date.now() + 61_000);
    }
  });
});

it("leaves no member device when the session ends while it registers", async () => {
  const harness = await buildTestApp();
  const { app } = harness;
  try {
    const session = await loginMember(app, {
      email: "auth-device-race@example.com",
      displayName: "Synthetic Device Member"
    });
    const device = registration(randomUUID());
    const headers = { authorization: `Bearer ${session.accessToken}` };
    const register = () =>
      app.inject({
        method: "PUT",
        url: "/v1/member/devices/push-token",
        headers,
        payload: device
      });
    const push = InMemoryPushRepository.prototype;
    const revoke = vi.spyOn(push, "revokeMemberDevice");
    expect((await register()).statusCode).toBe(200);
    expect(revoke).not.toHaveBeenCalled();

    const upsert = push.upsertMemberDevice;
    vi.spyOn(push, "upsertMemberDevice").mockImplementationOnce(async function (
      this: InMemoryPushRepository,
      input
    ) {
      // The registration's session was checked and ends before it is stored.
      await app.inject({
        method: "POST",
        url: "/v1/member/auth/logout",
        headers
      });
      return upsert.call(this, input);
    });
    expect((await register()).statusCode).toBe(401);
    await expect(revoke.mock.results[0]?.value).resolves.toBe(true);
  } finally {
    vi.restoreAllMocks();
    await harness.close();
  }
});
