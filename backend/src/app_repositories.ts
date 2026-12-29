import { InMemoryAdminAuthRepository } from "./modules/admin/auth/in-memory-admin-auth.repository.js";
import { PostgresAdminAuthRepository } from "./modules/admin/auth/postgres-admin-auth.repository.js";
import type { AuditLogWriter } from "./modules/audit/audit.repository.js";
import { InMemoryAuditRepository } from "./modules/audit/in-memory-audit.repository.js";
import { PostgresAuditRepository } from "./modules/audit/postgres-audit.repository.js";
import { InMemoryChurchDirectoryRepository } from "./modules/church-directory/in_memory_church_directory.repository.js";
import { PostgresChurchDirectoryRepository } from "./modules/church-directory/postgres_church_directory.repository.js";
import type { ContentLocalizationRepository } from "./modules/content-localization/content-localization.repository.js";
import { InMemoryContentTranslationChunkRepository } from "./modules/content-localization/in_memory_content_translation_chunk.repository.js";
import { InMemoryContentLocalizationRepository } from "./modules/content-localization/in-memory-content-localization.repository.js";
import { PostgresContentTranslationChunkRepository } from "./modules/content-localization/postgres_content_translation_chunk.repository.js";
import { PostgresContentLocalizationRepository } from "./modules/content-localization/postgres-content-localization.repository.js";
import { InMemoryBibleKnowledgeRepository } from "./modules/bible-knowledge/in-memory-bible-knowledge.repository.js";
import { PostgresBibleKnowledgeRepository } from "./modules/bible-knowledge/postgres-bible-knowledge.repository.js";
import { InMemoryBibleVerseNoteRepository } from "./modules/bible-verse-notes/in-memory-bible-verse-note.repository.js";
import { PostgresBibleVerseNoteRepository } from "./modules/bible-verse-notes/postgres-bible-verse-note.repository.js";
import { InMemoryCareRepository } from "./modules/care/in_memory_care.repository.js";
import { PostgresCareRepository } from "./modules/care/postgres_care.repository.js";
import { InMemoryCourseRepository } from "./modules/courses/in-memory-course.repository.js";
import { PostgresCourseRepository } from "./modules/courses/postgres-course.repository.js";
import { InMemoryGivingRepository } from "./modules/giving/in-memory-giving.repository.js";
import { PostgresGivingRepository } from "./modules/giving/postgres-giving.repository.js";
import { InMemoryGroupRepository } from "./modules/groups/in-memory-group.repository.js";
import { PostgresGroupRepository } from "./modules/groups/postgres-group.repository.js";
import { InMemoryEventRecapRepository } from "./modules/event-recaps/in_memory_event_recap.repository.js";
import { PostgresEventRecapRepository } from "./modules/event-recaps/postgres_event_recap.repository.js";
import { InMemoryLifePostRepository } from "./modules/life/in-memory-life-post.repository.js";
import { PostgresLifePostRepository } from "./modules/life/postgres-life-post.repository.js";
import { InMemoryMemberRepository } from "./modules/members/in-memory-member.repository.js";
import type { MemberRepository } from "./modules/members/member.repository.js";
import { PostgresMemberRepository } from "./modules/members/postgres-member.repository.js";
import { inMemoryMediaRepositories } from "./modules/media/in-memory-media.repository.js";
import { PostgresMediaRepository } from "./modules/media/postgres-media.repository.js";
import type { InMemoryMediaCleanupRepository } from "./modules/media/in_memory_media_cleanup.repository.js";
import { PostgresMediaCleanupRepository } from "./modules/media/postgres_media_cleanup.repository.js";
import { InMemoryMemberAuthRepository } from "./modules/members/auth/in-memory-member-auth.repository.js";
import { PostgresMemberAuthRepository } from "./modules/members/auth/postgres-member-auth.repository.js";
import { InMemoryNewcomerRepository } from "./modules/newcomers/in-memory-newcomer.repository.js";
import { PostgresNewcomerRepository } from "./modules/newcomers/postgres-newcomer.repository.js";
import { inMemoryNotificationRepositories } from "./modules/notifications/in_memory_notification_outbox.js";
import { PostgresNotificationDeliveryRepository } from "./modules/notifications/postgres-notification-delivery.repository.js";
import { PostgresNotificationInboxRepository } from "./modules/notifications/postgres-notification-inbox.repository.js";
import { PostgresPushRepository } from "./modules/notifications/postgres-push.repository.js";
import { InMemoryPrayerRepository } from "./modules/prayer/in-memory-prayer.repository.js";
import { PostgresPrayerRepository } from "./modules/prayer/postgres-prayer.repository.js";
import { InMemoryReadingPlanRepository } from "./modules/reading-plans/in-memory-reading-plan.repository.js";
import { PostgresReadingPlanRepository } from "./modules/reading-plans/postgres-reading-plan.repository.js";
import { inMemorySermonRepositories } from "./modules/sermons/in-memory-sermon.repository.js";
import { InMemorySermonProgressRepository } from "./modules/sermons/in_memory_sermon_progress.repository.js";
import { PostgresSermonRepository } from "./modules/sermons/postgres-sermon.repository.js";
import { PostgresSermonAudioCleanupRepository } from "./modules/sermons/postgres_sermon_audio_cleanup.repository.js";
import { PostgresSermonProgressRepository } from "./modules/sermons/postgres_sermon_progress.repository.js";
import { InMemorySermonDiscussionGuideRepository } from "./modules/sermon-discussion-guides/in-memory-sermon-discussion-guide.repository.js";
import { PostgresSermonDiscussionGuideRepository } from "./modules/sermon-discussion-guides/postgres-sermon-discussion-guide.repository.js";
import { InMemoryServingRepository } from "./modules/serving/in-memory-serving.repository.js";
import { PostgresServingRepository } from "./modules/serving/postgres-serving.repository.js";
import { readChurchTimeZone } from "./modules/settings/church_time_zone.js";
import type { SettingsRepository } from "./modules/settings/settings.repository.js";
import { InMemorySettingsRepository } from "./modules/settings/in-memory-settings.repository.js";
import { PostgresSettingsRepository } from "./modules/settings/postgres-settings.repository.js";
import { InMemoryWorshipRepository } from "./modules/worship/in_memory_worship.repository.js";
import { PostgresWorshipRepository } from "./modules/worship/postgres_worship.repository.js";
import type { AppDb } from "./shared/db/client.js";
import { PostgresRateLimitStore } from "./shared/http/postgres_rate_limit_store.js";
import { InMemoryRateLimitStore } from "./shared/http/rate_limit_store.js";

export type AppRepositoryOptions = {
  onRateLimitPruneError: (error: unknown) => void;
};

// Chooses every repository and the rate limit store: Postgres when the app
// has a database, in-memory otherwise (mock-data mode and route tests).
export function createAppRepositories(
  db: AppDb | null,
  options: AppRepositoryOptions
) {
  // One counter store for every limiter, shared by all API processes in
  // Postgres mode. The in-memory store is per process and used only without a
  // database (mock-data mode and route tests).
  const rateLimitStore = db
    ? new PostgresRateLimitStore(db, {
        onPruneError: options.onRateLimitPruneError
      })
    : new InMemoryRateLimitStore();
  const auditRepository = db
    ? new PostgresAuditRepository(db)
    : new InMemoryAuditRepository();
  const sermonProgressRepository = db
    ? new PostgresSermonProgressRepository(db)
    : new InMemorySermonProgressRepository();
  const adminAuthRepository = db
    ? new PostgresAdminAuthRepository(db)
    : new InMemoryAdminAuthRepository(auditRepository);
  const bibleKnowledgeRepository = db
    ? new PostgresBibleKnowledgeRepository(db)
    : new InMemoryBibleKnowledgeRepository(auditRepository);
  const bibleVerseNoteRepository = db
    ? new PostgresBibleVerseNoteRepository(db)
    : new InMemoryBibleVerseNoteRepository(auditRepository);
  const inMemoryMedia = inMemoryMediaRepositories(auditRepository);
  const { mediaRepository, mediaCleanupRepository } = db
    ? {
        mediaRepository: new PostgresMediaRepository(db),
        mediaCleanupRepository: new PostgresMediaCleanupRepository(db)
      }
    : inMemoryMedia;
  const contentLocalizationRepository = db
    ? new PostgresContentLocalizationRepository(db)
    : new InMemoryContentLocalizationRepository(auditRepository);
  const settingsRepository = db
    ? new PostgresSettingsRepository(db)
    : new InMemorySettingsRepository(auditRepository);
  const contentTranslationChunkRepository = db
    ? new PostgresContentTranslationChunkRepository(db)
    : new InMemoryContentTranslationChunkRepository();
  const readingPlanRepository = db
    ? new PostgresReadingPlanRepository(db)
    : new InMemoryReadingPlanRepository(auditRepository);
  const inMemoryMembers = new InMemoryMemberRepository(auditRepository);
  const memberRepository = db
    ? new PostgresMemberRepository(db)
    : inMemoryMembers;
  const groupRepository = db
    ? new PostgresGroupRepository(db)
    : new InMemoryGroupRepository(auditRepository, memberRepository);
  const courseRepository = db
    ? new PostgresCourseRepository(db)
    : new InMemoryCourseRepository(auditRepository);
  const servingRepository = db
    ? new PostgresServingRepository(db)
    : new InMemoryServingRepository(auditRepository);
  const careRepository = db
    ? new PostgresCareRepository(db)
    : new InMemoryCareRepository(auditRepository);
  const newcomerRepository = db
    ? new PostgresNewcomerRepository(db)
    : new InMemoryNewcomerRepository(auditRepository);
  const sermonDiscussionGuideRepository = db
    ? new PostgresSermonDiscussionGuideRepository(db)
    : new InMemorySermonDiscussionGuideRepository(auditRepository);
  const {
    sermonRepository,
    sermonAudioCleanupRepository,
    lifePostRepository,
    prayerRepository,
    memberAuthRepository,
    churchDirectoryRepository,
    givingRepository,
    pushRepository,
    notificationDeliveryRepository,
    notificationInboxRepository
  } = db
    ? publishingRepositories(db, memberRepository)
    : inMemoryPublishingRepositories(
        auditRepository,
        inMemoryMembers,
        inMemoryMedia.mediaCleanupRepository,
        contentLocalizationRepository,
        settingsRepository
      );

  const eventRecapRepository = db
    ? new PostgresEventRecapRepository(db)
    : new InMemoryEventRecapRepository(auditRepository, lifePostRepository);
  const worshipRepository = db
    ? new PostgresWorshipRepository(db)
    : new InMemoryWorshipRepository(auditRepository);

  return {
    rateLimitStore,
    auditRepository,
    sermonRepository,
    sermonAudioCleanupRepository,
    sermonProgressRepository,
    adminAuthRepository,
    bibleKnowledgeRepository,
    bibleVerseNoteRepository,
    mediaCleanupRepository,
    mediaRepository,
    lifePostRepository,
    eventRecapRepository,
    worshipRepository,
    churchDirectoryRepository,
    contentLocalizationRepository,
    settingsRepository,
    prayerRepository,
    contentTranslationChunkRepository,
    readingPlanRepository,
    givingRepository,
    memberRepository,
    groupRepository,
    courseRepository,
    servingRepository,
    careRepository,
    newcomerRepository,
    sermonDiscussionGuideRepository,
    memberAuthRepository,
    pushRepository,
    notificationDeliveryRepository,
    notificationInboxRepository
  };
}

// The repositories of changes that queue notifications, and the notification
// repositories they queue them in. A Postgres change writes its notification
// in its own transaction (the outbox), and a password reset unlinks the
// member's push devices in its own.
function publishingRepositories(
  db: AppDb,
  memberRepository: MemberRepository
) {
  return {
    memberAuthRepository: new PostgresMemberAuthRepository(
      db,
      memberRepository
    ),
    churchDirectoryRepository: new PostgresChurchDirectoryRepository(db),
    givingRepository: new PostgresGivingRepository(db),
    sermonRepository: new PostgresSermonRepository(db),
    sermonAudioCleanupRepository: new PostgresSermonAudioCleanupRepository(db),
    lifePostRepository: new PostgresLifePostRepository(db),
    prayerRepository: new PostgresPrayerRepository(db),
    pushRepository: new PostgresPushRepository(db),
    notificationDeliveryRepository: new PostgresNotificationDeliveryRepository(
      db
    ),
    notificationInboxRepository: new PostgresNotificationInboxRepository(db)
  };
}

// In memory, a change queues its notification in the shared notification
// stores and takes it back when the change or its audit fails; the member
// sign-in unlinks devices in the same push store.
function inMemoryPublishingRepositories(
  auditRepository: AuditLogWriter,
  memberRepository: InMemoryMemberRepository,
  mediaCleanupRepository: InMemoryMediaCleanupRepository,
  contentLocalizationRepository: ContentLocalizationRepository,
  settingsRepository: SettingsRepository
) {
  const notifications = inMemoryNotificationRepositories(
    auditRepository,
    memberRepository,
    contentLocalizationRepository
  );
  const memberAuthRepository = new InMemoryMemberAuthRepository(
    memberRepository,
    auditRepository,
    notifications.pushRepository
  );
  return {
    ...inMemorySermonRepositories(
      auditRepository,
      notifications.notificationOutbox
    ),
    lifePostRepository: new InMemoryLifePostRepository(
      auditRepository,
      notifications.notificationOutbox
    ),
    prayerRepository: new InMemoryPrayerRepository(
      auditRepository,
      notifications.notificationOutbox
    ),
    memberAuthRepository,
    churchDirectoryRepository: new InMemoryChurchDirectoryRepository(
      auditRepository,
      memberRepository,
      (userId) => memberAuthRepository.provedEmailOf(userId),
      mediaCleanupRepository
    ),
    // A member's gifts are found by the email they proved to own.
    givingRepository: new InMemoryGivingRepository(
      auditRepository,
      (userId) => memberAuthRepository.provedEmailOf(userId),
      () => readChurchTimeZone(settingsRepository)
    ),
    pushRepository: notifications.pushRepository,
    notificationDeliveryRepository:
      notifications.notificationDeliveryRepository,
    notificationInboxRepository: notifications.notificationInboxRepository
  };
}
