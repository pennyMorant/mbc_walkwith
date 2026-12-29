import { ContentLocalizationService } from "../content-localization/content-localization.service.js";
import type { ContentLocalizationRepository } from "../content-localization/content-localization.repository.js";
import type { AuditLogWriter } from "../audit/audit.repository.js";
import type { MemberRepository } from "../members/member.repository.js";
import { InMemoryNotificationDeliveryRepository } from "./in-memory-notification-delivery.repository.js";
import { InMemoryNotificationInboxRepository } from "./in-memory-notification-inbox.repository.js";
import { InMemoryPushRepository } from "./in-memory-push.repository.js";
import { NotificationInboxService } from "./notification-inbox.service.js";
import type { NotificationIntent } from "./notification_intent_copy.js";
import {
  NotificationOutbox,
  type NotificationOutboxWriter
} from "./notification_outbox.js";

/** One in-memory change's outbox, and the rollback that takes it back. */
export type InMemoryNotificationOutboxChange = NotificationOutboxWriter & {
  rollback(): void;
};

/**
 * The in-memory stand-in for a change's outbox. Each change begins its own
 * writer: what it queues goes straight into the shared in-memory stores, and
 * its rollback removes the intent's messages, their items and its delivery
 * tasks again, as a rolled back Postgres transaction leaves none of them.
 */
export class InMemoryNotificationOutbox {
  private readonly outbox: NotificationOutbox;

  constructor(
    private readonly inboxRepository: InMemoryNotificationInboxRepository,
    private readonly deliveryRepository: InMemoryNotificationDeliveryRepository,
    pushRepository: InMemoryPushRepository,
    localizationRepository: ContentLocalizationRepository
  ) {
    this.outbox = new NotificationOutbox({
      targets: pushRepository,
      inbox: new NotificationInboxService(inboxRepository),
      deliveries: deliveryRepository,
      localizations: new ContentLocalizationService(localizationRepository)
    });
  }

  begin(): InMemoryNotificationOutboxChange {
    const rollbacks: (() => void)[] = [];
    return {
      queue: async (intent: NotificationIntent) => {
        rollbacks.push(
          this.inboxRepository.rememberEvent(intent.dedupeKey),
          this.deliveryRepository.rememberTasks(intent.dedupeKey)
        );
        await this.outbox.queue(intent);
      },
      rollback: () => {
        for (const rollback of rollbacks.reverse()) {
          rollback();
        }
      }
    };
  }
}

/**
 * The in-memory notification repositories and the outbox in-memory changes
 * queue their notifications in, sharing the same stores.
 */
export function inMemoryNotificationRepositories(
  auditRepository: AuditLogWriter,
  memberRepository: MemberRepository,
  localizationRepository: ContentLocalizationRepository
) {
  const pushRepository = new InMemoryPushRepository(memberRepository);
  const notificationInboxRepository = new InMemoryNotificationInboxRepository(
    memberRepository
  );
  const notificationDeliveryRepository =
    new InMemoryNotificationDeliveryRepository(auditRepository);
  return {
    pushRepository,
    notificationInboxRepository,
    notificationDeliveryRepository,
    notificationOutbox: new InMemoryNotificationOutbox(
      notificationInboxRepository,
      notificationDeliveryRepository,
      pushRepository,
      localizationRepository
    )
  };
}
