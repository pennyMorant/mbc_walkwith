import { ContentLocalizationService } from "../content-localization/content-localization.service.js";
import { PostgresContentLocalizationRepository } from "../content-localization/postgres-content-localization.repository.js";
import type { AppDbOrTransaction } from "../../shared/db/client.js";
import { NotificationInboxService } from "./notification-inbox.service.js";
import { NotificationOutbox } from "./notification_outbox.js";
import { PostgresNotificationDeliveryRepository } from "./postgres-notification-delivery.repository.js";
import { PostgresNotificationInboxRepository } from "./postgres-notification-inbox.repository.js";
import { PostgresPushRepository } from "./postgres-push.repository.js";

/**
 * The outbox of a change's transaction: the intent's messages, member items
 * and queued delivery tasks are written in [transaction], so they commit or
 * roll back with the change and its audit row.
 */
export function postgresNotificationOutbox(
  transaction: AppDbOrTransaction
): NotificationOutbox {
  return new NotificationOutbox({
    targets: new PostgresPushRepository(transaction),
    inbox: new NotificationInboxService(
      new PostgresNotificationInboxRepository(transaction)
    ),
    deliveries: new PostgresNotificationDeliveryRepository(transaction),
    localizations: new ContentLocalizationService(
      new PostgresContentLocalizationRepository(transaction)
    )
  });
}
