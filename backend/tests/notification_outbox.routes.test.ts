import {
  adminNotificationDeliveryListResponseSchema,
  lifePostSchema,
  memberNotificationListResponseSchema,
  sermonSchema,
  type NotificationType
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryNotificationDeliveryRepository } from "../src/modules/notifications/in-memory-notification-delivery.repository.js";
import { NoopPushProvider } from "../src/modules/notifications/noop-push.provider.js";
import { NotificationService } from "../src/modules/notifications/notification.service.js";
import type { PushMessage } from "../src/modules/notifications/push.provider.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];
type InjectResponse = Awaited<ReturnType<TestApp["inject"]>>;

type Context = { app: TestApp; adminToken: string; memberToken: string };

type Publish = {
  name: string;
  type: NotificationType;
  // Prepares the content and returns the request that publishes it.
  prepare: (context: Context) => Promise<() => Promise<InjectResponse>>;
};

type Outcome = {
  // Push provider calls, delivery task statuses and the member's inbox items.
  pushes: number;
  tasks: string[];
  inbox: number;
};

const queued: Outcome = { pushes: 0, tasks: ["queued"], inbox: 1 };
const delivered: Outcome = { pushes: 1, tasks: ["sent"], inbox: 1 };
const nothing: Outcome = { pushes: 0, tasks: [], inbox: 0 };
// Past the queued task's grace period, when the retry scheduler claims it.
const afterGraceMs = 2 * 60 * 1000;

/**
 * A publish queues its notification (inbox items and push delivery tasks) in
 * its own transaction, and the route sends it once the publish committed.
 * When that send fails or never runs, the publish still succeeds and its
 * task stays queued: the due retry the scheduler runs leaves it alone during
 * its grace period, then sends it exactly once.
 */
const publishes: Publish[] = [
  { name: "sermon publish", type: "sermon_published", prepare: publishableSermon },
  {
    name: "Life post publish",
    type: "life_post_published",
    prepare: publishableLifePost
  },
  {
    name: "prayer approval",
    type: "prayer_update_published",
    prepare: approvablePrayer
  }
];

const pushes: PushMessage[] = [];

describe("publish notification outbox", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    pushes.length = 0;
  });

  it.each(publishes)(
    "sends the $name's queued push after the commit, and only once",
    async (publish) => {
      const { context, close } = await setUp();
      const send = await publish.prepare(context);

      expect((await send()).statusCode).toBe(200);
      expect(await outcome(context, publish.type)).toEqual(delivered);

      await retryDueLater(context);
      expect(await outcome(context, publish.type)).toEqual(delivered);
      await close();
    }
  );

  it.each(publishes)(
    "leaves the $name's push queued for the scheduler when the send after the commit fails",
    async (publish) => {
      const { context, close } = await setUp();
      const send = await publish.prepare(context);
      vi.spyOn(
        InMemoryNotificationDeliveryRepository.prototype,
        "listQueuedTasks"
      ).mockRejectedValueOnce(new Error("delivery store unavailable"));

      expect((await send()).statusCode).toBe(200);
      await expectQueuedThenDeliveredOnce(context, publish.type);
      await close();
    }
  );

  it.each(publishes)(
    "leaves the $name's push queued for the scheduler when the process stops before the send",
    async (publish) => {
      const { context, close } = await setUp();
      const send = await publish.prepare(context);
      vi.spyOn(NotificationService.prototype, "deliverQueued").mockResolvedValueOnce(
        { attempted: 0, sent: 0, failed: 0, revokedTokens: 0 }
      );

      expect((await send()).statusCode).toBe(200);
      await expectQueuedThenDeliveredOnce(context, publish.type);
      await close();
    }
  );

  it.each(publishes)(
    "queues nothing for a $name rolled back by its failed audit, and one push for the retry",
    async (publish) => {
      const { context, close } = await setUp();
      const send = await publish.prepare(context);
      const auditWrite = vi
        .spyOn(InMemoryAuditRepository.prototype, "record")
        .mockRejectedValueOnce(new Error("audit store unavailable"));

      expect((await send()).statusCode).toBe(500);
      auditWrite.mockRestore();
      expect(await outcome(context, publish.type)).toEqual(nothing);

      expect((await send()).statusCode).toBe(200);
      expect(await outcome(context, publish.type)).toEqual(delivered);
      await retryDueLater(context);
      expect(await outcome(context, publish.type)).toEqual(delivered);
      await close();
    }
  );

  it("is sent by the running retry scheduler once its grace period passed", async () => {
    const { context, close } = await setUp({
      notificationRetrySchedulerEnabled: true,
      notificationRetrySchedulerIntervalMs: 1000
    });
    const send = await publishableSermon(context);
    vi.spyOn(NotificationService.prototype, "deliverQueued").mockResolvedValueOnce(
      { attempted: 0, sent: 0, failed: 0, revokedTokens: 0 }
    );
    expect((await send()).statusCode).toBe(200);
    expect(await outcome(context, "sermon_published")).toEqual(queued);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + afterGraceMs);
    await vi.waitFor(() => expect(pushes).toHaveLength(1), {
      timeout: 5000,
      interval: 100
    });
    // A later scheduler run finds nothing left to send.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(await outcome(context, "sermon_published")).toEqual(delivered);
    await close();
  });
});

async function setUp(
  config: Parameters<typeof buildTestApp>[0] = {}
): Promise<{ context: Context; close: () => Promise<void> }> {
  vi.spyOn(NoopPushProvider.prototype, "sendToDevices").mockImplementation(
    async (targets, message) => {
      pushes.push(message);
      return {
        attempted: targets.length,
        sent: targets.length,
        failed: 0,
        revokedTokens: 0
      };
    }
  );
  const harness = await buildTestApp(config);
  const { app } = harness;
  const { accessToken: adminToken } = await login(app);
  const member = await loginMember(app, {
    email: "notification-outbox@example.com",
    displayName: "Outbox Member"
  });
  const context = { app, adminToken, memberToken: member.accessToken };
  await expectOk(
    app.inject({
      method: "PATCH",
      url: "/v1/member/preferences/notifications",
      headers: authorization(member.accessToken),
      payload: { sermonPublished: true, lifePostPublished: true, prayerUpdates: true }
    })
  );
  await expectOk(
    app.inject({
      method: "PUT",
      url: "/v1/member/devices/push-token",
      headers: authorization(member.accessToken),
      payload: {
        installationId: "notification-outbox-device",
        platform: "ios",
        provider: "fcm",
        pushToken: "token-notification-outbox-abcdefghijklmnopqrstuvwxyz",
        permissionStatus: "authorized",
        locale: "en"
      }
    })
  );
  return { context, close: harness.close };
}

async function expectQueuedThenDeliveredOnce(
  context: Context,
  type: NotificationType
) {
  expect(await outcome(context, type)).toEqual(queued);
  // Within the grace period the post-commit send may still be running.
  await retryDue(context);
  expect(await outcome(context, type)).toEqual(queued);

  await retryDueLater(context);
  expect(await outcome(context, type)).toEqual(delivered);
  await retryDue(context);
  expect(await outcome(context, type)).toEqual(delivered);
}

async function retryDueLater(context: Context) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.now() + afterGraceMs);
  await retryDue(context);
}

// What the retry scheduler runs: the due deliveries.
function retryDue({ app, adminToken }: Context) {
  return expectOk(
    app.inject({
      method: "POST",
      url: "/v1/admin/notifications/deliveries/retry-due",
      headers: authorization(adminToken),
      payload: { limit: 20 }
    })
  );
}

async function outcome(
  { app, adminToken, memberToken }: Context,
  type: NotificationType
): Promise<Outcome> {
  const tasks = expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/notifications/deliveries?type=${type}`,
      headers: authorization(adminToken)
    }),
    adminNotificationDeliveryListResponseSchema,
    `${type} deliveries`
  ).items;
  const inbox = expectResponseData(
    await app.inject({
      method: "GET",
      url: "/v1/member/notifications",
      headers: authorization(memberToken)
    }),
    memberNotificationListResponseSchema,
    "member notifications"
  ).items.filter((item) => item.type === type);
  return {
    pushes: pushes.filter((message) => message.type === type).length,
    tasks: tasks.map((task) => task.status),
    inbox: inbox.length
  };
}

// A sermon with audio and reviewed content, sent for review.
async function publishableSermon({ app, adminToken }: Context) {
  let sermon = expectResponseData(
    await app.inject({
      method: "POST",
      url: "/v1/admin/sermons/local-drafts",
      headers: authorization(adminToken),
      payload: {
        clientRequestId: randomUUID(),
        title: "Outbox sermon",
        speaker: "Pastor",
        sermonDate: "2026-07-12"
      }
    }),
    sermonSchema,
    "outbox sermon draft"
  );
  sermon = expectResponseData(
    await app.inject({
      method: "POST",
      url: `/v1/admin/sermons/${sermon.id}/audio`,
      headers: {
        ...authorization(adminToken),
        "content-type": "audio/mpeg",
        "x-file-name": "outbox.mp3",
        "x-sermon-revision": String(sermon.revision)
      },
      payload: Buffer.from("synthetic outbox audio")
    }),
    sermonSchema,
    "outbox sermon audio"
  );
  sermon = expectResponseData(
    await app.inject({
      method: "PATCH",
      url: `/v1/admin/sermons/${sermon.id}`,
      headers: {
        ...authorization(adminToken),
        "x-sermon-revision": String(sermon.revision)
      },
      payload: {
        status: "needs_review",
        transcript: {
          text: "Reviewed synthetic transcript.",
          source: "manual_review",
          updatedAt: null
        },
        outline: [{ title: "Opening", startSeconds: 0, summary: "Opening." }],
        references: [
          {
            reference: "Romans 8:28",
            verseId: "rom.8.28",
            note: "Main text",
            startSeconds: 10
          }
        ]
      }
    }),
    sermonSchema,
    "outbox sermon review"
  );
  const { id, revision } = sermon;
  return () =>
    app.inject({
      method: "POST",
      url: `/v1/admin/sermons/${id}/publish`,
      headers: {
        ...authorization(adminToken),
        "x-sermon-revision": String(revision)
      }
    });
}

async function publishableLifePost({ app, adminToken }: Context) {
  const post = expectResponseData(
    await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: authorization(adminToken),
      payload: {
        clientRequestId: randomUUID(),
        type: "fellowship",
        title: "Outbox fellowship",
        body: "Synthetic fellowship details."
      }
    }),
    lifePostSchema,
    "outbox Life post draft"
  );
  return () =>
    app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${post.id}/publish`,
      headers: {
        ...authorization(adminToken),
        "x-life-post-revision": String(post.revision)
      },
      payload: {
        visibility: "public",
        notifyApp: true,
        notification: { title: "Fellowship", body: "Synthetic copy." }
      }
    });
}

async function approvablePrayer({ app, adminToken }: Context) {
  const created = await expectOk(
    app.inject({
      method: "POST",
      url: "/v1/prayer-requests",
      payload: {
        clientRequestId: randomUUID(),
        title: "Outbox prayer",
        body: "Synthetic prayer request.",
        visibility: "members",
        submitterName: "Synthetic Member"
      }
    })
  );
  const requestId: string = created.json().data.id;
  return () =>
    app.inject({
      method: "POST",
      url: `/v1/admin/prayer-requests/${requestId}/approve`,
      headers: authorization(adminToken),
      payload: { notifyApp: true }
    });
}

async function expectOk(response: Promise<InjectResponse>) {
  const resolved = await response;
  expect(resolved.statusCode).toBe(200);
  return resolved;
}

function authorization(token: string) {
  return { authorization: `Bearer ${token}` };
}
