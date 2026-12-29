# Backend Workflow

Use this file for backend API, database, contract, and migration changes.

## Structure

Backend modules live under:

- `backend/src/modules/<module>/`

Common layers:

- routes
- service
- repository interface
- Postgres repository
- in-memory repository
- tests

## Rules

1. Business rules belong in service/repository layers, not UI.
2. Routes validate inputs with `parseRequest` and delegate. A plain
   `schema.parse` in a route or service checks server data, and its failure
   is a `500`, not a client error.
3. Repositories handle persistence and should not own UI behavior.
4. In-memory repositories should match Postgres behavior closely enough for tests.
5. Every schema change needs a migration.
6. Every contract change should update `packages/api_contracts`.
7. Backend services own capacity, permission, payment, statement, and status-transition rules.
8. Do not make the mobile App or admin Web the source of truth for backend-owned rules.
9. Route tests should parse response `data` with shared `packages/api_contracts`
   schemas when a response schema exists.

## Owner Mapping

- route: HTTP shape, auth requirement, input parsing
- service: business decisions and status transitions
- repository: persistence and query behavior
- contract: shared request/response shape
- migration: database schema evolution
- scheduler/service: backend-owned async lifecycle when explicitly introduced

## Migrations

Migration files live under:

- `backend/migrations/`

Rules:

- Update the table's domain file under `backend/src/shared/db/schema/` first
  for schema changes. Each file holds the tables of the module that owns them
  (`giving.ts`, `life.ts`, ...); enums several domains share live in
  `enums.ts`, and a foreign key to another domain's table imports that table
  from its file. Add a new domain file to `schema/index.ts`, which only
  collects the tables for the Drizzle client.
- Generate normal migrations with `bun run db:generate` from `backend/`. It
  runs Drizzle Kit under Bun so the schema files' `.js` imports resolve.
- Use the next Drizzle Kit migration generated under `backend/migrations/`.
- Keep each migration to one schema-change theme.
- The previous program version must still work on the migrated database: a
  failed deploy switches the program back, never the database
  (`docs/vps_deployment.md`). Remove or rename a column only in a release after
  the one that stopped using it.
- Do not add or maintain a custom migration runner.
- If a hand-written SQL migration is unavoidable, keep
  `backend/migrations/meta/_journal.json` and the latest snapshot aligned.
- Update tests when behavior depends on the schema.
- Run `bun run db:check` before finishing.

## Verification

Run backend tests after behavior changes:

- `bun run test`

For route payload changes, validate response data through
`backend/tests/contract_assertions.ts` before checking individual fields.

For production-facing changes, also consider:

- `bun run check`
- database smoke commands from `docs/operations.md`
