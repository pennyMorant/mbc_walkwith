import type {
  ContentLocale,
  LifePost,
  LifePostPublishNotification,
  MemberNotificationSettings,
  MemberPushDevice,
  NotificationAudience,
  PrayerRequest,
  Sermon,
  UpsertGuestPushDeviceRequest,
  UpsertMemberPushDeviceRequest
} from "@mbc/api-contracts";

import { memberNotFound } from "../members/member-errors.js";
import type { MemberService } from "../members/member.service.js";
import type { ContentLocalizationService } from "../content-localization/content-localization.service.js";
import type {
  NotificationDeliveryClaim,
  NotificationDeliveryRepository
} from "./notification-delivery.repository.js";
import {
  notificationTaskNotFound,
  notificationTaskTransitionNotAllowed
} from "./notification-errors.js";
import type { NotificationInboxService } from "./notification-inbox.service.js";
import {
  hasCustomNotificationCopy,
  notificationPayloadForLocale,
  withLocale,
  type NotificationIntent
} from "./notification_intent_copy.js";
import {
  audienceForLifePost,
  lifePostPublishedMessage,
  prayerUpdatePublishedMessage,
  sermonPublishedMessage,
  weeklyBulletinPublishedMessage
} from "./notification_messages.js";
import {
  deliveryFailureFromError,
  failedResult,
  mergeSendResults,
  publicSendResult,
  retryDeviceIdsForResult,
  sendResultFromTask,
  skippedResult
} from "./notification_send_results.js";
import {
  contentLocaleForDevice,
  groupTargetsByLocale,
  preferredLocalesByMember
} from "./notification_target_locales.js";
import type {
  PushMessage,
  PushProvider,
  PushSendResult,
  PushSendTarget
} from "./push.provider.js";
import type {
  PushDeliveryTarget,
  PushRepository
} from "./push.repository.js";

export class NotificationService {
  constructor(
    private readonly repository: PushRepository,
    private readonly deliveryRepository: NotificationDeliveryRepository,
    private readonly inboxService: NotificationInboxService,
    private readonly provider: PushProvider,
    private readonly memberService: MemberService,
    private readonly localizations?: ContentLocalizationService
  ) {}

  upsertMemberDevice(
    userId: string,
    input: UpsertMemberPushDeviceRequest
  ): Promise<MemberPushDevice> {
    return this.repository.upsertMemberDevice({
      userId,
      installationId: input.installationId,
      platform: input.platform,
      provider: input.provider,
      pushToken: input.pushToken,
      permissionStatus: input.permissionStatus,
      locale: input.locale,
      appVersion: input.appVersion ?? null
    });
  }

  upsertGuestDevice(
    input: UpsertGuestPushDeviceRequest
  ): Promise<MemberPushDevice> {
    return this.repository.upsertGuestDevice({
      installationId: input.installationId,
      platform: input.platform,
      provider: input.provider,
      pushToken: input.pushToken,
      permissionStatus: input.permissionStatus,
      locale: input.locale,
      appVersion: input.appVersion ?? null
    });
  }

  revokeMemberDevice(userId: string, installationId: string) {
    return this.repository.revokeMemberDevice(userId, installationId);
  }

  revokeGuestDevice(installationId: string) {
    return this.repository.revokeGuestDevice(installationId);
  }

  async updateMemberNotificationSettings(
    userId: string,
    updates: MemberNotificationSettings
  ) {
    const existing = await this.memberService.getById(userId);
    if (!existing) {
      throw memberNotFound(userId);
    }
    const member = await this.memberService.update(userId, {
      notificationSettings: mergeNotificationSettings(
        existing.notificationSettings,
        updates
      )
    });
    if (!member) {
      throw memberNotFound(userId);
    }
    return member;
  }

  async sendSermonPublished(sermon: Sermon): Promise<PushSendResult> {
    const message = sermonPublishedMessage(sermon);
    return this.sendNotificationIntent({
      type: message.type,
      title: message.title,
      body: message.body,
      route: message.route ?? null,
      data: message.data ?? {},
      audience: "public",
      sourceType: "sermon",
      sourceId: sermon.id,
      sourceVersion: sermon.revision,
      dedupeKey: `sermon_published:${sermon.id}`,
      preference: "sermonPublished"
    });
  }

  async sendLifePostPublished(
    post: LifePost,
    notification: LifePostPublishNotification = { sourceLocale: "zh-Hans" }
  ): Promise<PushSendResult> {
    const message = lifePostPublishedMessage(post, notification);
    return this.sendNotificationIntent({
      type: message.type,
      title: message.title,
      body: message.body,
      route: message.route ?? null,
      data: message.data ?? {},
      audience: audienceForLifePost(post),
      sourceType: "life_post",
      sourceId: post.id,
      sourceVersion: post.revision,
      customCopy: hasCustomNotificationCopy(notification),
      notificationTranslations: notification.translations,
      dedupeKey: `life_post_published:${post.id}`,
      preference: "lifePostPublished"
    });
  }

  async sendWeeklyBulletinPublished(
    post: LifePost,
    notification: LifePostPublishNotification = { sourceLocale: "zh-Hans" }
  ): Promise<PushSendResult> {
    const message = weeklyBulletinPublishedMessage(post, notification);
    return this.sendNotificationIntent({
      type: message.type,
      title: message.title,
      body: message.body,
      route: message.route ?? null,
      data: message.data ?? {},
      audience: audienceForLifePost(post),
      sourceType: "life_post",
      sourceId: post.id,
      sourceVersion: post.revision,
      customCopy: hasCustomNotificationCopy(notification),
      notificationTranslations: notification.translations,
      dedupeKey: `weekly_bulletin_published:${post.id}`,
      preference: "weeklyBulletin"
    });
  }

  async sendPrayerUpdatePublished(
    request: PrayerRequest & { visibility: "public" | "members" }
  ): Promise<PushSendResult> {
    const message = prayerUpdatePublishedMessage(request);
    return this.sendNotificationIntent({
      type: message.type,
      title: message.title,
      body: message.body,
      route: message.route ?? null,
      data: message.data ?? {},
      audience: request.visibility,
      sourceType: "prayer_request",
      sourceId: request.id,
      dedupeKey: `prayer_update_published:${request.id}`,
      preference: "prayerUpdates"
    });
  }

  async retryDueDeliveries(limit = 20): Promise<PushSendResult[]> {
    const now = new Date();
    const tasks = await this.deliveryRepository.listRetryableTasks(now, limit);
    const results: PushSendResult[] = [];
    for (const task of tasks) {
      if (!task.preferenceKey) {
        continue;
      }
      const claim = await this.deliveryRepository.claimTask(
        task.id,
        "due_retry",
        now
      );
      if (!claim) {
        continue;
      }
      try {
        results.push(await this.deliverClaim(claim));
      } catch {
        results.push(failedResult(claim.pendingDeviceIds.length));
      }
    }
    return results;
  }

  async retryDelivery(taskId: string): Promise<PushSendResult> {
    const task = await this.deliveryRepository.getTask(taskId);
    if (!task) {
      throw notificationTaskNotFound(taskId);
    }
    if (
      !task.preferenceKey ||
      (task.status !== "failed" && task.status !== "retrying")
    ) {
      throw notificationTaskTransitionNotAllowed(taskId, "retry");
    }
    const claim = await this.deliveryRepository.claimTask(
      task.id,
      "manual_retry",
      new Date()
    );
    if (!claim) {
      throw notificationTaskTransitionNotAllowed(taskId, "retry");
    }
    return this.deliverClaim(claim);
  }

  async cancelDelivery(taskId: string) {
    const task = await this.deliveryRepository.getTask(taskId);
    if (!task) {
      throw notificationTaskNotFound(taskId);
    }
    if (task.status !== "queued" && task.status !== "retrying") {
      throw notificationTaskTransitionNotAllowed(taskId, "cancel");
    }
    const cancelled = await this.deliveryRepository.cancelTask(
      taskId,
      new Date()
    );
    if (!cancelled) {
      const current = await this.deliveryRepository.getTask(taskId);
      if (!current) {
        throw notificationTaskNotFound(taskId);
      }
      throw notificationTaskTransitionNotAllowed(taskId, "cancel");
    }
    return cancelled;
  }

  private async sendNotificationIntent(input: NotificationIntent) {
    const targets = await this.repository.listActiveTargets({
      audience: input.audience,
      preference: input.preference,
      userIds: input.recipientUserIds ?? []
    });
    const groups = groupTargetsByLocale(targets);
    const memberLocales = preferredLocalesByMember(targets);
    const eligibleMembers = await this.inboxService.listEligibleMembers(
      input.preference,
      input.recipientUserIds
    );
    const inboxUserIdsByLocale = new Map<ContentLocale, string[]>();
    for (const member of eligibleMembers) {
      const locale = memberLocales.get(member.userId) ?? contentLocaleForDevice(member.appLocale);
      inboxUserIdsByLocale.set(locale, [
        ...(inboxUserIdsByLocale.get(locale) ?? []),
        member.userId
      ]);
    }
    const locales = new Set<ContentLocale>([
      ...groups.keys(),
      ...inboxUserIdsByLocale.keys()
    ]);
    // Every locale's inbox items exist before any push is sent: a member's
    // device in another locale than the member's inbox names that item too.
    const messages = await Promise.all(
      [...locales].map(async (locale) => {
        const payload = await this.localizedPayload(input, locale);
        const inboxResult = await this.inboxService.createForPreference({
          type: input.type,
          title: payload.title,
          body: payload.body,
          audience: input.audience,
          route: input.route ?? null,
          data: input.data ?? {},
          sourceType: input.sourceType,
          sourceId: input.sourceId,
          dedupeKey: `${input.dedupeKey}:${locale}`,
          preference: input.preference,
          userIds: inboxUserIdsByLocale.get(locale) ?? []
        });
        return { locale, payload, messageId: inboxResult.message.id };
      })
    );
    const results = await Promise.all(
      messages.map(({ locale, payload, messageId }) => {
        const group = groups.get(locale) ?? [];
        if (group.length === 0 && targets.length > 0) {
          return skippedResult();
        }
        return this.deliverPushTask({
          type: input.type,
          messageId,
          dedupeKey: `${input.dedupeKey}:${locale}`,
          payload,
          audience: input.audience,
          preference: input.preference,
          recipientUserIds: input.recipientUserIds ?? [],
          deviceIds: group.map((target) => target.device.id)
        });
      })
    );
    return mergeSendResults(results);
  }

  private async localizedPayload(
    input: NotificationIntent,
    locale: ContentLocale
  ): Promise<PushMessage> {
    if (
      input.customCopy ||
      !this.localizations ||
      !input.sourceVersion ||
      !isLocalizedResource(input.sourceType)
    ) {
      return notificationPayloadForLocale(input, locale);
    }
    const localized = await this.localizations.resolve(
      input.sourceType,
      input.sourceId,
      locale,
      input.sourceVersion
    );
    return localized
      ? withLocale(input, locale, localized.fields)
      : notificationPayloadForLocale(input, locale);
  }

  private async deliverPushTask(input: {
    type: string;
    messageId: string | null;
    dedupeKey: string;
    payload: PushMessage;
    audience: NotificationAudience;
    preference: keyof MemberNotificationSettings;
    recipientUserIds: string[];
    deviceIds?: string[];
  }): Promise<PushSendResult> {
    const targets = await this.repository.listActiveTargets({
      audience: input.audience,
      preference: input.preference,
      userIds: input.recipientUserIds
    });
    const devices = targets
      .map((target) => target.device)
      .filter((device) => !input.deviceIds || input.deviceIds.includes(device.id));
    const { task, created } = await this.deliveryRepository.createOrGetTask({
      messageId: input.messageId,
      type: input.type,
      channel: "push",
      dedupeKey: input.dedupeKey,
      audience: input.audience,
      preferenceKey: input.preference,
      recipientUserIds: input.recipientUserIds,
      payload: input.payload,
      recipientCount: devices.length,
      deviceIds: devices.map((device) => device.id)
    });
    if (!created && task.status === "sent") {
      return sendResultFromTask(task);
    }
    if (!created && task.status === "cancelled") {
      return skippedResult();
    }
    const claim = await this.deliveryRepository.claimTask(
      task.id,
      "initial",
      new Date()
    );
    if (!claim) {
      return skippedResult();
    }
    return this.deliverClaim(claim);
  }

  private async deliverClaim(
    claim: NotificationDeliveryClaim
  ): Promise<PushSendResult> {
    const task = claim.task;
    const pending = new Set(claim.pendingDeviceIds);
    const targets = await this.repository.listActiveTargets({
      audience: task.audience,
      preference: task.preferenceKey,
      userIds: task.recipientUserIds
    });
    const pendingTargets = targets.filter((target) =>
      pending.has(target.device.id)
    );
    try {
      const result = await this.provider.sendToDevices(
        await this.withInboxItems(task.messageId, pendingTargets),
        task.payload
      );
      const retryDeviceIds = retryDeviceIdsForResult(
        result,
        pendingTargets.map((target) => target.device)
      );
      await this.deliveryRepository.markAttemptResult(
        task.id,
        claim.leaseId,
        result,
        retryDeviceIds
      );
      return publicSendResult(result);
    } catch (error) {
      await this.deliveryRepository.markAttemptFailure(
        task.id,
        claim.leaseId,
        deliveryFailureFromError(error)
      );
      throw error;
    }
  }

  /**
   * [targets] with each member's inbox item for the notification [messageId]
   * announces, so a tap on the push marks it read; guests have none.
   */
  private async withInboxItems(
    messageId: string | null,
    targets: PushDeliveryTarget[]
  ): Promise<PushSendTarget[]> {
    const memberIds = targets.flatMap((target) =>
      target.userId === null ? [] : [target.userId]
    );
    const itemIds =
      messageId !== null && memberIds.length > 0
        ? await this.inboxService.eventItemIds(messageId, memberIds)
        : new Map<string, string>();
    return targets.map((target) => ({
      ...target,
      inboxItemId:
        target.userId === null ? null : (itemIds.get(target.userId) ?? null)
    }));
  }
}

export function mergeNotificationSettings(
  existing: MemberNotificationSettings,
  updates: Partial<MemberNotificationSettings>
): MemberNotificationSettings {
  return {
    weeklyBulletin: updates.weeklyBulletin ?? existing.weeklyBulletin,
    sermonPublished: updates.sermonPublished ?? existing.sermonPublished,
    lifePostPublished:
      updates.lifePostPublished ?? existing.lifePostPublished,
    prayerUpdates: updates.prayerUpdates ?? existing.prayerUpdates
  };
}

function isLocalizedResource(value: string): value is "life_post" | "sermon" {
  return value === "life_post" || value === "sermon";
}
