import { ContentLocalizationService } from "../src/modules/content-localization/content-localization.service.js";
import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryContentLocalizationRepository } from "../src/modules/content-localization/in-memory-content-localization.repository.js";
import type { MemberService } from "../src/modules/members/member.service.js";
import type { InMemoryNotificationDeliveryRepository } from "../src/modules/notifications/in-memory-notification-delivery.repository.js";
import type { InMemoryPushRepository } from "../src/modules/notifications/in-memory-push.repository.js";
import type { NotificationInboxService } from "../src/modules/notifications/notification-inbox.service.js";
import { NotificationService } from "../src/modules/notifications/notification.service.js";
import type { NotificationIntent } from "../src/modules/notifications/notification_intent_copy.js";
import { NotificationOutbox } from "../src/modules/notifications/notification_outbox.js";
import type { PushProvider } from "../src/modules/notifications/push.provider.js";

/**
 * A NotificationService over in-memory stores, and publish: queue an intent
 * as the change that publishes it does in its transaction, then send it as
 * the route does once the change committed.
 */
export function notificationHarness(input: {
  pushRepository: InMemoryPushRepository;
  deliveryRepository: InMemoryNotificationDeliveryRepository;
  inboxService: NotificationInboxService;
  provider: PushProvider;
  memberService: MemberService;
  localizations?: ContentLocalizationService;
}) {
  const service = new NotificationService(
    input.pushRepository,
    input.deliveryRepository,
    input.inboxService,
    input.provider,
    input.memberService
  );
  const outbox = new NotificationOutbox({
    targets: input.pushRepository,
    inbox: input.inboxService,
    deliveries: input.deliveryRepository,
    localizations:
      input.localizations ??
      new ContentLocalizationService(new InMemoryContentLocalizationRepository(new InMemoryAuditRepository()))
  });
  return {
    service,
    async publish(intent: NotificationIntent) {
      await outbox.queue(intent);
      return service.deliverQueued(intent.dedupeKey);
    }
  };
}
