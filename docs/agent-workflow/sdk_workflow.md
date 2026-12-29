# SDK Workflow

Use this file for API helper, shared contract and App SDK changes.

## SDK Definition

In this repository, SDK means the client boundary between UI and backend APIs:

- Admin Web `core/api` helpers
- `packages/api_contracts`
- `packages/app_sdk`: every request the App sends, for the App repository
- SDK docs under `docs/sdk/`

## Required Docs

Start at:

- `docs/sdk.md`

Then read the matching feature doc:

- admin auth: `docs/sdk/auth.md`
- life: `docs/sdk/life_admin.md`; sermons: `docs/sdk/sermons_admin.md`
- giving: `docs/sdk/giving.md`; prayer: `docs/sdk/prayer.md`
- groups, courses, serving: `docs/sdk/ministry.md`; members and care:
  `docs/sdk/people.md`; growth: `docs/sdk/growth.md`
- notifications: `docs/sdk/notifications.md`
- admin: `docs/sdk/admin.md`
- errors and transport: `docs/sdk/errors.md`
- anything the App requests: `packages/app_sdk/README.md`

## Rules

1. UI must not call raw HTTP directly.
2. A request the App sends is an operation in `packages/app_sdk/src`; run
   `bun run sdk:generate` after changing it or its contract.
3. Responses are parsed with the shared contract schemas.
4. Admin Web pages should use `apps/admin_web/src/core/api/*`.
5. Shared payload changes should update `packages/api_contracts`.
6. Backend route changes must update the route registry: the area file `packages/api_contracts/src/route_registry_{platform,content,community}.ts` that holds the feature (`route-registry.ts` joins them).
7. SDK behavior changes must update the matching `docs/sdk/*.md`.
8. SDK layers should not invent business truth that belongs to backend services.
9. Error mapping should preserve meaningful backend errors and avoid false success states.

## Source of Truth

- backend service owns authorization and business rules
- contract owns shared payload shape
- API helpers own request and response parsing
- UI owns display and user interaction

## Verification

Use the closest layer:

- backend route tests for API behavior
- admin typecheck for API helper changes
- `bun run check:contracts` for route/contract/client/doc coverage
- `bun run check:sdk-boundaries` for admin surface boundary drift
- `bun run check:app-sdk` after a request or answer of the App changes
