# Verification

Use this file before finishing a task.

## Always

1. Run `git diff --check`.
2. Run `git status --short`.
3. Report changed areas and verification results.

## Pre-Finish Self-Check

Confirm:

- no new large file should be split
- no duplicate source of truth was introduced
- UI and business logic stayed separated
- repository/API/helper boundaries were not bypassed
- high-risk behavior was verified at the owning layer
- no temporary fallback, debug bypass, or stale compatibility remains
- docs and SDK docs were updated when required

## By Surface

Backend:

- `bun run test`
- targeted backend tests when full tests are unnecessary
- migration smoke checks when schema changed
- `TEST_DATABASE_URL=<disposable database> bun run test` after a repository transaction, lock, migration, or Postgres store changes; without it the Postgres integration tests skip. The release workflow runs them this way on every build.

Repository architecture checks:

- `bun run check:contracts` after backend route or SDK contract changes
- `bun run check:app-sdk` after a contract the App uses changes: `packages/app_sdk` is generated again (`bun run sdk:generate`)
- `bun run check:sdk-boundaries` after admin surface or SDK boundary changes
- `bun run check:web-style` after an admin Web template or style changes: colours, type and shape come from `packages/ui_tokens` ([web_design_system.md](../web_design_system.md) §10)
- `bun run test:ui-tokens` after a Web palette or scale in `packages/ui_tokens` changes: every role pair keeps its contrast
- `bun run check:surfaces` after admin route or surface doc changes
- `bun run check:capabilities` after provider, storage, notification, PDF, TTS, AI, export, or media-processing boundary changes
- `bun run check:product-residue` after sermon import, transcription, worker, deployment-script, or admin placeholder changes: removed legacy flows such as YouTube import and server-side transcription stay removed
- `bun run check:public-release` before committing new files, config, or docs: no tracked env file or private artifact, no secret-like key, no church street address, map, social-media or telephone link, no fixed public IPv4 address, and no required public document missing
- `bun run typecheck:tests` after a backend test, or a type it uses, changes; `bun run typecheck` covers only `backend/src`
- `bun run test:scripts` after one of the checkers with tests in `tools/scripts/tests` changes
- `bun run check` before a stage commit. It runs, in order: `typecheck` (shared packages, backend, Admin Web), `typecheck:tests`, `check:contracts`, `check:app-sdk`, `check:product-residue`, `check:public-release`, `check:sdk-boundaries`, `check:web-style`, `check:surfaces`, `check:capabilities`, `test:scripts`, `test:ui-tokens`, and `test:backend` (the Postgres integration tests only when `TEST_DATABASE_URL` is set). It runs no Admin Web build.

Admin Web:

- `bun run typecheck`
- build when deployment behavior changed

Scripts:

- `bash -n <script>`
- run `help` output when CLI behavior changed

Docs:

- `git diff --check`
- verify links and referenced paths manually for new docs

## Final Report

Include:

- what changed
- what was verified
- what was not verified
- remaining risks or follow-up work

Commit only when the user explicitly asks or when an `AGENTS.md` action trigger command authorizes the full delivery loop.
