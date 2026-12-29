# Frontend Workflow

Use this file for admin Web UI changes. Their look is owned by
the [Web Design System](../web_design_system.md).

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
