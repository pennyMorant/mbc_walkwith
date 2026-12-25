import { generateKeyPairSync } from "node:crypto";

import {
  pushDeliveryDataSchema,
  type MemberPushDevice,
  type Sermon
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryMemberRepository } from "../src/modules/members/in-memory-member.repository.js";
import { MemberService } from "../src/modules/members/member.service.js";
import { FcmPushProvider } from "../src/modules/notifications/fcm-push.provider.js";
import { InMemoryNotificationDeliveryRepository } from "../src/modules/notifications/in-memory-notification-delivery.repository.js";
import { InMemoryNotificationInboxRepository } from "../src/modules/notifications/in-memory-notification-inbox.repository.js";
import { InMemoryPushRepository } from "../src/modules/notifications/in-memory-push.repository.js";
import { NotificationInboxService } from "../src/modules/notifications/notification-inbox.service.js";
import { sermonPublishedIntent } from "../src/modules/notifications/notification_intents.js";
import type { PushMessage } from "../src/modules/notifications/push.provider.js";
import { notificationHarness } from "./notification_service_test_harness.js";
import { seedMemberIds } from "../src/modules/members/in_memory_member_seed_ids.js";

describe("FCM push provider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports the devices it reached when a refused one cannot be handled", async () => {
    // The refusal of one device breaks off while it is read; the token of
    // another cannot be revoked.
    const reached: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "https://oauth2.googleapis.com/token") {
          return Response.json({ access_token: "test-access-token" });
        }
        const { token } = JSON.parse(String(init?.body)).message;
        if (token === device("broken").pushToken) {
          const body = new ReadableStream({
            start: (controller) => controller.error(new Error("reset"))
          });
          return new Response(body, { status: 503 });
        }
        if (token === device("gone").pushToken) {
          return new Response("UNREGISTERED", { status: 404 });
        }
        reached.push(token);
        return Response.json({});
      })
    );
    const provider = new FcmPushProvider(signingServiceAccount(), {
      timeoutMs: 100,
      onInvalidToken: async () => false
    });

    const result = await provider.sendToDevices(
      ["first", "broken", "gone", "last"].map((id) => ({
        device: device(id),
        userId: null,
        audience: "guest" as const,
        inboxItemId: null
      })),
      { type: "sermon_published", title: "Sermon", body: "New sermon." }
    );

    expect(reached).toEqual([device("first").pushToken, device("last").pushToken]);
    expect(result).toEqual({
      attempted: 4,
      sent: 2,
      failed: 2,
      revokedTokens: 0,
      retryDeviceIds: [device("broken").id, device("gone").id]
    });
  });

  it("names the account and the member's inbox item of each device in its data", async () => {
    const sent = stubFcm();
    const provider = new FcmPushProvider(signingServiceAccount(), {
      timeoutMs: 100
    });

    const result = await provider.sendToDevices(
      [
        {
          device: device("guest-ios"),
          userId: null,
          audience: "guest",
          inboxItemId: null
        },
        {
          device: device("member-ios"),
          userId: seedMemberIds.lee,
          audience: "member",
          inboxItemId: "inbox-item-lee"
        },
        {
          device: device("member-android"),
          userId: "member-kim",
          audience: "member",
          inboxItemId: null
        }
      ],
      {
        type: "life_post_published",
        title: "Members meal",
        body: "Dinner details for church members.",
        route: "/life/posts/life-post-1",
        // Message data cannot name another account or inbox item.
        data: {
          lifePostId: "life-post-1",
          recipientAccount: "member:other",
          inboxItemId: "inbox-item-other"
        }
      }
    );

    expect(result).toMatchObject({ attempted: 3, sent: 3, failed: 0 });
    const data = sent.map((message) =>
      pushDeliveryDataSchema.parse(message.data)
    );
    expect(data).toEqual([
      {
        type: "life_post_published",
        route: "/life/posts/life-post-1",
        lifePostId: "life-post-1",
        recipientAccount: "guest"
      },
      {
        type: "life_post_published",
        route: "/life/posts/life-post-1",
        lifePostId: "life-post-1",
        recipientAccount: `member:${seedMemberIds.lee}`,
        inboxItemId: "inbox-item-lee"
      },
      {
        type: "life_post_published",
        route: "/life/posts/life-post-1",
        lifePostId: "life-post-1",
        recipientAccount: "member:member-kim"
      }
    ]);
    expect(sent.map((message) => message.token)).toEqual([
      device("guest-ios").pushToken,
      device("member-ios").pushToken,
      device("member-android").pushToken
    ]);
  });

  it("sends a business notification to each device under its own account", async () => {
    const sent = stubFcm();
    const memberRepository = new InMemoryMemberRepository(
      new InMemoryAuditRepository()
    );
    const pushRepository = new InMemoryPushRepository(memberRepository);
    await pushRepository.upsertGuestDevice(registration("guest-android"));
    await pushRepository.upsertMemberDevice({
      ...registration("member-ios"),
      userId: seedMemberIds.lee
    });
    const inboxService = new NotificationInboxService(
      new InMemoryNotificationInboxRepository(memberRepository)
    );
    const { publish } = notificationHarness({
      pushRepository,
      deliveryRepository: new InMemoryNotificationDeliveryRepository(
      new InMemoryAuditRepository()
    ),
      inboxService,
      provider: new FcmPushProvider(signingServiceAccount(), { timeoutMs: 100 }),
      memberService: new MemberService(memberRepository)
    });

    await publish(sermonPublishedIntent(sermonFixture));

    const recipients = new Map(
      sent.map((message) => {
        const data = pushDeliveryDataSchema.parse(message.data);
        return [message.token, [data.recipientAccount, data.inboxItemId]];
      })
    );
    const inbox = await inboxService.listForMember(seedMemberIds.lee);
    expect(recipients).toEqual(
      new Map([
        [registration("guest-android").pushToken, ["guest", undefined]],
        [
          registration("member-ios").pushToken,
          [`member:${seedMemberIds.lee}`, inbox.items[0]!.id]
        ]
      ])
    );
  });

  it("push data names an inbox item only for a member", () => {
    const sermonPush = { type: "sermon_published", sermonId: "sermon-1" };
    expect(
      pushDeliveryDataSchema.safeParse({
        ...sermonPush,
        recipientAccount: `member:${seedMemberIds.lee}`,
        inboxItemId: "inbox-item-lee"
      }).success
    ).toBe(true);
    expect(
      pushDeliveryDataSchema.safeParse({
        ...sermonPush,
        recipientAccount: "guest",
        inboxItemId: "inbox-item-lee"
      }).success
    ).toBe(false);
    expect(
      pushDeliveryDataSchema.safeParse({
        ...sermonPush,
        recipientAccount: `member:${seedMemberIds.lee}`,
        inboxItemId: ""
      }).success
    ).toBe(false);
  });

  it("push data names one of the contract notification types", () => {
    expect(
      pushDeliveryDataSchema.safeParse({
        type: "sermon_published",
        sermonId: "sermon-1",
        recipientAccount: "guest"
      }).success
    ).toBe(true);
    expect(
      pushDeliveryDataSchema.safeParse({
        type: "church_update",
        recipientAccount: "guest"
      }).success
    ).toBe(false);
  });

  it("returns structured errors for invalid push payloads", async () => {
    const provider = new FcmPushProvider(unusableServiceAccount, {
      timeoutMs: 100
    });

    await expect(
      provider.sendToDevices([], {
        type: "" as PushMessage["type"],
        title: "",
        body: ""
      })
    ).rejects.toMatchObject({
      code: "notification_payload_invalid",
      category: "validation_error",
      sourceLayer: "capability",
      recoverable: true,
      retryable: false,
      nextAction: "review_request"
    });
  });

  it("returns structured errors when FCM token signing fails", async () => {
    const provider = new FcmPushProvider(unusableServiceAccount, {
      timeoutMs: 100
    });

    await expect(
      provider.sendToDevices(
        [
          {
            device: device("ios-1"),
            userId: seedMemberIds.lee,
            audience: "member",
            inboxItemId: null
          }
        ],
        {
          type: "sermon_published",
          title: "New sermon",
          body: "Romans 8"
        }
      )
    ).rejects.toMatchObject({
      code: "notification_provider_unavailable",
      category: "external_dependency_failed",
      sourceLayer: "capability",
      recoverable: true,
      retryable: true,
      nextAction: "retry"
    });
  });
});

type SentFcmMessage = { token: string; data: Record<string, string> };

/** Answers the OAuth token request and records each FCM message sent. */
function stubFcm() {
  const sent: SentFcmMessage[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "https://oauth2.googleapis.com/token") {
        return Response.json({ access_token: "test-access-token" });
      }
      const body = JSON.parse(String(init?.body)) as {
        message: SentFcmMessage;
      };
      sent.push(body.message);
      return Response.json({ name: "projects/mbc-test/messages/1" });
    })
  );
  return sent;
}

let signingKey: string | null = null;

function signingServiceAccount() {
  signingKey ??= generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" }
  }).privateKey;
  return {
    project_id: "mbc-test",
    client_email: "firebase-adminsdk@example.iam.gserviceaccount.com",
    private_key: signingKey
  };
}

const unusableServiceAccount = {
  project_id: "mbc-test",
  client_email: "firebase-adminsdk@example.iam.gserviceaccount.com",
  private_key: "not-a-private-key"
};

function registration(installationId: string) {
  return {
    installationId,
    platform: installationId.includes("ios") ? "ios" : "android",
    provider: "fcm",
    pushToken: `token-${installationId}-abcdefghijklmnopqrstuvwxyz`,
    permissionStatus: "authorized",
    locale: "en",
    appVersion: "1.0.0"
  } as const;
}

function device(installationId: string): MemberPushDevice {
  return {
    ...registration(installationId),
    id: `device-${installationId}`,
    updatedAt: "2026-01-01T00:00:00.000Z",
    lastSeenAt: "2026-01-01T00:00:00.000Z",
    revokedAt: null
  };
}

const sermonFixture: Sermon = {
  id: "sermon-1",
  revision: 0,
  sourceLocale: "en",
  title: "Walking Through Romans 8",
  speaker: "Pastor Chen",
  sermonDate: "2026-05-22T18:00:00.000Z",
  series: "Romans",
  topics: ["Hope"],
  primaryReference: "Romans 8:28",
  summary: "A sermon about hope and the sovereignty of God.",
  durationSeconds: 2400,
  thumbnailUrl: null,
  audio: {
    url: null,
    fileName: null,
    mimeType: null,
    sizeBytes: 0,
    status: "missing",
    uploadedAt: null
  },
  status: "published",
  publishedAt: "2026-05-22T18:00:00.000Z",
  outline: [],
  references: [],
  transcript: null,
  reviewMarkdown: null,
  processingMetadata: null,
  createdAt: "2026-05-22T18:00:00.000Z",
  updatedAt: "2026-05-22T18:00:00.000Z"
};
