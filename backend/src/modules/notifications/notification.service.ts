import {
  contentLocaleSchema,
  type MemberNotificationSettings,
  type MemberPushDevice,
  type UpsertGuestPushDeviceRequest,
  type UpsertMemberPushDeviceRequest
} from "@mbc/api-contracts";

import { memberNotFound } from "../members/member-errors.js";
import type { MemberService } from "../members/member.service.js";
import type { AuditLogInput } from "../audit/audit.repository.js";
import type {
  NotificationDeliveryClaim,
  NotificationDeliveryFailureInput,
  NotificationDeliveryRepository
} from "./notification-delivery.repository.js";
import {
  notificationTaskNotFound,
  notificationTaskTransitionNotAllowed
} from "./notification-errors.js";
import type { NotificationInboxService } from "./notification-inbox.service.js";
import {
  notificationDeliveryCancelAudit,
  notificationDeliveryRetryAudit
} from "./notification_delivery_audit.js";
import {
  deliveryFailureFromError,
  failedResult,
  mergeSendResults,
  publicSendResult,
  retryDeviceIdsForResult,
  skippedResult,
  unrecordedDeliveryFailure
} from "./notification_send_results.js";
import type {
  PushProvider,
  PushSendResult,
  PushSendTarget
} from "./push.provider.js";
import type {
  PushDeliveryTarget,
  PushRepository
} from "./push.repository.js";

/**
 * Device tokens, preferences and delivery. Business events do not send
 * through this service: a change queues its notification in its own
 * transaction (notification_outbox.ts), and this service delivers the queued
 * tasks after the commit (deliverQueued) or once they are due
 * (retryDueDeliveries).
 */
export class NotificationService {
  constructor(
    private readonly repository: PushRepository,
    private readonly deliveryRepository: NotificationDeliveryRepository,
    private readonly inboxService: NotificationInboxService,
    private readonly provider: PushProvider,
    private readonly memberService: MemberService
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

  /**
   * Sends the delivery tasks of the notification [dedupeKey] names that are
   * still queued, once the change that queued them (notification_outbox.ts)
   * committed. A task another sender claimed first is skipped. A task this
   * call does not claim, because it failed or never ran, stays queued and is
   * claimed by retryDueDeliveries once its grace period passed.
   */
  async deliverQueued(dedupeKey: string): Promise<PushSendResult> {
    const tasks = await this.deliveryRepository.listQueuedTasks(
      contentLocaleSchema.options.map((locale) => `${dedupeKey}:${locale}`)
    );
    const results = await Promise.all(
      tasks.map(async (task) => {
        const claim = await this.deliveryRepository.claimTask(
          task.id,
          "initial",
          new Date()
        );
        return claim ? this.deliverClaim(claim) : skippedResult();
      })
    );
    return mergeSendResults(results);
  }

  /**
   * Delivers due tasks: retrying tasks whose next attempt is due, and queued
   * tasks whose post-commit send never claimed them. The retry scheduler and
   * the admin retry-due action call it.
   */
  async retryDueDeliveries(
    limit = 20,
    now = new Date()
  ): Promise<PushSendResult[]> {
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

  /**
   * An admin's retry of one task, audited in the transaction that records
   * the attempt. The push itself is sent before it. When that transaction
   * fails, the task is left failed with only the devices the push did not
   * reach, so retrying it again records the outcome without sending twice.
   */
  async retryDelivery(
    taskId: string,
    actorAdminUserId: string
  ): Promise<PushSendResult> {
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
    return this.deliverClaim(claim, (result) =>
      notificationDeliveryRetryAudit(actorAdminUserId, taskId, result)
    );
  }

  /** An admin's cancel of a waiting task, audited in its transaction. */
  async cancelDelivery(taskId: string, actorAdminUserId: string) {
    const task = await this.deliveryRepository.getTask(taskId);
    if (!task) {
      throw notificationTaskNotFound(taskId);
    }
    if (task.status !== "queued" && task.status !== "retrying") {
      throw notificationTaskTransitionNotAllowed(taskId, "cancel");
    }
    const cancelled = await this.deliveryRepository.cancelTask(
      taskId,
      new Date(),
      (change) => notificationDeliveryCancelAudit(actorAdminUserId, change)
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

  private async deliverClaim(
    claim: NotificationDeliveryClaim,
    audit?: (result: PushSendResult) => AuditLogInput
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
    let unrecorded: NotificationDeliveryFailureInput | null = null;
    try {
      const result = await this.provider.sendToDevices(
        await this.withInboxItems(task.messageId, pendingTargets),
        task.payload
      );
      const retryDeviceIds = retryDeviceIdsForResult(
        result,
        pendingTargets.map((target) => target.device)
      );
      if (audit) {
        unrecorded = unrecordedDeliveryFailure(result, retryDeviceIds);
      }
      await this.deliveryRepository.markAttemptResult(
        task.id,
        claim.leaseId,
        result,
        retryDeviceIds,
        audit && (() => audit(result))
      );
      return publicSendResult(result);
    } catch (error) {
      await this.deliveryRepository.markAttemptFailure(
        task.id,
        claim.leaseId,
        unrecorded ?? deliveryFailureFromError(error)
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
