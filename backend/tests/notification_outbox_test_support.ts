import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryContentLocalizationRepository } from "../src/modules/content-localization/in-memory-content-localization.repository.js";
import { InMemoryMemberRepository } from "../src/modules/members/in-memory-member.repository.js";
import { inMemoryNotificationRepositories } from "../src/modules/notifications/in_memory_notification_outbox.js";

/**
 * Fresh in-memory notification stores and the outbox an in-memory
 * repository under test queues its notifications in.
 */
export function testNotificationRepositories() {
  const audit = new InMemoryAuditRepository();
  return inMemoryNotificationRepositories(
    audit,
    new InMemoryMemberRepository(audit),
    new InMemoryContentLocalizationRepository(new InMemoryAuditRepository())
  );
}

/** The outbox of a repository test that does not look at notifications. */
export function testNotificationOutbox() {
  return testNotificationRepositories().notificationOutbox;
}
