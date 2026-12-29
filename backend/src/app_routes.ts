import type { AdminPermission } from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";

import type { AppConfig } from "./config/env.js";
import { registerAdminAppRoutes } from "./app_admin_routes.js";
import type { AppRouteDependencies } from "./app_route_dependencies.js";
import { requirePermission } from "./modules/admin/auth/admin-auth.middleware.js";
import { registerAiRoutes } from "./modules/ai/ai.routes.js";
import { registerContentLocalizationRoutes } from "./modules/content-localization/content-localization.routes.js";
import { registerBibleKnowledgeRoutes } from "./modules/bible-knowledge/bible-knowledge.routes.js";
import { registerBibleVerseNoteRoutes } from "./modules/bible-verse-notes/bible-verse-note.routes.js";
import { registerCareRoutes } from "./modules/care/care.routes.js";
import { registerCourseRoutes } from "./modules/courses/course.routes.js";
import {
  registerMemberGivingRoutes,
  registerStripeGivingWebhookRoutes
} from "./modules/giving/member-giving.routes.js";
import { registerPublicGivingRoutes } from "./modules/giving/public_giving.routes.js";
import { registerGroupRoutes } from "./modules/groups/group.routes.js";
import { registerHealthRoutes } from "./modules/health/health.routes.js";
import { registerLifeRoutes } from "./modules/life/life.routes.js";
import { registerMediaRoutes } from "./modules/media/media.routes.js";
import { registerChurchDirectoryRoutes } from "./modules/church-directory/church_directory.routes.js";
import { registerMemberAuthRoutes } from "./modules/members/auth/member-auth.routes.js";
import { registerMemberNotificationRoutes } from "./modules/notifications/member-notification.routes.js";
import { registerNewcomerRoutes } from "./modules/newcomers/newcomer.routes.js";
import { registerPrayerRoutes } from "./modules/prayer/prayer.routes.js";
import { registerPublicEventRoutes } from "./modules/public/public_events.routes.js";
import { registerPublicLandingRoutes } from "./modules/public/public_landing.routes.js";
import { registerPublicSiteIndexRoutes } from "./modules/public/public_site_index.routes.js";
import { registerPublicWorshipRoutes } from "./modules/public/public_worship.routes.js";
import { registerReadingPlanRoutes } from "./modules/reading-plans/reading-plan.routes.js";
import { registerSermonDiscussionGuideRoutes } from "./modules/sermon-discussion-guides/sermon-discussion-guide.routes.js";
import { registerSermonRoutes } from "./modules/sermons/sermon.routes.js";
import { registerServingRoutes } from "./modules/serving/serving.routes.js";
import { registerSettingsRoutes } from "./modules/settings/settings.routes.js";

export async function registerAppRoutes(
  app: FastifyInstance,
  config: AppConfig,
  dependencies: AppRouteDependencies
) {
  const adminPermission = (permission: AdminPermission) =>
    requirePermission(dependencies.adminAuthService, permission);

  await registerHealthRoutes(app, config, dependencies.healthDatabaseProbe);
  await registerPublicLandingRoutes(
    app,
    dependencies.settingsService,
    dependencies.lifePostService,
    dependencies.contentLocalizationService,
    dependencies.mediaService,
    dependencies.givingCheckoutService
  );
  await registerPublicEventRoutes(app, {
    lifePosts: dependencies.lifePostService,
    localizations: dependencies.contentLocalizationService,
    media: dependencies.mediaService,
    recaps: dependencies.eventRecapService,
    settings: dependencies.settingsService,
    publicWebOrigin: config.publicWebOrigin
  });
  await registerPublicSiteIndexRoutes(app, {
    checkout: dependencies.givingCheckoutService,
    lifePosts: dependencies.lifePostService,
    publicWebOrigin: config.publicWebOrigin,
    recaps: dependencies.eventRecapService
  });
  await registerPublicWorshipRoutes(app, dependencies.worshipService);
  await registerMediaRoutes(app, dependencies.mediaService);
  await registerSermonRoutes(
    app,
    dependencies.sermonService,
    dependencies.sermonProgressService,
    dependencies.memberAuthService,
    dependencies.contentLocalizationService,
    dependencies.anonymousWriteRateLimiter
  );
  await registerSermonDiscussionGuideRoutes(
    app,
    dependencies.sermonDiscussionGuideService,
    dependencies.memberAuthService,
    dependencies.anonymousWriteRateLimiter
  );
  await registerLifeRoutes(
    app,
    dependencies.lifePostService,
    dependencies.memberAuthService
  );
  await registerBibleKnowledgeRoutes(app, dependencies.bibleKnowledgeService);
  await registerBibleVerseNoteRoutes(
    app,
    dependencies.bibleVerseNoteService,
    dependencies.memberAuthService,
    adminPermission,
    dependencies.anonymousWriteRateLimiter
  );
  await registerSettingsRoutes(app, dependencies.settingsService);
  await registerMemberAuthRoutes(
    app,
    dependencies.memberAuthService,
    dependencies.memberService,
    dependencies.memberAuthRateLimiter
  );
  await registerMemberNotificationRoutes(
    app,
    dependencies.notificationService,
    dependencies.notificationInboxService,
    dependencies.memberAuthService
  );
  await registerPrayerRoutes(
    app,
    dependencies.prayerService,
    dependencies.memberAuthService,
    dependencies.anonymousWriteRateLimiter
  );
  await registerReadingPlanRoutes(
    app,
    dependencies.readingPlanService,
    dependencies.memberAuthService,
    dependencies.anonymousWriteRateLimiter
  );
  await registerGroupRoutes(
    app,
    dependencies.groupService,
    dependencies.memberAuthService
  );
  await registerCourseRoutes(
    app,
    dependencies.courseService,
    dependencies.memberAuthService
  );
  await registerServingRoutes(
    app,
    dependencies.servingService,
    dependencies.memberAuthService
  );
  await registerCareRoutes(
    app,
    dependencies.careService,
    dependencies.memberAuthService
  );
  await registerChurchDirectoryRoutes(
    app,
    dependencies.churchDirectoryService,
    dependencies.memberAuthService
  );
  await registerNewcomerRoutes(
    app,
    dependencies.newcomerService,
    dependencies.anonymousWriteRateLimiter
  );
  await registerPublicGivingRoutes(
    app,
    dependencies.givingCheckoutService,
    dependencies.anonymousWriteRateLimiter
  );
  await registerMemberGivingRoutes(
    app,
    dependencies.givingService,
    dependencies.memberAuthService,
    dependencies.auditService
  );
  await registerStripeGivingWebhookRoutes(app, dependencies.givingService);
  await registerContentLocalizationRoutes(app, dependencies.contentLocalizationService, dependencies.contentLocalizationResourceDirectory, dependencies.contentLocalizationAiService, dependencies.contentLocalizationAiManagementService, dependencies.contentLocalizationAuditService, dependencies.contentLocalizationAiRateLimiter, adminPermission);
  await registerAiRoutes(
    app,
    dependencies.aiService,
    dependencies.memberAuthService,
    dependencies.auditService,
    dependencies.aiRateLimiter,
    dependencies.aiManagementService,
    adminPermission
  );
  await registerAdminAppRoutes(app, dependencies, adminPermission);
}
