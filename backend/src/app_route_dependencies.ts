import type { registerAdminAuditRoutes } from "./modules/admin/audit/admin-audit.routes.js";
import type { registerAdminAppReleaseRoutes } from "./modules/admin/app-releases/admin_app_releases.routes.js";
import type { registerAdminAuthRoutes } from "./modules/admin/auth/admin-auth.routes.js";
import type { registerAdminRegistrationRoutes } from "./modules/admin/auth/admin_registration.routes.js";
import type { registerAdminDashboardRoutes } from "./modules/admin/dashboard/admin-dashboard.routes.js";
import type { registerAdminChurchDirectoryRoutes } from "./modules/admin/church-directory/admin_church_directory.routes.js";
import type { registerAdminWorshipRoutes } from "./modules/admin/worship/admin_worship.routes.js";
import type { registerAdminEventRecapRoutes } from "./modules/admin/life-posts/admin_event_recap.routes.js";
import type { registerAdminMediaRoutes } from "./modules/admin/media/admin-media.routes.js";
import type { registerAdminNotificationRoutes } from "./modules/admin/notifications/admin_notifications.routes.js";
import type { registerAdminSearchRoutes } from "./modules/admin/search/admin_search.routes.js";
import type { registerAdminSermonRoutes } from "./modules/admin/sermons/admin-sermons.routes.js";
import type { registerAiRoutes } from "./modules/ai/ai.routes.js";
import type { registerBibleKnowledgeRoutes } from "./modules/bible-knowledge/bible-knowledge.routes.js";
import type { registerBibleVerseNoteRoutes } from "./modules/bible-verse-notes/bible-verse-note.routes.js";
import type { registerCareRoutes } from "./modules/care/care.routes.js";
import type { registerContentLocalizationRoutes } from "./modules/content-localization/content-localization.routes.js";
import type { registerCourseRoutes } from "./modules/courses/course.routes.js";
import type { registerPublicGivingRoutes } from "./modules/giving/public_giving.routes.js";
import type { registerMemberGivingRoutes } from "./modules/giving/member-giving.routes.js";
import type { registerGroupRoutes } from "./modules/groups/group.routes.js";
import type { registerHealthRoutes } from "./modules/health/health.routes.js";
import type { registerLifeRoutes } from "./modules/life/life.routes.js";
import type { registerMediaRoutes } from "./modules/media/media.routes.js";
import type { registerMemberAuthRoutes } from "./modules/members/auth/member-auth.routes.js";
import type { registerNewcomerRoutes } from "./modules/newcomers/newcomer.routes.js";
import type { registerMemberNotificationRoutes } from "./modules/notifications/member-notification.routes.js";
import type { registerPrayerRoutes } from "./modules/prayer/prayer.routes.js";
import type { registerReadingPlanRoutes } from "./modules/reading-plans/reading-plan.routes.js";
import type { registerSermonDiscussionGuideRoutes } from "./modules/sermon-discussion-guides/sermon-discussion-guide.routes.js";
import type { registerSermonRoutes } from "./modules/sermons/sermon.routes.js";
import type { registerServingRoutes } from "./modules/serving/serving.routes.js";
import type { registerSettingsRoutes } from "./modules/settings/settings.routes.js";

/** The services and helpers the route registrars take. */
export type AppRouteDependencies = {
  adminAuthService: Parameters<typeof registerAdminAuthRoutes>[1];
  adminAuthRateLimiter: Parameters<typeof registerAdminAuthRoutes>[3];
  androidAppService: Parameters<typeof registerAdminAppReleaseRoutes>[1];
  adminRegistrationService: Parameters<
    typeof registerAdminRegistrationRoutes
  >[1];
  anonymousWriteRateLimiter: Parameters<typeof registerNewcomerRoutes>[2];
  adminSearchService: Parameters<typeof registerAdminSearchRoutes>[1];
  aiRateLimiter: Parameters<typeof registerAiRoutes>[4];
  aiManagementService: Parameters<typeof registerAiRoutes>[5];
  contentLocalizationService: Parameters<typeof registerContentLocalizationRoutes>[1];
  contentLocalizationResourceDirectory: Parameters<typeof registerContentLocalizationRoutes>[2];
  contentLocalizationAiService: Parameters<typeof registerContentLocalizationRoutes>[3];
  contentLocalizationAiManagementService: Parameters<typeof registerContentLocalizationRoutes>[4];
  contentLocalizationAuditService: Parameters<typeof registerContentLocalizationRoutes>[5];
  contentLocalizationAiRateLimiter: Parameters<typeof registerContentLocalizationRoutes>[6];
  aiService: Parameters<typeof registerAiRoutes>[1];
  auditService: Parameters<typeof registerAdminAuditRoutes>[1];
  bibleKnowledgeService: Parameters<typeof registerBibleKnowledgeRoutes>[1];
  bibleVerseNoteService: Parameters<typeof registerBibleVerseNoteRoutes>[1];
  careService: Parameters<typeof registerCareRoutes>[1];
  courseService: Parameters<typeof registerCourseRoutes>[1];
  eventRecapService: Parameters<typeof registerAdminEventRecapRoutes>[1];
  givingCheckoutService: Parameters<typeof registerPublicGivingRoutes>[1];
  givingService: Parameters<typeof registerMemberGivingRoutes>[1];
  groupService: Parameters<typeof registerGroupRoutes>[1];
  healthDatabaseProbe: Parameters<typeof registerHealthRoutes>[2];
  lifePostService: Parameters<typeof registerLifeRoutes>[1];
  mediaService: Parameters<typeof registerMediaRoutes>[1];
  mediaCleanupService: Parameters<typeof registerAdminMediaRoutes>[2];
  mediaUsageService: Parameters<typeof registerAdminMediaRoutes>[3];
  memberAuthService: Parameters<typeof registerMemberAuthRoutes>[1];
  memberService: Parameters<typeof registerMemberAuthRoutes>[2];
  memberAuthRateLimiter: Parameters<typeof registerMemberAuthRoutes>[3];
  ministryAnalyticsService: Parameters<typeof registerAdminDashboardRoutes>[1];
  newcomerService: Parameters<typeof registerNewcomerRoutes>[1];
  notificationDeliveryRepository: Parameters<
    typeof registerAdminNotificationRoutes
  >[1];
  notificationInboxService: Parameters<typeof registerMemberNotificationRoutes>[2];
  notificationService: Parameters<typeof registerMemberNotificationRoutes>[1];
  prayerService: Parameters<typeof registerPrayerRoutes>[1];
  readingPlanService: Parameters<typeof registerReadingPlanRoutes>[1];
  sermonDiscussionGuideService: Parameters<
    typeof registerSermonDiscussionGuideRoutes
  >[1];
  sermonService: Parameters<typeof registerSermonRoutes>[1];
  sermonAudioCleanupService: Parameters<typeof registerAdminSermonRoutes>[2];
  sermonProgressService: Parameters<typeof registerSermonRoutes>[2];
  servingService: Parameters<typeof registerServingRoutes>[1];
  settingsService: Parameters<typeof registerSettingsRoutes>[1];
  churchDirectoryService: Parameters<typeof registerAdminChurchDirectoryRoutes>[1];
  worshipService: Parameters<typeof registerAdminWorshipRoutes>[1];
};
