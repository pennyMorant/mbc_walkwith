import type { ApiRouteContractEntry } from "./route-registry.js";

/** Church life routes: newcomers, Life posts and events, groups, courses, serving, care, members and giving. */
export const communityRouteContracts = [
  {
    featureId: "newcomer_followup",
    surface: "public",
    owner: "newcomers",
    contractFile: "packages/api_contracts/src/newcomers.ts",
    sdkDocs: ["docs/sdk/growth.md", "packages/app_sdk/reference/care.md"],
    backendRouteFiles: [
      "backend/src/modules/newcomers/newcomer.routes.ts",
      "backend/src/modules/admin/newcomers/admin-newcomers.routes.ts"
    ],
    clientFiles: ["apps/admin_web/src/core/api/newcomers.ts"],
    routes: [
      "POST /v1/newcomers",
      "GET /v1/admin/newcomers",
      "GET /v1/admin/newcomers/:newcomerId",
      "PATCH /v1/admin/newcomers/:newcomerId",
      "GET /v1/admin/newcomers/:newcomerId/follow-ups",
      "POST /v1/admin/newcomers/:newcomerId/follow-ups"
    ],
    notes:
      "Public newcomer submission plus admin follow-up queue. Admin Web helper/page and App Life submission are connected."
  },
  {
    featureId: "life_posts_and_events",
    surface: "member",
    owner: "life",
    contractFile: "packages/api_contracts/src/life.ts",
    sdkDocs: ["docs/sdk/life_admin.md", "packages/app_sdk/reference/life.md"],
    backendRouteFiles: [
      "backend/src/modules/life/life.routes.ts",
      "backend/src/modules/admin/life-posts/admin-life-posts.routes.ts",
      "backend/src/modules/admin/life-posts/admin_life_post_workflow.routes.ts",
      "backend/src/modules/admin/life-posts/admin_life_post_registrations.routes.ts",
      "backend/src/modules/admin/life-posts/admin_event_recap.routes.ts"
    ],
    clientFiles: ["apps/admin_web/src/core/api/life_posts.ts"],
    routes: [
      "GET /v1/life/posts",
      "GET /v1/life/posts/:postId",
      "GET /v1/life/bulletin/latest",
      "GET /v1/member/life/posts",
      "GET /v1/member/life/posts/:postId",
      "GET /v1/member/life/bulletin/latest",
      "POST /v1/member/life/posts/:postId/read",
      "POST /v1/member/life/posts/:postId/register",
      "POST /v1/member/life/posts/:postId/registration/cancel",
      "PATCH /v1/member/life/posts/:postId/registration",
      "POST /v1/member/life/check-in-code",
      "POST /v1/member/life/posts/:postId/registration/check-in",
      "GET /v1/me/event-registrations",
      "GET /v1/admin/life-posts",
      "GET /v1/admin/life-posts/:postId",
      "POST /v1/admin/life-posts/images",
      "POST /v1/admin/life-posts",
      "POST /v1/admin/life-posts/:postId/notification-translation",
      "PATCH /v1/admin/life-posts/:postId",
      "POST /v1/admin/life-posts/:postId/publish",
      "POST /v1/admin/life-posts/:postId/submit-review",
      "POST /v1/admin/life-posts/:postId/return-draft",
      "POST /v1/admin/life-posts/:postId/archive",
      "GET /v1/admin/life-posts/:postId/recap",
      "PUT /v1/admin/life-posts/:postId/recap",
      "POST /v1/admin/life-posts/:postId/recap/publish",
      "POST /v1/admin/life-posts/:postId/recap/unpublish",
      "DELETE /v1/admin/life-posts/:postId",
      "POST /v1/admin/life-posts/:postId/check-in-code",
      "GET /v1/admin/life-posts/:postId/registrations",
      "POST /v1/admin/life-posts/:postId/registrations",
      "PATCH /v1/admin/life-posts/:postId/registrations/:registrationId",
      "GET /v1/admin/life-posts/:postId/registrations/export"
    ]
  },
  {
    featureId: "giving",
    surface: "member",
    owner: "giving",
    contractFile: "packages/api_contracts/src/giving.ts",
    sdkDocs: [
      "docs/sdk/giving.md",
      "packages/app_sdk/reference/giving_records.md",
      "packages/app_sdk/reference/website_giving.md"
    ],
    backendRouteFiles: [
      "backend/src/modules/giving/public_giving.routes.ts",
      "backend/src/modules/giving/member-giving.routes.ts",
      "backend/src/modules/admin/giving/admin-giving.routes.ts"
    ],
    clientFiles: [
      "apps/admin_web/src/core/api/giving.ts"
    ],
    routes: [
      "GET /v1/public/giving",
      "POST /v1/public/giving/checkout-sessions",
      "GET /v1/public/giving/receipt",
      "GET /v1/member/giving/transactions",
      "GET /v1/member/giving/statements",
      "GET /v1/member/giving/statements/:year",
      "GET /v1/member/giving/statements/:year/download",
      "GET /v1/admin/giving/funds",
      "POST /v1/admin/giving/funds",
      "PATCH /v1/admin/giving/funds/:fundId",
      "GET /v1/admin/giving/provider-events",
      "GET /v1/admin/giving/reconciliation",
      "GET /v1/admin/giving/transactions",
      "GET /v1/admin/giving/transactions/:transactionId",
      "POST /v1/admin/giving/transactions/:transactionId/review",
      "GET /v1/admin/giving/statements",
      "GET /v1/admin/giving/statements/:statementId",
      "GET /v1/admin/giving/statements/:statementId/download",
      "POST /v1/admin/giving/statements/:year/generate",
      "GET /v1/admin/giving/export"
    ]
  },
  {
    featureId: "giving_provider_callbacks",
    surface: "provider",
    owner: "giving",
    contractFile: "packages/api_contracts/src/giving.ts",
    sdkDocs: ["docs/sdk/giving.md"],
    backendRouteFiles: ["backend/src/modules/giving/member-giving.routes.ts"],
    clientFiles: [],
    routes: ["POST /v1/webhooks/giving/stripe"],
    notes: "Provider callback; Stripe webhook signature verification is owned by the backend service."
  },
  {
    featureId: "groups",
    surface: "member",
    owner: "groups",
    contractFile: "packages/api_contracts/src/groups.ts",
    sdkDocs: ["docs/sdk/ministry.md", "packages/app_sdk/reference/ministry.md"],
    backendRouteFiles: [
      "backend/src/modules/groups/group.routes.ts",
      "backend/src/modules/admin/groups/admin-groups.routes.ts"
    ],
    clientFiles: [
      "apps/admin_web/src/core/api/groups.ts",
      "apps/admin_web/src/core/api/group_activity.ts"
    ],
    routes: [
      "GET /v1/groups",
      "GET /v1/groups/:groupId",
      "GET /v1/me/groups",
      "GET /v1/member/groups/:groupId/materials",
      "POST /v1/groups/:groupId/applications",
      "PATCH /v1/groups/:groupId/applications/:applicationId",
      "GET /v1/admin/groups",
      "POST /v1/admin/groups",
      "PATCH /v1/admin/groups/:groupId",
      "GET /v1/admin/groups/:groupId/applications",
      "PATCH /v1/admin/groups/:groupId/applications/:applicationId",
      "GET /v1/admin/groups/:groupId/memberships",
      "POST /v1/admin/groups/:groupId/memberships",
      "PATCH /v1/admin/groups/:groupId/memberships/:userId",
      "GET /v1/admin/groups/:groupId/materials",
      "POST /v1/admin/groups/:groupId/materials",
      "PATCH /v1/admin/groups/:groupId/materials/:assignmentId",
      "GET /v1/admin/groups/:groupId/attendance",
      "GET /v1/admin/groups/:groupId/attendance/:date",
      "PUT /v1/admin/groups/:groupId/attendance/:date"
    ]
  },
  {
    featureId: "courses",
    surface: "member",
    owner: "courses",
    contractFile: "packages/api_contracts/src/courses.ts",
    sdkDocs: ["docs/sdk/ministry.md", "packages/app_sdk/reference/ministry.md"],
    backendRouteFiles: [
      "backend/src/modules/courses/course.routes.ts",
      "backend/src/modules/admin/courses/admin-courses.routes.ts"
    ],
    clientFiles: ["apps/admin_web/src/core/api/courses.ts"],
    routes: [
      "GET /v1/courses",
      "GET /v1/courses/:courseId",
      "GET /v1/me/courses",
      "POST /v1/courses/:courseId/enrollments",
      "GET /v1/admin/courses",
      "POST /v1/admin/courses",
      "PATCH /v1/admin/courses/:courseId",
      "GET /v1/admin/courses/:courseId/lessons",
      "POST /v1/admin/courses/:courseId/lessons",
      "PATCH /v1/admin/courses/:courseId/lessons/:lessonId",
      "GET /v1/admin/courses/:courseId/enrollments",
      "PATCH /v1/admin/courses/:courseId/enrollments/:enrollmentId"
    ]
  },
  {
    featureId: "serving",
    surface: "member",
    owner: "serving",
    contractFile: "packages/api_contracts/src/serving.ts",
    sdkDocs: ["docs/sdk/ministry.md", "packages/app_sdk/reference/ministry.md"],
    backendRouteFiles: [
      "backend/src/modules/serving/serving.routes.ts",
      "backend/src/modules/admin/serving/admin-serving.routes.ts"
    ],
    clientFiles: ["apps/admin_web/src/core/api/serving.ts"],
    routes: [
      "GET /v1/me/serving-assignments",
      "POST /v1/serving-assignments/:assignmentId/confirm",
      "POST /v1/serving-assignments/:assignmentId/leave-request",
      "GET /v1/me/serving-availability",
      "POST /v1/me/serving-availability",
      "GET /v1/me/serving-check-ins",
      "POST /v1/serving-assignments/:assignmentId/check-in",
      "GET /v1/admin/serving/members",
      "GET /v1/admin/serving/teams",
      "POST /v1/admin/serving/teams",
      "PATCH /v1/admin/serving/teams/:teamId",
      "GET /v1/admin/serving/roles",
      "POST /v1/admin/serving/roles",
      "PATCH /v1/admin/serving/roles/:roleId",
      "GET /v1/admin/serving/assignments",
      "POST /v1/admin/serving/assignments",
      "PATCH /v1/admin/serving/assignments/:assignmentId",
      "GET /v1/admin/serving/availability",
      "POST /v1/admin/serving/availability",
      "GET /v1/admin/serving/check-ins",
      "POST /v1/admin/serving/assignments/:assignmentId/check-in"
    ]
  },
  {
    featureId: "care",
    surface: "member",
    owner: "care",
    contractFile: "packages/api_contracts/src/care.ts",
    sdkDocs: ["docs/sdk/people.md", "packages/app_sdk/reference/care.md"],
    backendRouteFiles: [
      "backend/src/modules/care/care.routes.ts",
      "backend/src/modules/admin/care/admin_care.routes.ts"
    ],
    clientFiles: ["apps/admin_web/src/core/api/care.ts"],
    routes: [
      "GET /v1/me/care-requests",
      "GET /v1/me/care-requests/:careRequestId",
      "POST /v1/me/care-requests",
      "GET /v1/admin/care-assignees",
      "GET /v1/admin/care-requests",
      "GET /v1/admin/care-requests/:careRequestId",
      "PATCH /v1/admin/care-requests/:careRequestId",
      "GET /v1/admin/care-requests/:careRequestId/follow-ups",
      "POST /v1/admin/care-requests/:careRequestId/follow-ups"
    ]
  },
  {
    featureId: "members",
    surface: "admin",
    owner: "members",
    contractFile: "packages/api_contracts/src/members.ts",
    sdkDocs: ["docs/sdk/people.md", "docs/sdk/admin.md"],
    backendRouteFiles: ["backend/src/modules/admin/members/admin-members.routes.ts"],
    clientFiles: ["apps/admin_web/src/core/api/members.ts"],
    routes: [
      "GET /v1/admin/member-approvals",
      "POST /v1/admin/member-approvals/:memberId",
      "GET /v1/admin/members",
      "GET /v1/admin/members/:memberId",
      "POST /v1/admin/members",
      "PATCH /v1/admin/members/:memberId"
    ]
  },
  {
    featureId: "church_directory",
    surface: "member",
    owner: "church-directory",
    contractFile: "packages/api_contracts/src/church_directory.ts",
    sdkDocs: [
      "docs/sdk/people.md",
      "docs/features/church_directory.md",
      "packages/app_sdk/reference/directory.md"
    ],
    backendRouteFiles: [
      "backend/src/modules/church-directory/church_directory.routes.ts",
      "backend/src/modules/admin/church-directory/admin_church_directory.routes.ts"
    ],
    clientFiles: ["apps/admin_web/src/core/api/church_directory.ts"],
    routes: [
      "GET /v1/directory",
      "GET /v1/directory/households/:householdId",
      "GET /v1/directory/photos/:photoId",
      "GET /v1/me/directory",
      "PATCH /v1/me/directory",
      "GET /v1/admin/directory",
      "GET /v1/admin/directory/photos/:photoId",
      "PUT /v1/admin/directory/households/:householdId",
      "DELETE /v1/admin/directory/households/:householdId",
      "POST /v1/admin/directory/households/:householdId/photo",
      "DELETE /v1/admin/directory/households/:householdId/photo",
      "PUT /v1/admin/directory/people/:personId/account",
      "POST /v1/admin/directory/import/preview",
      "POST /v1/admin/directory/import"
    ],
    notes:
      "The church's own list of people, apart from App accounts. The member routes are ready; the App page follows with the new component kit."
  }
] as const satisfies readonly ApiRouteContractEntry[];
