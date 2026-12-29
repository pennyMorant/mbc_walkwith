# MBC WalkWith Development Guidelines

Status: draft
Audience: backend service, admin web, public web, and future contributors

This document defines the engineering rules for building MBC WalkWith over time. The goal is to keep the codebase scalable as more screens, APIs, languages, offline data, and backend modules are added.

Backend-fetched, admin-authored content and catalog records use `sort` for
display priority: integer, default `0`, non-negative, higher values first.
Repositories own this ordering and must add a stable tie-breaker. Do not reuse
`sort` for canonical order, user activity, financial records, registrations,
progress, or audit history.

Canonical arrays and workflows use `position`: integer, default `0`,
non-negative, lower values first. Course lessons
preserve this position across API, repository, database,
and cache boundaries.

Related documents:

- [roadmap.md](roadmap.md): phased implementation plan.
- [web_design_system.md](web_design_system.md): admin Web look, tokens and components.
- [database.md](database.md): local and backend database plan.
- [ai_policy.md](ai_policy.md): AI safety and sourcing policy.
- [privacy_security.md](privacy_security.md): privacy, security, and audit rules.
- [testing.md](testing.md): test strategy.
- [open_source_release.md](open_source_release.md): public repository,
  licensing, private data, and self-hosting boundaries.
- [local_environment.md](local_environment.md): ignored local configuration,
  validation, and unified development startup commands.

## 1. Core Direction

The App is API-first and lives in its own private repository, with its own
guidelines; [the App SDK](../packages/app_sdk/README.md) is what it shares with
this one.

Key decisions:

- Backend language/framework: TypeScript with Fastify.
- Backend database: Postgres.
- Backend API style: REST JSON under `/v1`.
- Backend architecture: modular monolith first, split later only if needed.
- Backend data access: Drizzle ORM with Drizzle Kit migrations.
- Admin web: Vue 3, Vite, TypeScript, Vue Router, Pinia, TanStack Query, Vuetify 3.
- Shared contracts: `packages/api_contracts` and `packages/shared_types`.

## 2. Repository Layout

The repository is a monorepo: backend API, admin web, shared packages, docs, and infra.

Current state: backend API under `backend/`, admin web under `apps/admin_web/`, and shared
contracts under `packages/`.

Long-term target layout:

```text
mbc_walkwith/
  apps/
    admin_web/
      src/
      tests/
      package.json
      src/
      tests/
      package.json
    sermon_studio/
      src/
      tests/
      package.json
    user_web/
      src/
      tests/
      package.json

  backend/
    src/
    migrations/
    scripts/
    tests/

  packages/
    api_contracts/
    app_sdk/
    shared_types/
    ui_tokens/

  docs/
    architecture.md
    architecture/
      backend_web.md
    core/
      README.md
      contracts.md
      feature_integration.md
    features/
      README.md
      ai_bible_study.md
      church_life_publishing.md
      event_registration.md
      sermon_publishing.md
      giving_flow.md
      annual_statement.md
      notification_delivery.md
      prayer_moderation.md
    domains/
      README.md
      member_identity.md
      content_visibility.md
      giving_finance.md
    surfaces/
      README.md
      admin_web.md
      backend_api.md
    capabilities/
      README.md
      payment_gateway.md
      object_storage.md
    api.md
    development_guidelines.md

  infra/
    docker/
      api.Dockerfile
      web.Dockerfile
      compose.yml
      compose.env.example
      backend.env.example

  tools/
    scripts/
```

Top-level repository directory rules:

```text
apps/
  Product applications. Admin web, the sermon workstation tool and a future user web.

apps/admin_web/
  Vue/Vite church admin console for content, sermons, prayer moderation, finance workflows, and audit review.

apps/sermon_studio/
  Workstation tool for extracting sermon audio from church video and
  generating local transcript files. Staff review the result and send it through
  the admin API, or upload the files through Admin Web.

apps/user_web/
  Future member-facing web app for sermons, bulletins, giving statements, and account access.

backend/
  Backend API, database migrations, and server tests.

packages/
  Shared code used across apps and backend, such as API contracts, the App SDK,
  shared types, generated clients, or UI tokens.

docs/
  Architecture, API, policy, and development documents.

infra/
  Local/dev infrastructure, deployment config, environment templates, Docker Compose, and cloud manifests.

tools/
  Repository scripts, codegen helpers, importers, maintenance utilities.
```

Do not add new top-level directories casually. A new top-level directory needs a clear long-term ownership reason and should be documented here first.

### 2.1 Backend and Admin Web Rule

Backend code lives only under `backend/`.

```text
backend/
  src/
    modules/
      admin/
      ai/
      audit/
      bible-knowledge/
      bible-verse-notes/
      care/
      courses/
      giving/
      groups/
      health/
      life/
      media/
      members/
      newcomers/
      notifications/
      prayer/
      public/
      reading-plans/
      sermon-discussion-guides/
      sermons/
      serving/
      settings/
    shared/
      config/
      db/
      http/
  migrations/
  tests/
```

Admin web code lives only under `apps/admin_web/`.

```text
apps/admin_web/
  src/
    core/
      api/
      config/
      auth/
    features/
    layouts/
    plugins/
    router.ts
```

Admin web must call backend `/v1/admin/...` APIs. It must not connect directly
to Postgres, object storage, payment providers, or AI providers.

Backend Postgres verification commands:

```sh
bun run db:migrate
bun run db:smoke
```

`db:smoke` requires `DATABASE_URL` and `USE_MOCK_DATA=false`. It verifies the
real Postgres path for admin auth, sermon import, audio upload, reviewed local
package import, sermon publish, and public sermon listing.

Admin web authentication rules:

- Login through `POST /v1/admin/auth/login`.
- Store only the short-lived admin access token and non-sensitive user profile
  in browser storage for the first development version.
- Inject `Authorization: Bearer <token>` in the shared API client, not in
  individual feature pages.
- Protect admin routes through Vue Router route metadata and a global guard.
- Clear local session state on logout or expired-session failures.
- Never expose backend service secrets, payment secrets, or AI provider keys
  through the admin web bundle.

## 3. File Size and Code Splitting

The line limits and splitting rules are in
[code_splitting.md](agent-workflow/code_splitting.md).

## 4. Backend Architecture

Backend code lives under `backend/`.

Recommended first stack:

```text
Runtime: Bun
Framework: Fastify
Database: Postgres
ORM/query: Drizzle
Queue: Postgres-backed task tables plus explicit service/scheduler code
Object storage: S3-compatible storage
Vector search: pgvector first
```

Use explicit modules with thin route handlers, feature services, and repository
interfaces. Do not add a Redis/BullMQ worker unless the architecture docs are
updated and the VPS/runtime tradeoff is approved.

Backend module layout:

```text
backend/src/
  modules/
    admin/
    ai/
    audit/
    bible-knowledge/
    bible-verse-notes/
    care/
    courses/
    giving/
    groups/
    health/
    life/
    media/
    members/
    newcomers/
    notifications/
    prayer/
    public/
    reading-plans/
    sermon-discussion-guides/
    sermons/
    serving/
    settings/
  shared/
    config/
    db/
    http/
    storage/
    security/
```

Rules:

- Keep route handlers thin.
- Put business logic in services.
- Put SQL/ORM access in repositories.
- Validate request bodies, queries, path params and headers with schemas
  through `parseRequest` (`backend/src/shared/http/request_validation.ts`),
  which answers a failure with `400 validation_failed`. A plain
  `schema.parse` is for data the server loaded or built; its failure is a
  logged `500 internal_error`.
- Version routes under `/v1`.
- Add request IDs and structured logs.
- Keep admin, finance, prayer, and giving actions audit-logged.
- Keep payment webhook processing idempotent.

## 5. Backend Database

Use Postgres as the source of truth.

Core tables are defined conceptually in `architecture.md`. Implementation
should update the Drizzle schema and generate migrations with Drizzle Kit:

```text
backend/src/shared/db/schema/   one file per domain, index.ts for the client
backend/migrations/
```

Rules:

- Treat the domain files under `backend/src/shared/db/schema/` as the backend
  database schema source of truth. Import a table from its domain file;
  `schema/index.ts` only collects the tables for the Drizzle client.
- Use `bun run db:generate` from `backend/` to create normal schema
  migrations.
- Use hand-written SQL only for complex data repair or backfill migrations, and
  keep `backend/migrations/meta/_journal.json` aligned with the SQL file.
- Use `bun run db:check` before finishing migration work.
- Use `bun run db:migrate` to apply migrations locally, in source deploys, and
  in VPS deploys.
- Use UUID primary keys for normal business entities.
- Use stable text IDs for Bible books and verses, for example `rom` and `rom.8.28`.
- Use integer cents for money.
- Store timestamps in UTC.
- Keep payment provider IDs in separate columns.
- Keep financial data access separate from content admin access.
- Add indexes for common list filters: sermon date, speaker, series, book/chapter, life post visibility, created date.
- Add audit logs before enabling finance/admin production workflows.

## 6. Reusable Code Rules

Write reusable code when it protects a real boundary.

Good reusable boundaries:

- API error handling.
- Auth/session storage.
- Database access.
- Repository interfaces.
- Loading/error/empty UI states.
- Date, duration, and money formatters.
- Section headers, tables, dialogs.

Avoid premature abstraction:

- Do not create generic base repositories before two or three features prove the same pattern.
- Do not create a shared widget if it is only used once and has business-specific content.
- Do not hide simple UI behind overly configurable components.

## 7. Privacy Rules in Code

Privacy requirements should be enforced by architecture, not by comments.

Rules:

- Keep giving data out of generic analytics.
- Keep prayer data out of logs.
- Do not store raw AI prompts unless a feature explicitly requires history.
- Do not send private notes into AI context unless the user explicitly opts in.
- Keep finance routes and admin roles separate.
- Mask sensitive values in debug output.
- Add code review attention for every feature touching prayer, giving, auth, or AI context.

## 8. Testing Strategy

Use tests where behavior matters.

Backend tests:

```text
unit:
  services, validators, permission checks

integration:
  API routes with test database

workflow:
  local sermon package import, webhook idempotency, PDF statement generation
```

Required before merging sensitive changes:

- Auth tests.
- Permission tests.
- Giving webhook idempotency tests.
- Prayer visibility tests.
- API error tests.

## 9. Definition of Done

For Web feature work:

- The look comes from `packages/ui_tokens` and the shared components.
- Large screens are split into small components.
- User-facing strings are localized in every language.
- Data access goes through the API helpers.
- Loading, error and empty states are handled.
- Typecheck, tests and `bun run check:web-style` pass.

For backend feature work:

- Route is documented in `docs/api.md`.
- Request validation exists.
- Permission checks exist.
- Database migration exists if schema changed.
- Tests cover success and important failure paths.
- Sensitive actions are audit-logged.
