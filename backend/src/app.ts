import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import sensible from "@fastify/sensible";
import { sql } from "drizzle-orm";
import Fastify from "fastify";

import { createAppRepositories } from "./app_repositories.js";
import { registerAppRoutes } from "./app_routes.js";
import type { AppConfig } from "./config/env.js";
import { createManagedDbFromConfig } from "./shared/db/client.js";
import { loggableError } from "./shared/db/database_error_log.js";
import { AdminAuthService } from "./modules/admin/auth/admin-auth.service.js";
import { AdminRegistrationService } from "./modules/admin/auth/admin_registration.service.js";
import { AdminAuthRateLimiter } from "./modules/admin/auth/admin_auth_rate_limiter.js";
import { MinistryAnalyticsService } from "./modules/admin/dashboard/ministry_analytics.service.js";
import { AdminSearchService } from "./modules/admin/search/admin_search.service.js";
import { AuditService } from "./modules/audit/audit.service.js";
import { createAiProvider } from "./modules/ai/ai-provider.factory.js";
import { AiRateLimiter } from "./modules/ai/ai-rate-limiter.js";
import { AiManagementService } from "./modules/ai/ai-management.service.js";
import { AiService } from "./modules/ai/ai.service.js";
import { ChurchDirectoryService } from "./modules/church-directory/church_directory.service.js";
import { DirectoryPhotoService } from "./modules/church-directory/directory_photo.service.js";
import { ContentLocalizationService } from "./modules/content-localization/content-localization.service.js";
import { ContentTranslationService } from "./modules/content-localization/content_translation.service.js";
import { ApplicationContentLocalizationResourceDirectory } from "./modules/content-localization/content-localization-resource-directory.js";
import { BibleKnowledgeService } from "./modules/bible-knowledge/bible-knowledge.service.js";
import { BibleVerseNoteService } from "./modules/bible-verse-notes/bible-verse-note.service.js";
import { CareService } from "./modules/care/care.service.js";
import { CourseService } from "./modules/courses/course.service.js";
import { GivingCheckoutService } from "./modules/giving/giving_checkout.service.js";
import { GivingService } from "./modules/giving/giving.service.js";
import { createStripeGivingProvider } from "./modules/giving/stripe-giving.provider.js";
import { GroupService } from "./modules/groups/group.service.js";
import { RepositoryGroupMaterialDirectory } from "./modules/groups/group_material_directory.js";
import { LifePostService } from "./modules/life/life-post.service.js";
import { EventRecapService } from "./modules/event-recaps/event_recap.service.js";
import { WorshipService } from "./modules/worship/worship.service.js";
import { EventRecapMediaUsageProvider } from "./modules/event-recaps/event_recap_media_usage.provider.js";
import { LifePostMediaUsageProvider } from "./modules/life/life_post_media_usage.provider.js";
import { MemberService } from "./modules/members/member.service.js";
import { MediaService } from "./modules/media/media.service.js";
import { MediaStorageService } from "./modules/media/media-storage.service.js";
import { MediaCleanupService } from "./modules/media/media_cleanup.service.js";
import { MediaUsageService } from "./modules/media/media_usage.service.js";
import { MemberAuthCleanupScheduler } from "./modules/members/auth/member_auth_cleanup_scheduler.js";
import { MemberAuthService } from "./modules/members/auth/member-auth.service.js";
import { MemberAuthRateLimiter } from "./modules/members/auth/member_auth_rate_limiter.js";
import { createMemberEmailVerificationProvider } from "./modules/members/auth/member-email-verification.provider.js";
import { createFirebaseIdentityVerifier } from "./modules/members/auth/firebase-identity.verifier.js";
import { NewcomerService } from "./modules/newcomers/newcomer.service.js";
import { NotificationInboxService } from "./modules/notifications/notification-inbox.service.js";
import { NotificationRetryScheduler } from "./modules/notifications/notification_retry_scheduler.js";
import { NotificationService } from "./modules/notifications/notification.service.js";
import { createPushProvider } from "./modules/notifications/push-provider.factory.js";
import { PrayerService } from "./modules/prayer/prayer.service.js";
import { ReadingPlanService } from "./modules/reading-plans/reading-plan.service.js";
import { RepositoryReadingPlanUserDirectory } from "./modules/reading-plans/reading_plan_user_directory.js";
import { SermonAudioStorageService } from "./modules/sermons/sermon-audio-storage.service.js";
import { SermonAudioCleanupService } from "./modules/sermons/sermon_audio_cleanup.service.js";
import { SermonMediaUsageProvider } from "./modules/sermons/sermon_media_usage.provider.js";
import { SermonProgressService } from "./modules/sermons/sermon_progress.service.js";
import { SermonService } from "./modules/sermons/sermon.service.js";
import { SermonDiscussionGuideService } from "./modules/sermon-discussion-guides/sermon-discussion-guide.service.js";
import { ServingService } from "./modules/serving/serving.service.js";
import { FeatureSwitches } from "./modules/settings/feature_switches.js";
import { readEndOfChurchDay } from "./modules/settings/church_time_zone.js";
import { AndroidAppService } from "./modules/app-releases/android_app.service.js";
import { publicBucketStore } from "./modules/app-releases/public_file_store.js";
import { SettingsService } from "./modules/settings/settings.service.js";
import { PublicLandingMediaUsageProvider } from "./modules/public/public_landing_media_usage.provider.js";
import { ObjectCleanupRetryScheduler } from "./shared/object_cleanup/object_cleanup_retry_scheduler.js";
import type { IntervalScheduler } from "./shared/scheduling/interval_scheduler.js";
import { AnonymousWriteRateLimiter } from "./shared/http/anonymous-write-rate-limiter.js";
import {
  handleFrameworkError,
  registerErrorHandler
} from "./shared/http/error-handler.js";
import {
  appLoggerOptions,
  type LogStream
} from "./shared/http/request_logging.js";

export type BuildAppOptions = {
  // Where log lines go instead of stdout; tests pass one to read them.
  logStream?: LogStream;
};

export async function buildApp(
  config: AppConfig,
  options: BuildAppOptions = {}
) {
  const app = Fastify({
    logger: appLoggerOptions(config.nodeEnv, options.logStream),
    requestIdHeader: "x-request-id",
    frameworkErrors: handleFrameworkError,
    trustProxy: config.trustProxy
  });

  await app.register(helmet);
  await app.register(cors, {
    origin: webCorsOrigins(config),
    credentials: true
  });
  await app.register(sensible);

  app.addContentTypeParser(
    /^image\/.*$/,
    { parseAs: "buffer" },
    (_request, body, done) => done(null, body)
  );

  // A request without a body, such as a DELETE, may still name its type.
  const parseJson = app.getDefaultJsonParser("error", "error");
  app.addContentTypeParser<string>(
    "application/json",
    { parseAs: "string" },
    (request, body, done) =>
      body === "" ? done(null, undefined) : parseJson(request, body, done)
  );

  registerErrorHandler(app);

  const managedDb = config.useMockData
    ? null
    : createManagedDbFromConfig(config, (connectionError) =>
        app.log.error({ connectionError }, "database connection lost")
      );
  const db = managedDb?.db ?? null;
  if (managedDb) {
    app.addHook("onClose", async () => {
      await managedDb.close();
    });
  }
  const {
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
  } = createAppRepositories(db, {
    onRateLimitPruneError: (error) =>
      app.log.warn({ err: loggableError(error) }, "rate limit bucket cleanup failed")
  });
  const auditService = new AuditService(auditRepository);
  const sermonAudioStorageService = SermonAudioStorageService.fromConfig(config);
  const sermonAudioCleanupService = new SermonAudioCleanupService(
    sermonAudioCleanupRepository,
    sermonAudioStorageService,
    auditRepository
  );
  const adminAuthService = new AdminAuthService(config, adminAuthRepository);
  const adminAuthRateLimiter = new AdminAuthRateLimiter({
    windowMs: config.adminAuthRateLimitWindowMs ?? 900_000,
    ipLimit: config.adminAuthRateLimitPerIp ?? 20,
    refreshIpLimit: config.adminAuthRefreshRateLimitPerIp ?? 120,
    accountLimit: config.adminAuthRateLimitPerAccount ?? 10,
    store: rateLimitStore
  });
  const aiService = new AiService(createAiProvider(config), {
    auditEnabled: config.aiAuditEnabled,
    maxOutputTokens: config.aiMaxOutputTokens
  });
  const aiRateLimiter = new AiRateLimiter({
    windowMs: config.aiRateLimitWindowMs,
    adminLimit: config.aiAdminRateLimitPerWindow,
    memberLimit: config.aiMemberRateLimitPerWindow,
    store: rateLimitStore
  });
  const bibleKnowledgeService = new BibleKnowledgeService(
    bibleKnowledgeRepository
  );
  const bibleVerseNoteService = new BibleVerseNoteService(
    bibleVerseNoteRepository
  );
  const mediaStorageService = MediaStorageService.fromConfig(config);
  const mediaCleanupService = new MediaCleanupService(
    mediaCleanupRepository,
    mediaStorageService,
    auditRepository
  );
  const mediaService = new MediaService(
    mediaRepository,
    mediaStorageService,
    mediaCleanupService
  );
  const sermonService = new SermonService(
    sermonRepository,
    sermonAudioStorageService,
    sermonAudioCleanupService,
    mediaService
  );
  const sermonProgressService = new SermonProgressService(
    sermonProgressRepository,
    sermonService
  );
  const contentLocalizationService = new ContentLocalizationService(
    contentLocalizationRepository
  );
  const lifePostService = new LifePostService(
    lifePostRepository,
    mediaService,
    contentLocalizationService
  );
  const eventRecapService = new EventRecapService(
    eventRecapRepository,
    lifePostService,
    mediaService
  );
  const worshipService = new WorshipService(worshipRepository, settingsRepository);
  const featureSwitches = new FeatureSwitches(settingsRepository);
  const churchDirectoryService = new ChurchDirectoryService(
    churchDirectoryRepository,
    new DirectoryPhotoService(
      churchDirectoryRepository,
      mediaStorageService,
      mediaCleanupService
    ),
    featureSwitches,
    rateLimitStore
  );
  const prayerService = new PrayerService(prayerRepository, featureSwitches);
  const settingsService = new SettingsService(settingsRepository, mediaService);
  const mediaUsageService = new MediaUsageService([
    new LifePostMediaUsageProvider(lifePostRepository),
    new EventRecapMediaUsageProvider(eventRecapRepository),
    new SermonMediaUsageProvider(sermonRepository),
    new PublicLandingMediaUsageProvider(settingsRepository)
  ]);
  const aiManagementService = new AiManagementService(
    config,
    settingsRepository,
    auditService,
    aiService
  );
  const contentTranslationService = new ContentTranslationService(
    contentLocalizationService,
    contentTranslationChunkRepository,
    aiService
  );
  const contentLocalizationResourceDirectory = new ApplicationContentLocalizationResourceDirectory(
    lifePostService,
    eventRecapService,
    sermonService
  );
  const stripeGivingProvider = createStripeGivingProvider(config);
  const givingService = new GivingService(
    givingRepository,
    stripeGivingProvider,
    settingsRepository
  );
  const givingCheckoutService = new GivingCheckoutService(
    givingRepository,
    featureSwitches,
    settingsRepository,
    config.publicWebOrigin,
    stripeGivingProvider
  );
  const memberService = new MemberService(memberRepository);
  const careService = new CareService(
    careRepository,
    adminAuthService,
    () => readEndOfChurchDay(settingsService)
  );
  const newcomerService = new NewcomerService(
    newcomerRepository,
    adminAuthService,
    () => readEndOfChurchDay(settingsService)
  );
  const adminRegistrationService = new AdminRegistrationService(
    adminAuthRepository,
    settingsRepository
  );
  const ministryAnalyticsService = new MinistryAnalyticsService({
    sermons: sermonService,
    lifePosts: lifePostService,
    prayers: prayerService,
    giving: givingService,
    settings: settingsService,
    worship: worshipService,
    members: memberService,
    newcomers: newcomerService,
    care: careService,
    adminRegistration: adminRegistrationService,
    onBuildFailure: (error, context) => {
      app.log.warn(
        { err: loggableError(error), ...context },
        "Dashboard analytics build failed."
      );
    }
  });
  const adminSearchService = new AdminSearchService({
    sermons: sermonService,
    lifePosts: lifePostService,
    members: memberService
  });
  const readingPlanUserDirectory = new RepositoryReadingPlanUserDirectory(
    memberRepository
  );
  const readingPlanService = new ReadingPlanService(
    readingPlanRepository,
    readingPlanUserDirectory
  );
  const courseService = new CourseService(courseRepository);
  const servingService = new ServingService(
    servingRepository,
    memberRepository
  );
  const groupMaterialDirectory = new RepositoryGroupMaterialDirectory(
    readingPlanRepository,
    sermonDiscussionGuideRepository,
    courseRepository
  );
  const groupService = new GroupService(
    groupRepository,
    groupMaterialDirectory
  );
  const sermonDiscussionGuideService = new SermonDiscussionGuideService(
    sermonDiscussionGuideRepository,
    sermonService
  );
  const memberAuthService = new MemberAuthService(
    config,
    memberAuthRepository,
    settingsService,
    app.log,
    createMemberEmailVerificationProvider(config, async () => {
      const name = (await settingsService.getByKey("church.name"))?.value;
      return typeof name === "string" ? name : "";
    }),
    createFirebaseIdentityVerifier(config)
  );
  const memberAuthRateLimiter = new MemberAuthRateLimiter({
    windowMs: config.memberAuthRateLimitWindowMs,
    accountLimit: config.memberAuthRateLimitPerWindow,
    ipLimit: config.memberAuthRateLimitPerIp,
    store: rateLimitStore
  });
  const anonymousWriteRateLimiter = new AnonymousWriteRateLimiter({
    windowMs: config.anonymousWriteRateLimitWindowMs ?? 60_000,
    limit: config.anonymousWriteRateLimitPerWindow ?? 20,
    ipLimit: config.anonymousWriteRateLimitPerIp ?? 120,
    store: rateLimitStore
  });
  const notificationInboxService = new NotificationInboxService(
    notificationInboxRepository
  );
  const pushProvider = createPushProvider(config, {
    onInvalidToken: (pushToken) =>
      pushRepository.revokeMemberDeviceByToken(pushToken).then(
        () => true,
        (error: unknown) => {
          app.log.warn({ err: loggableError(error) }, "push token not revoked");
          return false;
        }
      )
  });
  const notificationService = new NotificationService(
    pushRepository,
    notificationDeliveryRepository,
    notificationInboxService,
    pushProvider,
    memberService
  );
  // Stopped before the database closes: onClose hooks run last to first.
  const runUntilClose = (scheduler: IntervalScheduler) => {
    scheduler.start();
    app.addHook("onClose", () => scheduler.stop());
  };
  app.addHook("onClose", () => memberAuthService.stop());
  runUntilClose(new MemberAuthCleanupScheduler(memberAuthService, app.log));
  if (config.notificationRetrySchedulerEnabled) {
    runUntilClose(
      new NotificationRetryScheduler(notificationService, app.log, {
        intervalMs: config.notificationRetrySchedulerIntervalMs,
        batchSize: config.notificationRetrySchedulerBatchSize
      })
    );
  }
  if (config.objectCleanupRetrySchedulerEnabled) {
    const options = {
      intervalMs: config.objectCleanupRetrySchedulerIntervalMs,
      batchSize: config.objectCleanupRetrySchedulerBatchSize
    };
    runUntilClose(
      new ObjectCleanupRetryScheduler(
        "media",
        mediaCleanupService,
        app.log,
        options
      )
    );
    runUntilClose(
      new ObjectCleanupRetryScheduler(
        "sermon audio",
        sermonAudioCleanupService,
        app.log,
        options
      )
    );
  }
  if (config.bootstrapDevAdmin) {
    await adminAuthService.bootstrapDevAdmin();
  }

  await registerAppRoutes(app, config, {
    adminAuthService,
    adminAuthRateLimiter,
    adminRegistrationService,
    androidAppService: new AndroidAppService(settingsRepository, () =>
      publicBucketStore(config)
    ),
    anonymousWriteRateLimiter,
    adminSearchService,
    aiRateLimiter,
    aiManagementService,
    contentLocalizationService,
    contentLocalizationResourceDirectory,
    contentLocalizationAiService: contentTranslationService,
    contentLocalizationAiManagementService: aiManagementService,
    contentLocalizationAuditService: auditService,
    contentLocalizationAiRateLimiter: aiRateLimiter,
    aiService,
    auditService,
    bibleKnowledgeService,
    bibleVerseNoteService,
    careService,
    courseService,
    eventRecapService,
    worshipService,
    churchDirectoryService,
    givingService,
    givingCheckoutService,
    groupService,
    healthDatabaseProbe: async () => {
      if (db) {
        await db.execute(sql`select 1`);
      }
    },
    lifePostService,
    mediaService,
    mediaCleanupService,
    mediaUsageService,
    memberAuthService,
    memberAuthRateLimiter,
    memberService,
    ministryAnalyticsService,
    newcomerService,
    notificationDeliveryRepository,
    notificationInboxService,
    notificationService,
    prayerService,
    readingPlanService,
    sermonDiscussionGuideService,
    sermonAudioCleanupService,
    sermonProgressService,
    sermonService,
    servingService,
    settingsService
  });

  return app;
}

function webCorsOrigins(config: AppConfig): string[] {
  const configuredOrigins = [config.adminWebOrigin, config.publicWebOrigin]
    .flatMap((value) => value.split(","))
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (config.nodeEnv === "production") {
    return configuredOrigins;
  }

  const devPorts = Array.from({ length: 16 }, (_, index) => 5173 + index);
  const devOrigins = devPorts.flatMap((port) => [
    `http://localhost:${port}`,
    `http://127.0.0.1:${port}`
  ]);

  return [...new Set([...configuredOrigins, ...devOrigins])];
}
