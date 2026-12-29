# MBC WalkWith Testing Strategy

Status: draft

Testing should focus on behavior, permissions, data mapping, and sensitive workflows.

## 1. Backend Tests

Unit tests:

- Services.
- Validators.
- Permission checks.
- AI prompt input builders.
- Payment webhook idempotency logic.

Workflow/integration tests:

- API routes with test database.
- Auth and role checks.
- Public content endpoints.
- Admin publishing flow.
- Giving statement generation.

Postgres integration tests run only when `TEST_DATABASE_URL` is set. Vitest
`globalSetup` (`backend/tests/postgres_global_setup.ts`) migrates that database
once before any file starts; parallel per-file migrations of a fresh database
race on extension and table creation. Use a disposable database.

```sh
cd backend
TEST_DATABASE_URL=postgres://user@localhost:5432/mbc_walkwith_test bun run test
```

Integration tests:

- Local sermon package import.
- Sermon outline/reference publish validation.
- PDF statement generation.

## 2. Sensitive Workflow Requirements

Required tests before production:

- Prayer visibility.
- Giving permission checks.
- Webhook signature handling.
- Webhook idempotency.
- Statement signed URL access.
- Admin audit logging.
- Auth token refresh and logout.

## 3. Architecture Closure Verification Matrix

Use this matrix when closing a cross-surface architecture phase.
For product-wide staging closure, use
[closure_validation_plan_zh.md](closure_validation_plan_zh.md) after the local
checks below pass.

| Surface | Required verification | Notes |
| --- | --- | --- |
| Shared contracts | `bun run typecheck` from repo root | Covers `packages/shared_types`, `packages/api_contracts`, `packages/ui_tokens`, backend typecheck, and Admin Web typecheck. |
| Backend test types | `bun run typecheck:tests` | Type-checks `backend/src` and `backend/tests` together (`backend/tsconfig.test.json`); the backend typecheck covers only `src`. Required when a test or a type it uses changes. |
| API route coverage | `bun run check:contracts` | Verifies backend route literals are registered with contract files, SDK docs, and Admin Web client entry files. |
| SDK boundaries | `bun run check:sdk-boundaries` | Verifies admin pages reach the backend through API helpers. |
| Web style | `bun run check:web-style` | Verifies the Vue templates and styles of `apps/admin_web/src` take their look from `packages/ui_tokens`: no hex colour, no text under 13 px, no weight of 700 or more, no upper-case transform or `text-uppercase`/`text-overline` class, no retired `--admin-*` property (the `--admin-table-*` measures excepted), and no `v-card` inside another in one template ([web_design_system.md](web_design_system.md) §10). |
| UI token contrast | `bun run test:ui-tokens` | Checks every text and accent pair of the Web palettes, light and dark, against its contrast minimum. |
| Surface docs | `bun run check:surfaces` | Verifies the documented admin route map and backend route registry references stay aligned with code. |
| Capability docs | `bun run check:capabilities` | Verifies capability docs, matrix entries, required sections, and owner file paths stay aligned. |
| Checker tests | `bun run test:scripts` | `bun test` fixtures in `tools/scripts/tests` run the Web style checker on the repository and on one mutation per rule, which must fail. Required when that checker changes. |
| App SDK | `bun run check:app-sdk` | Verifies the generated reference and `openapi.json` match the contracts; the backend tests hold every App request and answer against them. |
| Backend API | `cd backend && bun run test` | Required when routes, services, repositories, jobs, payments, statements, uploads, auth, or permissions change. |
| Admin Web | `cd apps/admin_web && bun run typecheck` | Required for any admin page, component, API helper, auth, i18n, or router change. |
| Admin Web build | `cd apps/admin_web && bun run build` | Required before deployment or when Vite/env/bundle behavior changes. |
| Diff hygiene | `git diff --check` and `git status --short` | Required before every final report or stage commit. |

Repository-level verification:

```sh
bun run check
```

This runs TypeScript typecheck (backend tests included), API contract
coverage, SDK boundary checks, surface doc checks, capability doc checks, and
backend tests; [verification.md](agent-workflow/verification.md) lists every
step. The App has its own checks in its repository.

### CI

`.github/workflows/verify.yml` runs every check above on GitHub Actions, in
two parallel jobs:

- **Repository check and backend tests:** `bun run check` with the Postgres
  integration tests on their own database (`TEST_DATABASE_URL`), then the
  complete Drizzle migration chain twice on an empty database.
- **Web tests:** `bun test tests` in `apps/admin_web`.

It runs on a push to any branch except `main`, and by hand. The release
workflow (`release.yml`) runs it first on every `main` build, so no
release is built from code that fails it.

For each feature chain, add the closest test to the owner layer:

- Route/service behavior belongs in backend tests.
- API error mapping belongs in Admin Web client tests.
- Provider idempotency and audit behavior belong in backend tests.

## 4. Test Naming

Use behavior-focused test names:

```text
does not show private prayer request to group member
records payment only after verified webhook
```

## 5. Manual QA Checklist

Before major demo builds:

- Light and dark mode.
- Text at 200% zoom.
- Phone, tablet and desktop widths.
- Every language.
- No sensitive data appears in logs.
