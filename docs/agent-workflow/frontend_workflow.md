# Frontend Workflow

Use this file for mobile App, admin Web and public Web UI changes. The look
of each surface is owned by its design document: the App by
[UI Design System](../ui_design_system.md), both Web apps by
[Web Design System](../web_design_system.md).

## Mobile App

Follow existing Flutter structure:

- domain: `apps/mobile/lib/features/<feature>/domain/`
- DTOs: `apps/mobile/lib/features/<feature>/data/dto/`
- repositories: `apps/mobile/lib/features/<feature>/data/`
- remote data sources: `apps/mobile/lib/features/<feature>/data/remote/`
- local data sources: `apps/mobile/lib/features/<feature>/data/local/`
- actions, Riverpod Notifiers, the read providers screens watch and
  long-lived controllers: `apps/mobile/lib/features/<feature>/application/`
  (`*_actions.dart`, `*_providers.dart`, the sermon player, Bible TTS, push
  registration)
- screens and widgets: `apps/mobile/lib/features/<feature>/presentation/`

Feature folders follow ownership: `giving` and `notifications` are separate
from `life`, and reading plan screens live in `study` while `mine` keeps only
summary cards that link to them.

Rules:

- UI calls repositories/providers, not raw HTTP.
- User actions that change server or local state go through a feature action;
  pages do not call `invalidate` after an `await` (see `docs/architecture/app.md`).
- data, domain, application and core code never take a `WidgetRef` or import
  presentation files; domain stays plain Dart. UI never imports storage,
  audio, TTS, push or sign-in plugins. A feature's `data/` declares no
  Notifier, AsyncNotifier or StreamNotifier. `bun run check:sdk-boundaries`
  enforces these.
- Screens and widgets import `application/` and `domain/`, not `data/`: the
  read providers they watch live in `application/`. `bun run
  check:mobile-imports` enforces this; the only exceptions are listed in
  `tools/scripts/mobile_presentation_data_reads.mjs`.
- Providers are hand-written; the App does not use Riverpod code generation.
- Preserve guest mode where public content exists.
- Add l10n keys for visible text.
- Keep pages quiet, readable, and church-appropriate.
- Keep business rules out of widgets.
- If UI needs a rule from backend state, expose it through domain/repository state instead of duplicating it locally.
- Run `flutter analyze` and `flutter test` for meaningful UI/data changes.

## Admin Web

Follow existing Vue structure:

- feature pages: `apps/admin_web/src/features/<feature>/pages/`
- feature components: `apps/admin_web/src/features/<feature>/components/`
- API helpers: `apps/admin_web/src/core/api/`
- i18n: `apps/admin_web/src/core/i18n/`

Rules:

- Pages call API helpers, not raw `fetch`.
- Split large pages into cards, dialogs, tables, forms, and sections.
- Keep operational screens dense, scannable, and calm.
- Do not implement backend authorization, payment, registration capacity, or privacy rules in Vue pages.
- Admin UI should reflect backend state and call admin API helpers.
- Show request failures with `formatApiErrorMessage(error, t)`, and a command
  sent from an open dialog in that dialog (`AdminDialogActions`
  `error-message`, `useDialogCommandError`), not on the page behind it
  ([Admin SDK](../sdk/admin.md#errors)).
- Run `bun run typecheck` for admin Web changes.

## Web Look

Both Web apps:

- Take colours, type sizes, spacing, radius, shadows and motion from
  `packages/ui_tokens` (CSS `--mbc-*` properties and the Vuetify themes);
  a page or component writes no hex colour, pixel font size or shadow of its
  own.
- Compose pages from the shared components the
  [Web Design System](../web_design_system.md) lists (admin `core/ui`, the
  public landing sections); a page adds layout, not styling.
- Run `bun run check:web-style` and `bun run test:ui-tokens`, then look at
  the changed pages at the widths, themes and languages the design system
  lists.

## UI Change Checklist

Before finishing:

- user action reaches the intended repository/API helper
- loading, empty, error, and success states exist where needed
- visible text is localized where the surface supports l10n
- no unrelated business behavior changed
- large pages/components were split according to `code_splitting.md`
