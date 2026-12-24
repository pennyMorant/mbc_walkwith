# MBC WalkWith Testing Strategy

Status: draft

Testing should focus on behavior, permissions, data mapping, and sensitive workflows.

## 1. Flutter Tests

Unit tests:

- Formatters.
- DTO to domain mappers.
- Repository behavior with fake data sources.
- API error mapping.
- Drift DAO queries.

Widget tests:

- App shell and tab navigation.
- Study reader states.
- Verse explanation bottom sheet.
- Sermon player UI states.
- Sermon player session state for system pause, completion, replay, and progress reporting.
- Life feed states.
- Loading, empty, error, offline, unauthorized states.

Integration tests later:

- Read chapter flow.
- Sermon playback flow.
- Login flow.
- Study note sync flow.
- Giving flow only after payment sandbox exists.

## 2. Backend Tests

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

## 3. Sensitive Workflow Requirements

Required tests before production:

- Prayer visibility.
- Giving permission checks.
- Webhook signature handling.
- Webhook idempotency.
- Statement signed URL access.
- Admin audit logging.
- Auth token refresh and logout.

## 4. Architecture Closure Verification Matrix

Use this matrix when closing a cross-surface architecture phase.
For product-wide staging closure, use
[closure_validation_plan_zh.md](closure_validation_plan_zh.md) after the local
checks below pass.

| Surface | Required verification | Notes |
| --- | --- | --- |
| Shared contracts | `bun run typecheck` from repo root | Covers `packages/shared_types`, `packages/api_contracts`, `packages/ui_tokens`, backend typecheck, and Admin Web typecheck. |
| Backend test types | `bun run typecheck:tests` | Type-checks `backend/src` and `backend/tests` together (`backend/tsconfig.test.json`); the backend typecheck covers only `src`. Required when a test or a type it uses changes. |
| API route coverage | `bun run check:contracts` | Verifies backend route literals are registered with contract files, SDK docs, and App/Admin client entry files. |
| Mobile contract limits | `bun run check:mobile-contract-limits` | Verifies the App's `RequestTextLimit` constants and profile year range match their zod bounds in `packages/api_contracts`, and fails on an unlisted `RequestTextLimit`. |
| Mobile error codes | `bun run check:mobile-error-codes` | Verifies the App's `ApiError.developerTextCodes` equals the contract's `genericApiErrorCodes`, the codes the backend's shared HTTP layer sends with developer text. |
| SDK boundaries | `bun run check:sdk-boundaries` | Verifies mobile/admin surfaces do not bypass repository or API helper boundaries. |
| Mobile import graph | `bun run check:mobile-imports` | Verifies `apps/mobile/lib` imports follow the layer order, screens import no `data/` file except the reads in `tools/scripts/mobile_presentation_data_reads.mjs`, `core/`/`shared/`/`theme/` import no feature, and features import each other only along the edges in `development_guidelines.md` §3.2. |
| Mobile bottom sheets | `bun run check:mobile-sheets` | Verifies every `showModalBottomSheet` call in `apps/mobile/lib` passes `useRootNavigator: true` (the shared `showAppBottomSheet` does), so a sheet covers the navigation bar, and that no file calls `showBottomSheet` unless `tools/scripts/check_mobile_bottom_sheets.mjs` lists it with a reason. |
| Web style | `bun run check:web-style` | Verifies the Vue templates and styles of `apps/admin_web/src` and `apps/public_web/src` take their look from `packages/ui_tokens`: no hex colour, no text under 13 px, no weight of 700 or more, no upper-case transform or `text-uppercase`/`text-overline` class, no retired `--admin-*` property (the `--admin-table-*` measures excepted), and no `v-card` inside another in one template ([web_design_system.md](web_design_system.md) §10). |
| UI token contrast | `bun run test:ui-tokens` | Checks every text and accent pair of the Web palettes, light and dark, against its contrast minimum. |
| Surface docs | `bun run check:surfaces` | Verifies documented mobile/admin route maps and backend route registry references stay aligned with code. |
| Capability docs | `bun run check:capabilities` | Verifies capability docs, matrix entries, required sections, and owner file paths stay aligned. |
| Checker tests | `bun run test:scripts` | `bun test` fixtures in `tools/scripts/tests` run the mobile import, contract limit, error code, bottom sheet and Web style checkers on the repository and on one mutation per rule, which must fail. Required when one of those checkers changes. |
| Backend API | `cd backend && bun run test` | Required when routes, services, repositories, jobs, payments, statements, uploads, auth, or permissions change. |
| Admin Web | `cd apps/admin_web && bun run typecheck` | Required for any admin page, component, API helper, auth, i18n, or router change. |
| Admin Web build | `cd apps/admin_web && bun run build` | Required before deployment or when Vite/env/bundle behavior changes. |
| Mobile App | `cd apps/mobile && flutter analyze` and `flutter test` | Required for Dart, repository, controller, TTS, PDF, route, or UI changes. |
| Diff hygiene | `git diff --check` and `git status --short` | Required before every final report or stage commit. |

Repository-level verification:

```sh
bun run check
```

This runs TypeScript typecheck (backend tests included), API contract
coverage, SDK boundary checks, surface doc checks, capability doc checks, and
backend tests; [verification.md](agent-workflow/verification.md) lists every
step. It does not replace Flutter verification for Dart/App changes.

### CI

`.github/workflows/verify.yml` runs every check above on GitHub Actions, in
three parallel jobs:

- **Repository check and backend tests:** `bun run check` with the Postgres
  integration tests on their own database (`TEST_DATABASE_URL`), then the
  complete Drizzle migration chain twice on an empty database.
- **Web tests:** `bun test tests` in `apps/admin_web` and `apps/public_web`.
- **Flutter App:** `flutter analyze --no-fatal-infos` and `flutter test`.
  Info-level notices (mostly deprecations) do not fail the job; errors and
  warnings do. Pin the Flutter version in the workflow when the App moves to a
  new one.

It runs on a push to any branch except `main`, and by hand. The release
workflow (`prebuilt_release.yml`) runs it first on every `main` build, so no
release is built from code that fails it.

For each feature chain, add the closest test to the owner layer:

- Route/service behavior belongs in backend tests.
- Repository/API error mapping belongs in mobile or Admin Web client tests.
- TTS, PDF sharing, local cache, and playback lifecycle belong in mobile tests.
- Native media controls still need manual device QA for Android notification and iOS lock screen / Control Center behavior.
- Provider idempotency and audit behavior belong in backend tests.

## 5. Test Naming

Use behavior-focused test names:

```text
returns cached sermons before refreshing remote data
does not show private prayer request to group member
records payment only after verified webhook
opens explanation sheet when verse is long pressed
```

## 6. Golden Tests

Golden tests can be added for stable design system components:

- App info pill.
- Verse tile.
- Sermon card.
- Empty state.
- Error state.

Do not overuse golden tests while UI is still changing rapidly.

## 7. Manual QA Checklist

Before major demo builds:

- Light and dark mode.
- Dynamic color fallback.
- Text scaling.
- Small phone viewport.
- Large phone viewport.
- Android back behavior.
- iOS safe areas.
- iOS device checks (notifications, reminders, lock screen, giving return): [ios_device_checklist_zh.md](ios_device_checklist_zh.md).
- Offline launch with cached data.
- No sensitive data appears in logs.
