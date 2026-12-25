import type { PrayerRequest, Sermon } from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryMemberRepository } from "../src/modules/members/in-memory-member.repository.js";
import { MemberService } from "../src/modules/members/member.service.js";
import { InMemoryNotificationDeliveryRepository } from "../src/modules/notifications/in-memory-notification-delivery.repository.js";
import { InMemoryNotificationInboxRepository } from "../src/modules/notifications/in-memory-notification-inbox.repository.js";
import { InMemoryPushRepository } from "../src/modules/notifications/in-memory-push.repository.js";
import type { CreateMemberNotificationItemsInput } from "../src/modules/notifications/notification-inbox.repository.js";
import { NotificationInboxService } from "../src/modules/notifications/notification-inbox.service.js";
import {
  prayerUpdatePublishedIntent,
  sermonPublishedIntent
} from "../src/modules/notifications/notification_intents.js";
import type {
  PushMessage,
  PushProvider,
  PushSendResult,
  PushSendTarget
} from "../src/modules/notifications/push.provider.js";
import { notificationHarness } from "./notification_service_test_harness.js";
import { seedMemberIds } from "../src/modules/members/in_memory_member_seed_ids.js";

/**
 * Each member's push names the member's backend inbox item, so a tap on it
 * marks that item read; a guest's push names none.
 */
const adminId = "00000000-0000-4000-8000-0000000000a1";

describe("the inbox item a push names", () => {
  it("is the member's own item for a member, and none for a guest", async () => {
    const { pushRepository, inboxService, provider, publish } = setUp();
    await pushRepository.upsertGuestDevice(registration("guest-android", "en"));
    await pushRepository.upsertMemberDevice({
      ...registration("lee-ios", "en"),
      userId: seedMemberIds.lee
    });
    await pushRepository.upsertMemberDevice({
      ...registration("chan-android", "en"),
      userId: seedMemberIds.chan
    });

    await publish(sermonPublishedIntent(sermonFixture));

    expect(provider.sent()).toEqual(
      new Map([
        ["guest-android", null],
        ["lee-ios", await onlyItemId(inboxService, seedMemberIds.lee)],
        ["chan-android", await onlyItemId(inboxService, seedMemberIds.chan)]
      ])
    );
    expect(provider.sent().get("lee-ios")).not.toBe(
      provider.sent().get("chan-android")
    );
  });

  it("is the member's one item on each of their devices, whatever the device's locale", async () => {
    // Lee's item is written slowly, as a database can: no push goes out
    // before every locale's items exist.
    const { pushRepository, inboxService, provider, publish } = setUp({
      slowItemsFor: seedMemberIds.lee
    });
    await pushRepository.upsertMemberDevice({
      ...registration("lee-ios", "en"),
      userId: seedMemberIds.lee
    });
    await pushRepository.upsertMemberDevice({
      ...registration("lee-android", "zh-Hans"),
      userId: seedMemberIds.lee
    });

    await publish(sermonPublishedIntent(sermonFixture));

    // One push per locale; the item sits in one locale's message only.
    expect(provider.calls).toBe(2);
    const itemId = await onlyItemId(inboxService, seedMemberIds.lee);
    expect(provider.sent()).toEqual(
      new Map([
        ["lee-ios", itemId],
        ["lee-android", itemId]
      ])
    );
  });

  it("is named again when a members-only push is retried", async () => {
    const { pushRepository, inboxService, provider, service, deliveries, publish } =
      setUp();
    await pushRepository.upsertMemberDevice({
      ...registration("lee-ios", "en"),
      userId: seedMemberIds.lee
    });
    provider.failNext = true;

    await publish(prayerUpdatePublishedIntent(prayerFixture));
    const [task] = await deliveries.listRetryableTasks(
      new Date(Date.now() + 60 * 60 * 1000),
      10
    );
    await service.retryDelivery(task!.id, adminId);

    expect(provider.calls).toBe(2);
    expect(provider.sent()).toEqual(
      new Map([["lee-ios", await onlyItemId(inboxService, seedMemberIds.lee)]])
    );
  });
});

function setUp({ slowItemsFor }: { slowItemsFor?: string } = {}) {
  const memberRepository = new InMemoryMemberRepository(
    new InMemoryAuditRepository()
  );
  const pushRepository = new InMemoryPushRepository(memberRepository);
  const inboxService = new NotificationInboxService(
    slowItemsFor
      ? new SlowItemsInboxRepository(memberRepository, slowItemsFor)
      : new InMemoryNotificationInboxRepository(memberRepository)
  );
  const deliveries = new InMemoryNotificationDeliveryRepository(
      new InMemoryAuditRepository()
    );
  const provider = new TargetRecordingProvider();
  const { service, publish } = notificationHarness({
    pushRepository,
    deliveryRepository: deliveries,
    inboxService,
    provider,
    memberService: new MemberService(memberRepository)
  });
  return { pushRepository, inboxService, provider, service, deliveries, publish };
}

async function onlyItemId(inboxService: NotificationInboxService, userId: string) {
  const { items } = await inboxService.listForMember(userId);
  expect(items).toHaveLength(1);
  return items[0]!.id;
}

/** Writes [slowUserId]'s items only after other work had time to run. */
class SlowItemsInboxRepository extends InMemoryNotificationInboxRepository {
  constructor(
    memberRepository: InMemoryMemberRepository,
    private readonly slowUserId: string
  ) {
    super(memberRepository);
  }

  override async createMemberItems(
    input: CreateMemberNotificationItemsInput
  ) {
    if (input.userIds.includes(this.slowUserId)) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return super.createMemberItems(input);
  }
}

/** Records the inbox item each device was sent, by installation id. */
class TargetRecordingProvider implements PushProvider {
  calls = 0;
  failNext = false;
  private readonly targets: PushSendTarget[] = [];

  sent() {
    return new Map(
      this.targets.map((target) => [
        target.device.installationId,
        target.inboxItemId
      ])
    );
  }

  async sendToDevices(
    targets: PushSendTarget[],
    _message: PushMessage
  ): Promise<PushSendResult> {
    this.calls += 1;
    this.targets.push(...targets);
    if (this.failNext) {
      this.failNext = false;
      return {
        attempted: targets.length,
        sent: 0,
        failed: targets.length,
        revokedTokens: 0,
        retryDeviceIds: targets.map((target) => target.device.id)
      };
    }
    return {
      attempted: targets.length,
      sent: targets.length,
      failed: 0,
      revokedTokens: 0
    };
  }
}

function registration(installationId: string, locale: string) {
  return {
    installationId,
    platform: installationId.includes("ios") ? "ios" : "android",
    provider: "fcm",
    pushToken: `token-${installationId}-abcdefghijklmnopqrstuvwxyz`,
    permissionStatus: "authorized",
    locale,
    appVersion: "1.0.0"
  } as const;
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

const prayerFixture: PrayerRequest & { visibility: "members" } = {
  id: "prayer-1",
  title: "Synthetic prayer update",
  body: "A synthetic prayer request body.",
  visibility: "members",
  groupId: null,
  status: "approved",
  submitterName: "Member",
  createdAt: "2026-06-10T12:00:00.000Z",
  updatedAt: "2026-06-10T12:00:00.000Z"
};
