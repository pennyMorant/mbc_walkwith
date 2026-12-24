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
import { NotificationService } from "../src/modules/notifications/notification.service.js";
import type { PushMessage } from "../src/modules/notifications/push.provider.js";

describe("FCM push provider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("names the account each device was registered for in its data", async () => {
    const sent = stubFcm();
    const provider = new FcmPushProvider(signingServiceAccount(), {
      timeoutMs: 100
    });

    const result = await provider.sendToDevices(
      [
        { device: device("guest-ios"), userId: null, audience: "guest" },
        { device: device("member-ios"), userId: "member-lee", audience: "member" }
      ],
      {
        type: "life_post_published",
        title: "Members meal",
        body: "Dinner details for church members.",
        route: "/life/posts/life-post-1",
        // Message data cannot name another account.
        data: { lifePostId: "life-post-1", recipientAccount: "member:other" }
      }
    );

    expect(result).toMatchObject({ attempted: 2, sent: 2, failed: 0 });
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
        recipientAccount: "member:member-lee"
      }
    ]);
    expect(sent.map((message) => message.token)).toEqual([
      device("guest-ios").pushToken,
      device("member-ios").pushToken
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
      userId: "member-lee"
    });
    const service = new NotificationService(
      pushRepository,
      new InMemoryNotificationDeliveryRepository(),
      new NotificationInboxService(
        new InMemoryNotificationInboxRepository(memberRepository)
      ),
      new FcmPushProvider(signingServiceAccount(), { timeoutMs: 100 }),
      new MemberService(memberRepository)
    );

    await service.sendSermonPublished(sermonFixture);

    const recipients = new Map(
      sent.map((message) => [
        message.token,
        pushDeliveryDataSchema.parse(message.data).recipientAccount
      ])
    );
    expect(recipients).toEqual(
      new Map([
        [registration("guest-android").pushToken, "guest"],
        [registration("member-ios").pushToken, "member:member-lee"]
      ])
    );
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
        [{ device: device("ios-1"), userId: "member-lee", audience: "member" }],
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
