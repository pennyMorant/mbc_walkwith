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
- `bun run check:mobile-contract-limits` after a request schema's text or number bound, or an App copy of one, changes
- `bun run check:mobile-error-codes` after the backend's generic error codes or `ApiError.developerTextCodes` change
- `bun run check:mobile-l10n` after an App ARB file changes: every locale has the message keys and placeholders of `app_en.arb`, and placeholder metadata matches the message
- `bun run check:sdk-boundaries` after mobile/admin surface or SDK boundary changes
- `bun run check:mobile-imports` after a mobile import crosses a layer or feature folder
- `bun run check:mobile-file-size` after a Dart file grows: every file stays within its hard line limit in [code_splitting.md](code_splitting.md)
- `bun run check:mobile-sheets` after an App sheet is added or opened differently: every modal bottom sheet opens on the root navigator, over the navigation bar ([ui_design_system.md](../ui_design_system.md#9-shared-components) §9)
- `bun run check:web-style` after an admin Web or public Web template or style changes: colours, type and shape come from `packages/ui_tokens` ([web_design_system.md](../web_design_system.md) §10)
- `bun run test:ui-tokens` after a Web palette or scale in `packages/ui_tokens` changes: every role pair keeps its contrast
- `bun run check:surfaces` after mobile/admin route or surface doc changes
- `bun run check:capabilities` after provider, storage, notification, PDF, TTS, AI, export, or media-processing boundary changes
- `bun run check:product-residue` after sermon import, transcription, worker, job-diagnostic, deployment-script, or admin placeholder changes: removed legacy flows such as YouTube import and server-side transcription stay removed
- `bun run check:public-release` before committing new files, config, or docs: no tracked env file or private artifact, no secret-like key, no church street address, map, social-media or telephone link, no fixed public IPv4 address, and no required public document missing
- `bun run typecheck:tests` after a backend test, or a type it uses, changes; `bun run typecheck` covers only `backend/src`
- `bun run test:scripts` after one of the checkers with tests in `tools/scripts/tests` changes
- `bun run check` before a stage commit. It runs, in order: `typecheck` (shared packages, backend, Admin Web, public Web), `typecheck:tests`, `check:contracts`, `check:mobile-contract-limits`, `check:mobile-error-codes`, `check:mobile-l10n`, `check:product-residue`, `check:public-release`, `check:sdk-boundaries`, `check:mobile-imports`, `check:mobile-file-size`, `check:mobile-sheets`, `check:web-style`, `check:surfaces`, `check:capabilities`, `test:scripts`, `test:ui-tokens`, and `test:backend` (the Postgres integration tests only when `TEST_DATABASE_URL` is set). It runs no Flutter command and no Admin Web build.

Admin Web:

- `bun run typecheck`
- build when deployment behavior changed

Mobile App:

- `flutter analyze`
- `flutter test`
- `flutter gen-l10n` when ARB files changed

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
