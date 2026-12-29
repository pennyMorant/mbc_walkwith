import type { AdminPermission } from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";

import type { AppRouteDependencies } from "./app_route_dependencies.js";
import { registerAdminAppReleaseRoutes } from "./modules/admin/app-releases/admin_app_releases.routes.js";
import { registerAdminAuditRoutes } from "./modules/admin/audit/admin-audit.routes.js";
import type { requirePermission } from "./modules/admin/auth/admin-auth.middleware.js";
import { registerAdminAuthRoutes } from "./modules/admin/auth/admin-auth.routes.js";
import { registerAdminRegistrationRoutes } from "./modules/admin/auth/admin_registration.routes.js";
import { registerAdminBibleKnowledgeRoutes } from "./modules/admin/bible-knowledge/admin-bible-knowledge.routes.js";
import { registerAdminCareRoutes } from "./modules/admin/care/admin_care.routes.js";
import { registerAdminCourseRoutes } from "./modules/admin/courses/admin-courses.routes.js";
import { registerAdminDashboardRoutes } from "./modules/admin/dashboard/admin-dashboard.routes.js";
import { registerAdminSearchRoutes } from "./modules/admin/search/admin_search.routes.js";
import { registerAdminGivingRoutes } from "./modules/admin/giving/admin-giving.routes.js";
import { registerAdminGroupRoutes } from "./modules/admin/groups/admin-groups.routes.js";
import { registerAdminLifePostRoutes } from "./modules/admin/life-posts/admin-life-posts.routes.js";
import { registerAdminChurchDirectoryRoutes } from "./modules/admin/church-directory/admin_church_directory.routes.js";
import { registerAdminWorshipRoutes } from "./modules/admin/worship/admin_worship.routes.js";
import { registerAdminEventRecapRoutes } from "./modules/admin/life-posts/admin_event_recap.routes.js";
import { registerAdminMemberRoutes } from "./modules/admin/members/admin-members.routes.js";
import { registerAdminMediaRoutes } from "./modules/admin/media/admin-media.routes.js";
import { registerAdminNewcomerRoutes } from "./modules/admin/newcomers/admin-newcomers.routes.js";
import { registerAdminNotificationRoutes } from "./modules/admin/notifications/admin_notifications.routes.js";
import { registerAdminPrayerRequestRoutes } from "./modules/admin/prayer-requests/admin-prayer-requests.routes.js";
import { registerAdminReadingPlanRoutes } from "./modules/admin/reading-plans/admin-reading-plan.routes.js";
import { registerAdminSermonDiscussionRoutes } from "./modules/admin/sermons/admin_sermon_discussion.routes.js";
import { registerAdminSermonRoutes } from "./modules/admin/sermons/admin-sermons.routes.js";
import { registerAdminServingRoutes } from "./modules/admin/serving/admin-serving.routes.js";
import { registerAdminSettingsRoutes } from "./modules/admin/settings/admin-settings.routes.js";
import { registerAdminUserRoutes } from "./modules/admin/users/admin-users.routes.js";

export async function registerAdminAppRoutes(
  app: FastifyInstance,
  dependencies: AppRouteDependencies,
  adminPermission: (
    permission: AdminPermission
  ) => ReturnType<typeof requirePermission>
) {
  await registerAdminAuthRoutes(
    app,
    dependencies.adminAuthService,
    dependencies.auditService,
    dependencies.adminAuthRateLimiter
  );
  await registerAdminRegistrationRoutes(
    app,
    dependencies.adminRegistrationService,
    dependencies.adminAuthRateLimiter
  );
  await registerAdminUserRoutes(
    app,
    dependencies.adminAuthService,
    dependencies.adminRegistrationService,
    adminPermission
  );
  await registerAdminAuditRoutes(app, dependencies.auditService, adminPermission);
  await registerAdminDashboardRoutes(
    app,
    dependencies.ministryAnalyticsService,
    adminPermission
  );
  await registerAdminSearchRoutes(
    app,
    dependencies.adminSearchService,
    adminPermission
  );
  await registerAdminMemberRoutes(
    app,
    dependencies.memberService,
    dependencies.auditService,
    adminPermission
  );
  await registerAdminMediaRoutes(
    app,
    dependencies.mediaService,
    dependencies.mediaCleanupService,
    dependencies.mediaUsageService,
    adminPermission
  );
  await registerAdminBibleKnowledgeRoutes(
    app,
    dependencies.bibleKnowledgeService,
    adminPermission
  );
  await registerAdminLifePostRoutes(
    app,
    dependencies.lifePostService,
    dependencies.mediaService,
    dependencies.notificationService,
    dependencies.auditService,
    dependencies.aiService,
    dependencies.aiManagementService,
    dependencies.aiRateLimiter,
    adminPermission
  );
  await registerAdminEventRecapRoutes(
    app,
    dependencies.eventRecapService,
    adminPermission
  );
  await registerAdminChurchDirectoryRoutes(
    app,
    dependencies.churchDirectoryService,
    adminPermission
  );
  await registerAdminWorshipRoutes(
    app,
    dependencies.worshipService,
    adminPermission
  );
  await registerAdminGroupRoutes(
    app,
    dependencies.groupService,
    adminPermission
  );
  await registerAdminCourseRoutes(
    app,
    dependencies.courseService,
    adminPermission
  );
  await registerAdminServingRoutes(
    app,
    dependencies.servingService,
    adminPermission
  );
  await registerAdminCareRoutes(
    app,
    dependencies.careService,
    dependencies.auditService,
    adminPermission
  );
  await registerAdminNewcomerRoutes(
    app,
    dependencies.newcomerService,
    adminPermission
  );
  await registerAdminPrayerRequestRoutes(
    app,
    dependencies.prayerService,
    dependencies.notificationService,
    dependencies.auditService,
    adminPermission
  );
  await registerAdminReadingPlanRoutes(
    app,
    dependencies.readingPlanService,
    adminPermission
  );
  await registerAdminSermonDiscussionRoutes(
    app,
    dependencies.sermonDiscussionGuideService,
    adminPermission
  );
  await registerAdminGivingRoutes(
    app,
    dependencies.givingService,
    dependencies.auditService,
    adminPermission
  );
  await registerAdminAppReleaseRoutes(
    app,
    dependencies.androidAppService,
    adminPermission
  );
  await registerAdminSettingsRoutes(
    app,
    dependencies.settingsService,
    adminPermission
  );
  await registerAdminNotificationRoutes(
    app,
    dependencies.notificationDeliveryRepository,
    dependencies.notificationService,
    dependencies.auditService,
    adminPermission
  );
  await registerAdminSermonRoutes(
    app,
    dependencies.sermonService,
    dependencies.sermonAudioCleanupService,
    dependencies.notificationService,
    adminPermission
  );
}
