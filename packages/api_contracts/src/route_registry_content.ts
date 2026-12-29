import type { ApiRouteContractEntry } from "./route-registry.js";

/** Bible, reading plan, sermon and prayer routes. */
export const contentRouteContracts = [
  {
    featureId: "reading_plan",
    surface: "member",
    owner: "reading-plans",
    contractFile: "packages/api_contracts/src/reading-plans.ts",
    sdkDocs: ["docs/sdk/growth.md", "packages/app_sdk/reference/bible.md"],
    backendRouteFiles: [
      "backend/src/modules/reading-plans/reading-plan.routes.ts",
      "backend/src/modules/admin/reading-plans/admin-reading-plan.routes.ts"
    ],
    clientFiles: ["apps/admin_web/src/core/api/reading_plans.ts"],
    routes: [
      "GET /v1/reading-plans",
      "GET /v1/reading-plans/:planId/days",
      "POST /v1/reading-plans/:planId/assignments",
      "GET /v1/me/reading-plans",
      "GET /v1/me/reading-plans/:assignmentId",
      "PATCH /v1/reading-plans/assignments/:assignmentId/status",
      "PATCH /v1/reading-plans/assignments/:assignmentId/days/:dayId",
      "GET /v1/admin/reading-plans",
      "POST /v1/admin/reading-plans",
      "PATCH /v1/admin/reading-plans/:planId",
      "GET /v1/admin/reading-plans/:planId/days",
      "GET /v1/admin/reading-plans/assignments",
      "POST /v1/admin/reading-plans/assignments"
    ],
    notes:
      "Backend stores plan metadata, assignments, progress, and scripture references only. Bible text remains local to the App."
  },
  {
    featureId: "sermons",
    surface: "public",
    owner: "sermons",
    contractFile: "packages/api_contracts/src/sermons.ts",
    sdkDocs: [
      "docs/sdk/sermons_admin.md",
      "packages/app_sdk/reference/sermons.md"
    ],
    backendRouteFiles: [
      "backend/src/modules/sermons/sermon.routes.ts",
      "backend/src/modules/admin/sermons/admin-sermons.routes.ts",
      "backend/src/modules/admin/sermons/admin_sermon_audio.routes.ts",
      "backend/src/modules/admin/sermons/admin_sermon_workflow.routes.ts"
    ],
    clientFiles: ["apps/admin_web/src/core/api/sermons.ts"],
    routes: [
      "GET /v1/sermons",
      "GET /v1/sermons/facets",
      "GET /v1/sermons/recommendations",
      "GET /v1/sermons/:sermonId",
      "GET /v1/sermons/:sermonId/audio",
      "GET /v1/sermons/:sermonId/progress",
      "POST /v1/sermons/:sermonId/progress",
      "GET /v1/admin/sermons",
      "GET /v1/admin/sermons/:sermonId",
      "POST /v1/admin/sermons/local-drafts",
      "PATCH /v1/admin/sermons/:sermonId",
      "POST /v1/admin/sermons/:sermonId/publish",
      "POST /v1/admin/sermons/:sermonId/submit-review",
      "POST /v1/admin/sermons/:sermonId/return-draft",
      "POST /v1/admin/sermons/:sermonId/archive",
      "DELETE /v1/admin/sermons/:sermonId",
      "POST /v1/admin/sermons/:sermonId/audio",
      "GET /v1/admin/sermons/:sermonId/audio",
      "DELETE /v1/admin/sermons/:sermonId/audio",
      "GET /v1/admin/sermons/audio-cleanups",
      "POST /v1/admin/sermons/audio-cleanups/:cleanupTaskId/retry"
    ]
  },
  {
    featureId: "sermon_discussion_guide",
    surface: "member",
    owner: "sermon-discussion-guides",
    contractFile: "packages/api_contracts/src/sermon-discussion-guides.ts",
    sdkDocs: ["docs/sdk/growth.md", "packages/app_sdk/reference/sermons.md"],
    backendRouteFiles: [
      "backend/src/modules/sermon-discussion-guides/sermon-discussion-guide.routes.ts",
      "backend/src/modules/admin/sermons/admin_sermon_discussion.routes.ts"
    ],
    clientFiles: ["apps/admin_web/src/core/api/sermons.ts"],
    routes: [
      "GET /v1/sermons/:sermonId/discussion-guide",
      "POST /v1/sermon-discussion-guides/:guideId/responses",
      "GET /v1/admin/sermons/:sermonId/discussion",
      "PUT /v1/admin/sermons/:sermonId/discussion"
    ],
    notes:
      "Discussion guide stores sermon-linked discussion material and private/default user responses. It does not copy sermon source text or audio."
  },
  {
    featureId: "prayer",
    surface: "member",
    owner: "prayer",
    contractFile: "packages/api_contracts/src/prayer.ts",
    sdkDocs: ["docs/sdk/prayer.md", "packages/app_sdk/reference/care.md"],
    backendRouteFiles: [
      "backend/src/modules/prayer/prayer.routes.ts",
      "backend/src/modules/admin/prayer-requests/admin-prayer-requests.routes.ts"
    ],
    clientFiles: ["apps/admin_web/src/core/api/prayer_requests.ts"],
    routes: [
      "GET /v1/prayer-requests",
      "POST /v1/prayer-requests",
      "GET /v1/member/prayer-requests",
      "GET /v1/member/prayer-requests/shared",
      "GET /v1/admin/prayer-requests",
      "PATCH /v1/admin/prayer-requests/:requestId",
      "POST /v1/admin/prayer-requests/:requestId/approve",
      "POST /v1/admin/prayer-requests/:requestId/hide",
      "POST /v1/admin/prayer-requests/:requestId/archive",
      "DELETE /v1/admin/prayer-requests/:requestId"
    ]
  },
  {
    featureId: "bible_knowledge",
    surface: "public",
    owner: "bible-knowledge",
    contractFile: "packages/api_contracts/src/bible-knowledge.ts",
    sdkDocs: ["packages/app_sdk/reference/bible.md"],
    backendRouteFiles: [
      "backend/src/modules/bible-knowledge/bible-knowledge.routes.ts",
      "backend/src/modules/admin/bible-knowledge/admin-bible-knowledge.routes.ts"
    ],
    clientFiles: ["apps/admin_web/src/core/api/bible_knowledge.ts"],
    routes: [
      "GET /v1/bible-knowledge",
      "GET /v1/admin/bible-knowledge",
      "POST /v1/admin/bible-knowledge",
      "PATCH /v1/admin/bible-knowledge/:entityId",
      "DELETE /v1/admin/bible-knowledge/:entityId"
    ]
  },
  {
    featureId: "bible_verse_notes",
    surface: "member",
    owner: "bible-notes",
    contractFile: "packages/api_contracts/src/bible-verse-notes.ts",
    sdkDocs: ["packages/app_sdk/reference/bible.md"],
    backendRouteFiles: [
      "backend/src/modules/bible-verse-notes/bible-verse-note.routes.ts"
    ],
    clientFiles: ["apps/admin_web/src/core/api/bible_verse_notes.ts"],
    routes: [
      "GET /v1/bible/verse-notes",
      "POST /v1/bible/verse-notes",
      "PATCH /v1/bible/verse-notes/:noteId",
      "DELETE /v1/bible/verse-notes/:noteId",
      "GET /v1/admin/bible/verse-notes",
      "PATCH /v1/admin/bible/verse-notes/:noteId/hide",
      "PATCH /v1/admin/bible/verse-notes/:noteId/restore"
    ],
    notes:
      "Bible text remains local to the App; backend stores public reflections by verseId."
  }
] as const satisfies readonly ApiRouteContractEntry[];
