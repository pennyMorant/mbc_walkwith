import type { ApiRouteContractEntry } from "./route-registry.js";

/** Church life routes: newcomers, discipleship, Life posts and events, groups, courses, serving, care, members and giving. */
export const communityRouteContracts = [
  {
    featureId: "newcomer_followup",
    surface: "public",
    owner: "newcomers",
    contractFile: "packages/api_contracts/src/newcomers.ts",
    sdkDocs: ["docs/sdk/growth.md"],
    backendRouteFiles: [
      "backend/src/modules/newcomers/newcomer.routes.ts",
      "backend/src/modules/admin/newcomers/admin-newcomers.routes.ts"
    ],
    clientFiles: [
      "apps/admin_web/src/core/api/newcomers.ts",
      "apps/mobile/lib/features/newcomers/data/newcomer_repository.dart"
    ],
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
    featureId: "discipleship_journey",
    surface: "member",
    owner: "discipleship",
    contractFile: "packages/api_contracts/src/discipleship.ts",
    sdkDocs: ["docs/sdk/growth.md"],
    backendRouteFiles: [
      "backend/src/modules/discipleship/discipleship.routes.ts",
      "backend/src/modules/admin/discipleship/admin-discipleship.routes.ts"
    ],
    clientFiles: [
      "apps/admin_web/src/core/api/discipleship.ts",
      "apps/mobile/lib/features/discipleship/data/discipleship_repository.dart"
    ],
    routes: [
      "GET /v1/me/discipleship",
      "GET /v1/admin/discipleship/journeys",
      "POST /v1/admin/discipleship/journeys",
      "PATCH /v1/admin/discipleship/journeys/:journeyId",
      "GET /v1/admin/discipleship/journeys/:journeyId/stages",
      "POST /v1/admin/discipleship/journeys/:journeyId/stages",
      "GET /v1/admin/discipleship/journeys/:journeyId/tasks",
      "POST /v1/admin/discipleship/journeys/:journeyId/tasks",
      "GET /v1/admin/discipleship/assignments",
      "POST /v1/admin/discipleship/assignments",
      "PATCH /v1/admin/discipleship/assignments/:assignmentId/tasks/:taskId"
    ],
    notes:
      "Growth-path orchestration layer. Task references point to owner features instead of copying their data."
  },
  {
    featureId: "life_posts_and_events",
    surface: "member",
    owner: "life",
    contractFile: "packages/api_contracts/src/life.ts",
    sdkDocs: ["docs/sdk/life.md", "docs/sdk/life_registration.md"],
    backendRouteFiles: [
      "backend/src/modules/life/life.routes.ts",
      "backend/src/modules/admin/life-posts/admin-life-posts.routes.ts",
      "backend/src/modules/admin/life-posts/admin_life_post_workflow.routes.ts",
      "backend/src/modules/admin/life-posts/admin_life_post_registrations.routes.ts"
    ],
    clientFiles: [
      "apps/mobile/lib/features/life/data/life_repository.dart",
      "apps/mobile/lib/features/life/data/api_my_event_registrations_repository.dart",
      "apps/admin_web/src/core/api/life_posts.ts"
    ],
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
      "POST /v1/admin/life-posts/:postId/unpublish",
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
    sdkDocs: ["docs/sdk/giving.md"],
    backendRouteFiles: [
      "backend/src/modules/giving/member-giving.routes.ts",
      "backend/src/modules/admin/giving/admin-giving.routes.ts"
    ],
    clientFiles: [
      "apps/mobile/lib/features/giving/data/giving_repository.dart",
      "apps/admin_web/src/core/api/giving.ts"
    ],
    routes: [
      "GET /v1/member/giving/funds",
      "POST /v1/member/giving/checkout-sessions",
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
    sdkDocs: ["docs/sdk/ministry.md"],
    backendRouteFiles: [
      "backend/src/modules/groups/group.routes.ts",
      "backend/src/modules/admin/groups/admin-groups.routes.ts"
    ],
    clientFiles: [
      "apps/mobile/lib/features/groups/data/group_repository.dart",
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
      "PATCH /v1/admin/groups/:groupId/memberships/:userId",
      "GET /v1/admin/groups/:groupId/materials",
      "POST /v1/admin/groups/:groupId/materials",
      "PATCH /v1/admin/groups/:groupId/materials/:assignmentId",
      "GET /v1/admin/groups/:groupId/attendance",
      "POST /v1/admin/groups/:groupId/attendance"
    ]
  },
  {
    featureId: "courses",
    surface: "member",
    owner: "courses",
    contractFile: "packages/api_contracts/src/courses.ts",
    sdkDocs: ["docs/sdk/ministry.md"],
    backendRouteFiles: [
      "backend/src/modules/courses/course.routes.ts",
      "backend/src/modules/admin/courses/admin-courses.routes.ts"
    ],
    clientFiles: [
      "apps/mobile/lib/features/courses/data/course_repository.dart",
      "apps/admin_web/src/core/api/courses.ts"
    ],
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
    sdkDocs: ["docs/sdk/ministry.md"],
    backendRouteFiles: [
      "backend/src/modules/serving/serving.routes.ts",
      "backend/src/modules/admin/serving/admin-serving.routes.ts"
    ],
    clientFiles: [
      "apps/mobile/lib/features/serving/data/serving_repository.dart",
      "apps/admin_web/src/core/api/serving.ts"
    ],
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
    sdkDocs: ["docs/sdk/people.md"],
    backendRouteFiles: [
      "backend/src/modules/care/care.routes.ts",
      "backend/src/modules/admin/care/admin_care.routes.ts"
    ],
    clientFiles: [
      "apps/mobile/lib/features/care/data/care_repository.dart",
      "apps/admin_web/src/core/api/care.ts"
    ],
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
      "GET /v1/admin/members",
      "GET /v1/admin/members/:memberId",
      "POST /v1/admin/members",
      "PATCH /v1/admin/members/:memberId"
    ]
  }
] as const satisfies readonly ApiRouteContractEntry[];
