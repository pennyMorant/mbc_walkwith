import { randomUUID } from "node:crypto";
import {
  adminNotificationDeliveryListResponseSchema,
  adminPrayerRequestListResponseSchema,
  auditLogListResponseSchema,
  prayerRequestSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];
type InjectResponse = Awaited<ReturnType<TestApp["inject"]>>;

type ChangeContext = {
  app: TestApp;
  adminToken: string;
  // The prayer request the change is made to, when it exists beforehand.
  requestId: string | null;
};

type AuditedChange = {
  change: string;
  action: string;
  visibility: "private" | "members";
  existsBefore: boolean;
  send: (context: ChangeContext) => Promise<InjectResponse>;
  before: PrayerState;
  after: PrayerState;
  afterJson?: Record<string, unknown>;
};

type PrayerState = {
  // status/visibility of the synthetic request, when it exists.
  requests: string[];
  // Prayer update push delivery tasks.
  deliveries: number;
};

const title = "Audit atomicity prayer";
const body = "Synthetic prayer text that no audit row may hold.";

/**
 * A prayer change and its audit row commit in one transaction. When the
 * audit write fails, the change rolls back too, so the request answers 500
 * with nothing changed, and the retry makes the change once and audits it
 * once. An approval that asks for the push sends it only after the
 * approval committed: the failed attempt sends nothing and the retry sends
 * once.
 */
const auditedChanges: AuditedChange[] = [
  {
    change: "create",
    action: "prayer_request.create",
    visibility: "private",
    existsBefore: false,
    // The retry sends the failed submission again, with its id.
    send: ({ app }) => createPrayer(app, "private", retriedSubmissionId),
    before: { requests: [], deliveries: 0 },
    after: { requests: ["pending/private"], deliveries: 0 }
  },
  {
    change: "moderate",
    action: "prayer_request.moderate",
    visibility: "private",
    existsBefore: true,
    send: (context) =>
      adminChange(context, "PATCH", "", { visibility: "members" }),
    before: { requests: ["pending/private"], deliveries: 0 },
    after: { requests: ["pending/members"], deliveries: 0 }
  },
  {
    change: "approve",
    action: "prayer_request.approve",
    visibility: "members",
    existsBefore: true,
    send: (context) =>
      adminChange(context, "POST", "/approve", { notifyApp: true }),
    before: { requests: ["pending/members"], deliveries: 0 },
    after: { requests: ["approved/members"], deliveries: 1 },
    afterJson: {
      status: "approved",
      notification: { requested: true, type: "prayer_update_published" }
    }
  },
  {
    change: "hide",
    action: "prayer_request.hide",
    visibility: "private",
    existsBefore: true,
    send: (context) =>
      adminChange(context, "POST", "/hide", {
        moderationNote: "Synthetic moderation note."
      }),
    before: { requests: ["pending/private"], deliveries: 0 },
    after: { requests: ["hidden/private"], deliveries: 0 }
  },
  {
    change: "archive",
    action: "prayer_request.archive",
    visibility: "private",
    existsBefore: true,
    send: (context) => adminChange(context, "POST", "/archive", {}),
    before: { requests: ["pending/private"], deliveries: 0 },
    after: { requests: ["archived/private"], deliveries: 0 }
  },
  {
    change: "delete",
    action: "prayer_request.delete",
    visibility: "private",
    existsBefore: true,
    send: (context) => adminChange(context, "DELETE", "", undefined),
    before: { requests: ["pending/private"], deliveries: 0 },
    after: { requests: [], deliveries: 0 }
  }
];

describe("prayer audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(auditedChanges)(
    "rolls $change back with its failed audit and audits the retry once",
    async (audited) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const { accessToken: adminToken } = await login(app);
      await registerPrayerUpdateDevice(app);
      const context: ChangeContext = {
        app,
        adminToken,
        requestId: audited.existsBefore
          ? expectResponseData(
              await createPrayer(app, audited.visibility),
              prayerRequestSchema,
              "audited prayer request"
            ).id
          : null
      };

      const auditWrite = vi
        .spyOn(InMemoryAuditRepository.prototype, "record")
        .mockRejectedValueOnce(new Error("audit store unavailable"));
      const failed = await audited.send(context);
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error).toMatchObject({ retryable: true });
      auditWrite.mockRestore();
      expect(await prayerState(context)).toEqual(audited.before);

      const retried = await audited.send(context);
      expect(retried.statusCode).toBe(200);
      expect(await prayerState(context)).toEqual(audited.after);
      const rows = (await auditRows(context)).filter(
        (row) => row.action === audited.action
      );
      expect(rows).toHaveLength(1);
      if (audited.afterJson) {
        expect(rows[0]?.afterJson).toMatchObject(audited.afterJson);
      }
      expect(JSON.stringify(rows)).not.toContain(body);
      expect(JSON.stringify(rows)).not.toContain(title);

      await harness.close();
    }
  );
});

const retriedSubmissionId = randomUUID();

function createPrayer(
  app: TestApp,
  visibility: "private" | "members",
  clientRequestId = randomUUID()
) {
  return app.inject({
    method: "POST",
    url: "/v1/prayer-requests",
    payload: {
      clientRequestId,
      title,
      body,
      visibility,
      submitterName: "Synthetic Member"
    }
  });
}

function adminChange(
  { app, adminToken, requestId }: ChangeContext,
  method: "PATCH" | "POST" | "DELETE",
  path: string,
  payload: Record<string, unknown> | undefined
) {
  return app.inject({
    method,
    url: `/v1/admin/prayer-requests/${requestId}${path}`,
    headers: authorization(adminToken),
    ...(payload ? { payload } : {})
  });
}

// A member who wants prayer updates, with a push device, so an approval
// that asks for the push creates a delivery task.
async function registerPrayerUpdateDevice(app: TestApp) {
  const member = await loginMember(app, {
    email: "prayer-audit-atomicity@example.com",
    displayName: "Prayer Audit Member"
  });
  const preferences = await app.inject({
    method: "PATCH",
    url: "/v1/member/preferences/notifications",
    headers: authorization(member.accessToken),
    payload: { prayerUpdates: true }
  });
  expect(preferences.statusCode).toBe(200);
  const device = await app.inject({
    method: "PUT",
    url: "/v1/member/devices/push-token",
    headers: authorization(member.accessToken),
    payload: {
      installationId: "prayer-audit-atomicity-device",
      platform: "ios",
      provider: "fcm",
      pushToken: "token-prayer-audit-atomicity-abcdefghijklmnopqrstuvwxyz",
      permissionStatus: "authorized",
      locale: "en"
    }
  });
  expect(device.statusCode).toBe(200);
}

async function prayerState({ app, adminToken }: ChangeContext) {
  const requests = expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/prayer-requests?query=${encodeURIComponent(title)}`,
      headers: authorization(adminToken)
    }),
    adminPrayerRequestListResponseSchema,
    "audited prayer requests"
  ).items;
  const deliveries = expectResponseData(
    await app.inject({
      method: "GET",
      url: "/v1/admin/notifications/deliveries?type=prayer_update_published",
      headers: authorization(adminToken)
    }),
    adminNotificationDeliveryListResponseSchema,
    "prayer update deliveries"
  ).items;
  return {
    requests: requests.map(
      (request) => `${request.status}/${request.visibility}`
    ),
    deliveries: deliveries.length
  };
}

async function auditRows({ app, adminToken }: ChangeContext) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: "/v1/admin/audit-logs?resourceType=prayer_request&limit=50",
      headers: authorization(adminToken)
    }),
    auditLogListResponseSchema,
    "prayer audit"
  ).items;
}

function authorization(token: string) {
  return { authorization: `Bearer ${token}` };
}
