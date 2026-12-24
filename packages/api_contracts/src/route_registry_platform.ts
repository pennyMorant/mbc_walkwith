import type { ApiRouteContractEntry } from "./route-registry.js";

/** Platform, accounts and operations routes: health, settings, the public site, media, admin and member sign-in, admin users, audit logs, dashboard, jobs, notifications, AI and content translation. */
export const platformRouteContracts = [
  {
    featureId: "health",
    surface: "diagnostic",
    owner: "backend",
    contractFile: null,
    sdkDocs: ["docs/operations.md"],
    backendRouteFiles: ["backend/src/modules/health/health.routes.ts"],
    clientFiles: [
      "apps/admin_web/src/core/api/media.ts",
      "apps/admin_web/src/features/media/pages/MediaPage.vue"
    ],
    routes: ["GET /v1/health"],
    notes: "Diagnostic endpoint; response is intentionally small and local to the API surface."
  },
  {
    featureId: "settings",
    surface: "public",
    owner: "settings",
    contractFile: "packages/api_contracts/src/settings.ts",
    sdkDocs: ["docs/sdk/admin.md"],
    backendRouteFiles: [
      "backend/src/modules/settings/settings.routes.ts",
      "backend/src/modules/admin/settings/admin-settings.routes.ts"
    ],
    clientFiles: ["apps/admin_web/src/core/api/settings.ts"],
    routes: [
      "GET /v1/settings/public",
      "GET /v1/admin/settings",
      "GET /v1/admin/settings/completeness",
      "PATCH /v1/admin/settings/:settingKey"
    ]
  },
  {
    featureId: "public_landing",
    surface: "public",
    owner: "public-web",
    contractFile: "packages/api_contracts/src/public.ts",
    sdkDocs: ["docs/sdk/public_web.md", "docs/surfaces/public_web.md"],
    backendRouteFiles: ["backend/src/modules/public/public_landing.routes.ts"],
    clientFiles: [
      "apps/public_web/src/core/api/client.ts",
      "apps/public_web/src/composables/use_landing_content.ts"
    ],
    routes: ["GET /v1/public/landing"],
    notes:
      "Public website configuration, recurring schedules, people profiles, CTA actions, and canonical upcoming Life event projections. Sermon consumption remains owned by the mobile App."
  },
  {
    featureId: "media",
    surface: "public",
    owner: "object-storage",
    contractFile: "packages/api_contracts/src/media.ts",
    sdkDocs: ["docs/sdk/media.md", "docs/capabilities/object_storage.md"],
    backendRouteFiles: [
      "backend/src/modules/media/media.routes.ts",
      "backend/src/modules/admin/media/admin-media.routes.ts"
    ],
    clientFiles: [
      "apps/admin_web/src/core/api/media.ts",
      "apps/admin_web/src/features/media/pages/MediaPage.vue"
    ],
    routes: [
      "GET /v1/media/:mediaId/content",
      "GET /v1/admin/media",
      "GET /v1/admin/media/:mediaId/usages",
      "POST /v1/admin/media/images",
      "PATCH /v1/admin/media/:mediaId",
      "GET /v1/admin/media/cleanup-tasks",
      "POST /v1/admin/media/cleanup-tasks/:cleanupTaskId/retry"
    ],
    notes:
      "Canonical media metadata and upload boundary. Production objects live in R2; feature clients consume safe projections and never receive storage keys."
  },
  {
    featureId: "admin_auth",
    surface: "admin",
    owner: "admin-auth",
    contractFile: "packages/api_contracts/src/auth.ts",
    sdkDocs: ["docs/sdk/auth.md", "docs/sdk/admin.md"],
    backendRouteFiles: ["backend/src/modules/admin/auth/admin-auth.routes.ts"],
    clientFiles: ["apps/admin_web/src/core/api/auth.ts"],
    routes: [
      "POST /v1/admin/auth/login",
      "POST /v1/admin/auth/refresh",
      "POST /v1/admin/auth/logout",
      "GET /v1/admin/auth/me",
      "POST /v1/admin/auth/change-password"
    ]
  },
  {
    featureId: "member_auth",
    surface: "member",
    owner: "member-auth",
    contractFile: "packages/api_contracts/src/auth.ts",
    sdkDocs: ["docs/sdk/auth.md", "docs/sdk/member_profile.md"],
    backendRouteFiles: ["backend/src/modules/members/auth/member-auth.routes.ts"],
    clientFiles: [
      "apps/mobile/lib/core/identity/member_session_repository.dart"
    ],
    routes: [
      "GET /v1/member/auth/registration-settings",
      "POST /v1/member/auth/firebase",
      "POST /v1/member/auth/login",
      "POST /v1/member/auth/password-reset/request",
      "POST /v1/member/auth/password-reset/confirm",
      "POST /v1/member/auth/register",
      "POST /v1/member/auth/verify-code",
      "GET /v1/member/auth/me",
      "PATCH /v1/member/profile",
      "POST /v1/member/auth/logout"
    ]
  },
  {
    featureId: "notifications",
    surface: "member",
    owner: "notifications",
    contractFile: "packages/api_contracts/src/push.ts",
    sdkDocs: [
      "docs/sdk/notifications.md",
      "docs/sdk/notifications_registration.md",
      "docs/sdk/notifications_inbox.md"
    ],
    backendRouteFiles: [
      "backend/src/modules/notifications/member-notification.routes.ts",
      "backend/src/modules/admin/notifications/admin_notifications.routes.ts"
    ],
    clientFiles: [
      "apps/mobile/lib/features/notifications/data/push_notification_repository.dart",
      "apps/mobile/lib/features/notifications/data/push_notification_inbox_repository.dart",
      "apps/admin_web/src/core/api/notifications.ts"
    ],
    routes: [
      "PUT /v1/app/devices/push-token",
      "POST /v1/app/devices/push-token/revoke",
      "GET /v1/member/notifications",
      "PATCH /v1/member/notifications/:notificationId/read",
      "PATCH /v1/member/notifications/read-all",
      "PATCH /v1/member/notifications/archive-all",
      "PATCH /v1/member/notifications/:notificationId/archive",
      "PATCH /v1/member/preferences/notifications",
      "PUT /v1/member/devices/push-token",
      "POST /v1/member/devices/push-token/revoke",
      "GET /v1/admin/notifications/deliveries",
      "POST /v1/admin/notifications/deliveries/retry-due",
      "POST /v1/admin/notifications/deliveries/:taskId/retry",
      "POST /v1/admin/notifications/deliveries/:taskId/cancel"
    ]
  },
  {
    featureId: "ai",
    surface: "member",
    owner: "ai",
    contractFile: "packages/api_contracts/src/ai.ts",
    sdkDocs: ["docs/sdk/ai.md"],
    backendRouteFiles: ["backend/src/modules/ai/ai.routes.ts"],
    clientFiles: [
      "apps/mobile/lib/features/bible/data/ai_study_repository.dart",
      "apps/mobile/lib/features/sermons/data/sermon_ai_repository.dart",
      "apps/admin_web/src/core/api/ai.ts"
    ],
    routes: [
      "GET /v1/admin/ai/status",
      "GET /v1/admin/ai/management",
      "PUT /v1/admin/ai/providers/:providerId",
      "POST /v1/admin/ai/providers/:providerId/test",
      "PUT /v1/admin/ai/policies/:capability",
      "PUT /v1/admin/ai/budget",
      "POST /v1/admin/ai/drafts",
      "POST /v1/member/ai/study"
    ]
  },
  {
    featureId: "content_localization",
    surface: "admin",
    owner: "content-localization",
    contractFile: "packages/api_contracts/src/content_localization.ts",
    sdkDocs: ["docs/sdk/admin.md"],
    backendRouteFiles: ["backend/src/modules/content-localization/content-localization.routes.ts"],
    clientFiles: ["apps/admin_web/src/core/api/content_localizations.ts"],
    routes: [
      "GET /v1/admin/content-localizations/:resourceType/:resourceId",
      "PUT /v1/admin/content-localizations/:resourceType/:resourceId/:locale",
      "POST /v1/admin/content-localizations/:resourceType/:resourceId/:locale/auto-translate"
    ]
  },
  {
    featureId: "admin_users",
    surface: "admin",
    owner: "admin-users",
    contractFile: "packages/api_contracts/src/auth.ts",
    sdkDocs: ["docs/sdk/admin.md", "docs/sdk/auth.md"],
    backendRouteFiles: ["backend/src/modules/admin/users/admin-users.routes.ts"],
    clientFiles: ["apps/admin_web/src/core/api/admin_users.ts"],
    routes: [
      "GET /v1/admin/users",
      "POST /v1/admin/users",
      "PATCH /v1/admin/users/:adminUserId",
      "POST /v1/admin/users/:adminUserId/reset-password"
    ]
  },
  {
    featureId: "audit_logs",
    surface: "admin",
    owner: "audit",
    contractFile: "packages/api_contracts/src/audit.ts",
    sdkDocs: ["docs/sdk/admin.md"],
    backendRouteFiles: ["backend/src/modules/admin/audit/admin-audit.routes.ts"],
    clientFiles: ["apps/admin_web/src/core/api/audit_logs.ts"],
    routes: ["GET /v1/admin/audit-logs"]
  },
  {
    featureId: "dashboard",
    surface: "admin",
    owner: "dashboard",
    contractFile: "packages/api_contracts/src/dashboard.ts",
    sdkDocs: ["docs/sdk/analytics.md", "docs/sdk/admin.md"],
    backendRouteFiles: [
      "backend/src/modules/admin/dashboard/admin-dashboard.routes.ts",
      "backend/src/modules/admin/search/admin_search.routes.ts"
    ],
    clientFiles: [
      "apps/admin_web/src/core/api/dashboard.ts",
      "apps/admin_web/src/core/api/admin_search.ts"
    ],
    routes: ["GET /v1/admin/dashboard", "GET /v1/admin/search"]
  },
  {
    featureId: "jobs",
    surface: "admin",
    owner: "jobs",
    contractFile: "packages/api_contracts/src/jobs.ts",
    sdkDocs: ["docs/sdk/admin.md"],
    backendRouteFiles: ["backend/src/modules/admin/jobs/admin-jobs.routes.ts"],
    clientFiles: ["apps/admin_web/src/core/api/jobs.ts"],
    routes: [
      "GET /v1/admin/jobs",
      "GET /v1/admin/jobs/stats",
      "GET /v1/admin/jobs/sermon-pipeline-status",
      "GET /v1/admin/jobs/:jobId",
      "PATCH /v1/admin/jobs/:jobId/status",
      "POST /v1/admin/jobs/:jobId/cancel"
    ]
  }
] as const satisfies readonly ApiRouteContractEntry[];
