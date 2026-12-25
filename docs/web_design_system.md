# MBC WalkWith Web Design System

Status: active (2026-12). Both Web apps follow this document; the checks in
§10 keep them on it.

This document owns how the admin Web (`apps/admin_web`) and the public Web
(`apps/public_web`) look and behave. The App has its own
[UI Design System](ui_design_system.md). When this document disagrees with
what works better in a browser, change the document in the same change as
the code, with the reason; do not keep a rule only because it is written here.

## 1. Character And Principles

- **Admin Web: a calm worksheet.** Church staff use it between other work,
  often in Chinese, sometimes on a phone, some of them older. It reads like a
  well-kept ledger: neutral surfaces, one accent, clear type, lines and space
  instead of boxes inside boxes. Not a dashboard of decorations.
- **Public Web: welcoming and plain.** Visitors, mostly on a phone, want to
  know when and where, and how to start. A dark first screen carries the
  church's identity; the rest reads on a warm light page.
- **Shared principles.** One emphasis per screen. Key information (dates,
  amounts, names, counts) is never cut off. A control that cannot work is not
  shown. Content first, filters second. Text stays readable and every action
  reachable by keyboard and at 200% zoom.

## 2. Tokens

`packages/ui_tokens/src` is the one source of every colour, type size,
spacing step, radius, shadow and motion value. Both apps read them as CSS
custom properties (`--mbc-*`) and as their Vuetify themes; a page never
writes a hex colour, a pixel font size or a shadow of its own
(`bun run check:web-style`). The token test checks every text and
background pair for contrast (§9).

Colour roles:

| Role | Use |
| --- | --- |
| `background` | the page behind the shell |
| `surface` | panels, cards, drawers, menus |
| `surface-subtle` | inset areas inside a surface: a nested group, a code block |
| `surface-hover` | hovered rows and items |
| `line`, `line-strong` | hairlines between things; borders of inputs |
| `text`, `text-2`, `text-3` | body and headings; secondary lines; the quietest text that still meets contrast |
| `accent` (+ `-hover`, `-soft`, `on-accent`) | the primary button, the current navigation item, links, focus rings, selected filters, the chosen tab and the chosen row of a list |
| `success`, `warning`, `danger`, `info` (+ `-soft`) | status badges, and error and warning alerts; an info note is neutral |

- One accent, a forest green shared by both apps and the church identity.
  It is not a background for areas, table headers or navigation.
- Status colours mean status. Icons, charts and decorations use neutral
  colours or the accent, never a status colour for variety.
- Dark mode is neutral grey, not tinted green; it has its own values for
  every role, not inverted light ones.
- The public Web adds `cream` (its light page), `forest` (its dark first
  screen and footer) and `gold` (small ornaments only, never text on cream).

Type: one family, Inter, bundled with the apps (`@fontsource-variable/inter`,
SIL OFL), then the system Chinese fonts (PingFang SC, Hiragino Sans GB,
Microsoft YaHei, Noto Sans SC). Numbers that are compared use
`tabular-nums`.

| Style | Admin | Public |
| --- | --- | --- |
| page title | 24 / 600 | first-screen title 40–72 fluid / 650 |
| section title | 16 / 600 | 28–40 fluid / 650 |
| body | 15 | 17 |
| table and dense lists | 14 | — |
| caption, labels, meta | 13 | 15 |
| stat value | 28 / 600 tabular | — |

- Nothing is smaller than 13 px. Quiet text uses `text-2` or `text-3`, not
  a smaller size or opacity.
- Headings use `text-wrap: balance`, paragraphs `text-wrap: pretty`.

Spacing steps 4, 8, 12, 16, 24, 32, 48, 64. Radius: 6 for badges and
small tags, 8 for buttons and inputs, 12 for cards, panels, drawers and
dialogs, full round only for avatars and pills. Shadows only on what floats
over the page (menus, drawers, dialogs, toasts); cards and panels have a
hairline and no shadow.

## 3. Layout

| Width | Admin | Public |
| --- | --- | --- |
| ≥ 1280 | sidebar 248 open; main panel inset 8 from the window | content column 1120 |
| 1024–1279 | sidebar open, may collapse to a 64 rail | content column fills with 32 margins |
| 600–1023 | sidebar becomes a drawer behind a menu button | 24 margins |
| < 600 | full-bleed white page, 16 margins; tables become records | 20 margins; one column |

- Admin: the sidebar and the top strip sit on `background`; the
  page sits in one white main panel with a hairline and radius 12. Inside it,
  page padding is 32 (16 on phones).
- A form or reading column is at most 720 wide; a list uses the full panel.
- Check every changed page at 1440, 1280, 1024 and 390 wide, light and dark,
  in zh-Hans, en and es.

## 4. Admin Components

Each piece has one owner; a page composes them and adds no visual styling of
its own beyond layout.

- **Shell** (`layouts/AdminShell.vue`). Sidebar (`AdminNavigation`): the
  brand, then the navigation groups (collapsible, remembered; the group that
  holds the current page always shows, and System starts folded), items 14 / 500 with an 18 icon; the
  current item has a surface background, `text` label and accent icon. An
  open group's chevron shows on hover and focus; a folded group keeps it. The
  top strip: where you are (group › page), a "Search…" button that also opens
  with ⌘K / Ctrl K (`AdminCommandPalette`), and the account menu
  (`AdminAccountMenu`), which holds theme, language (each named in itself),
  compact tables, password and sign-out. Below 1024 the sidebar is a drawer
  with the search at its top. Pages arrive with a 180 ms fade.
- **Page header** (`AdminPageHeader`): the title once, one line of
  description, the actions at the end (one filled primary; refresh and export
  are outlined or text), optional tabs under it.
- **Section** (`AdminSection`): a titled part of a page: title,
  optional description and actions, then content. It has no border of its
  own; sections are separated by 32 of space. Most page parts are sections.
- **Card** (`v-card`): a repeated item in a grid, a framed tool, or the
  page's one focal block (the dashboard's work queue). A card never sits
  inside another card; a group inside a card uses `surface-subtle`.
- **List panel**: a list page's filter bar and table share one bordered
  surface: filters on top, a hairline, the rows.
- **Stat group** (`AdminStatGroup`): up
  to six figures in one bordered row divided by hairlines: label 13
  `text-2` above, value 28 tabular. No icons. Two columns on phones. A
  figure with a page behind it is a link.
- **Filter bar** (`AdminFilterBar` with `AdminFilterSelect`): a search
  field and compact selects that read "Status: All ⌄", all 34 high; a select
  is as wide as its name and choice, and a set filter shows on
  `accent-soft`. The shown-rows count is quiet 13 text, not a chip. Selects apply when chosen, search when typing
  pauses; "Clear filters" appears only while a filter is set; on phones the
  selects fold behind one Filters button. Years are year selects; a field that
  names a group, fund, sermon or person is a picker of names. A typed filter
  reads "Speaker: Type…" in `text-3`, so it does not pass for a select.
- **Maintenance list** (`useTaskFold`: audio cleanup, media cleanup): folded to
  its heading and "No failed tasks." with a button that shows and hides it; it opens by
  itself when a task failed or the list cannot load.
- **Table** (Vuetify tables, styled once in the app CSS): header 13 / 500
  `text-2` on `surface` with a hairline, rows 48 (40 compact), hairlines
  between rows, `surface-hover` on hover, numbers right-aligned tabular. At
  1280 a table fits without horizontal scroll; the first column carries the
  name and a quieter second line. Phones use `AdminMobileRecord`.
- **Drawer** (`AdminResponsiveDrawer`, `AdminDrawerHeader`): create and edit
  forms, 560 wide (full width on phones): title, description, close; fields
  in titled groups; short fields two to a row; Cancel and the primary action
  fixed at the bottom. Fields keep Vuetify's outlined floating label, which
  sits in the border once the field has a value, so a drawer stays compact.
- **Unsaved edits** (`useDrawerDirtyGuard`, `AdminUnsavedChangesDialog`):
  every editor of a record asks once before edits are lost, whether by
  closing, choosing another record or leaving the page; an untouched or just
  saved form never asks. Forms saved by their own buttons are tracked apart,
  and a command that does not save a form never empties it. What a form does
  while it saves is in `docs/surfaces/admin_web.md`.
- **Dialog** (`AdminConfirmDialog`, `AdminDialogHeader`,
  `AdminDialogActions`): confirmations and small focused tasks. A dialog
  opens on its title (18 / 600, no icon tile) with the close button at the
  end; a command's error shows in the dialog.
- **Tabs**: as wide as their words with even gaps, 14 / 500; the others in
  `text-2`, the chosen one in `text` over a 2 px accent line.
- **List with a chosen row** (group, course, journey, guide and plan
  catalogs): the open item sits on `accent-soft`, never a grey slab.
- **Inline create form** (a form above the list it adds to, such as serving
  teams, roles and assignments): an inset `surface-subtle` group under a
  small 13 / 600 `text-2` label for its section; it shows only to people who
  may create.
- **Note** (info `v-alert`): `surface-subtle`, `text-2`, a 20 icon in
  `text-3`. Errors and warnings keep their tone.
- **Status badge** (`AdminStatusBadge`): a dot and a localized label
  on the tone's soft colour; tones neutral, accent, success, warning, danger,
  info. Presenters map a status to its tone; pages do not pick colours.
- **States** (`AdminDataState`, `AdminRetryAlert`, `AdminRefreshAlert`): a
  line icon in `text-3`, one sentence, and at most one action. Skeletons are
  still under reduced motion.
- **Toasts** (`AdminToastHost`): bottom end, one at a time, announced with
  `aria-live="polite"`.
- **Menus** (account menu, pickers, row menus): items 14 with an 18 icon in
  `text-2` and 12 after it; menus, dialogs, tooltips and toasts take the same
  rules as the page, though Vuetify places them outside the app element.
- Icons: Material Design Icons, outline style, 18 in navigation, buttons and
  fields, `text-2` unless they mean status. Selects open with a chevron.

## 5. Admin Page Rules

- **One title.** A page says its name once, in its page header; the top
  strip says where you are, not the title again.
- **One primary action per page header** (filled). Buttons use sentence case
  in every language, never all capitals.
- **Words, never codes.** Statuses, types, roles, providers and categories
  show their localized label; groups, funds and members show their name;
  languages show their name (简体中文, English); dates and times follow the UI
  language through `Intl`, and a range on one day names the day once
  ("5月10日 10:00–11:30"). Nothing an admin reads is a slug, an id, an enum
  value, a raw verse id or an English fallback in another language.
- **One filter bar** (§4); an account that cannot read a picker's list sees
  no picker, or a line saying the access is needed.
- **Numbers say what they count.** A figure is a backend total, captioned
  when it depends on filters ("Succeeded gifts in 2026"). A list says only how
  many rows it shows ("50 shown"); it never tallies loaded rows into status
  figures or charts.
- **Tables fit** (§4).
- **Create and edit in a drawer.** A page shows its list or record; a create
  form opens from the header's primary action.
- **The dashboard leads with work.** Today's work first, then a few totals;
  a number does not appear twice, and a zero total is not shown.

## 6. Public Web

Page order: navigation, first screen, visit bar, first visit, our
direction, the App, other sections the content has, footer.

- **Navigation**: fixed at the top; transparent at the very top,
  `forest` while the first screen scrolls under it and `cream` past it. The church mark and short name,
  links to the sections that exist (visit, about, App, contact), the
  language menu and one "I'm new" button. On phones the links fold into a
  menu; the "I'm new" button joins the bar once the first screen, which has
  the same button, has scrolled past (upright phones only). It never covers a focused element or the
  text it scrolls to (`scroll-margin-top`).
- **First screen** (`forest`): the church name, the mission phrases, one
  line of introduction, "I'm new" and a quieter "Service times" action. The
  logo appears once; ornaments never overlap text. The mission phrases are
  plain words, never pills that look pressable.
- **Visit bar**: the bottom edge of the first screen, inside the
  first view at 390 × 844 and at 1440 × 900: Sunday service time, address
  with a map link, phone or email. Each item shows only when it is set; with
  none set the bar is not shown.
- **Body**: `cream` sections with plenty of space, left-aligned text
  in a readable column, cards only for repeated items. No uppercase English
  eyebrow over every heading. Events, people and the gallery share one
  column grid (300 and up, as many as fit), so their edges line up; a short
  row keeps card size. On phones the gallery is two photos to a row and a
  portrait sits beside its name.
- **The App section** shows real App screenshots or nothing; store buttons
  show only when their links are set.
- **Footer** (`forest`), the "contact" destination: name, address and map,
  phone, email, service time, social and legal links, language, back to top.
  Facts may repeat here; actions do not.
- **Each way in appears once**, **no action leads nowhere** (a section or
  action whose content is not set is hidden), **plain visitor words**, and
  `planLanding` decides what shows (`docs/surfaces/public_web.md` §6).
- **Images**: only the church's own photos, with `alt`, width and height,
  lazy below the first screen. No stock photos; without photos the page is
  typographic.
- Church facts (address, map link, phone, email) have one source; see
  [Public Landing Publishing](features/public_landing_publishing.md).

## 7. Copy And Languages

- Sentence case for headings, buttons and tabs in every language. This
  overrides the Title Case rule of the Web Interface Guidelines (§10).
- Chinese uses full-width punctuation; an ellipsis is "…", loading reads
  "加载中…" / "Loading…".
- Dates, times, numbers and money go through `Intl` in the UI language.
- Brand names and identifiers that must not be translated by the browser
  carry `translate="no"`.
- Error messages say what to do next.

## 8. Interaction And Motion

- Every interactive element has hover, pressed and focus states, each more
  visible than rest. Focus is a 2 px accent ring with a 2 px offset on
  `:focus-visible`, never removed without a replacement. On `forest` the ring
  is `forest.text`: the forest accent on the forest background is under 3:1.
- Buttons scale to 0.98 while pressed; menus and popovers grow from their
  trigger; tooltips wait once, then show at once while moving between
  targets.
- Durations: 150 ms for hover and press, 240 ms for drawers and menus, with
  `motionTokens.easeStandard`. Transitions list their properties, never
  `all`, and animate `transform` and `opacity`.
- Content is visible without motion. Scroll-in reveals only add a short
  fade and lift to content that is already laid out; under
  `prefers-reduced-motion`, without JavaScript, in print or for a slow
  observer the content simply shows.
- Drawers, dialogs and menus use `overscroll-behavior: contain`.
- No form disables Save before it is pressed. Pressing it with a field
  missing or wrong marks that field with a message and saves nothing; the
  messages follow the fields as they are corrected and clear when the form
  is opened afresh. The form's controller lists the problem of each field
  (`useFormCheck` in `core/ui/use_form_check.ts`, the shared "Fill this in."
  and "Choose one.", or a rule's own sentence), and its save checks that
  list before anything else runs, so the page holds no rules of its own.
- Save is disabled only while its request runs, for someone who may not
  save, or when the item's state allows no change at all (a plan whose days
  are locked, a journey that takes no assignments, a person who cannot be
  picked without access); a note on the page says why. Buttons show a
  spinner while the request runs. A password field reveals its text from an
  eye button inside the field (`AdminPasswordReveal`, `aria-pressed`).

## 9. Accessibility

- Text contrast at least 4.5:1 (3:1 for 24 px and up and for icons that
  carry meaning), checked by the token test for every role pair.
- Everything works by keyboard; both apps have a "Skip to content" link.
- Icon-only buttons have an `aria-label`; decorative icons are hidden from
  assistive technology; form fields have labels.
- Targets are at least 32 × 32 with a pointer and 44 × 44 on touch.
- Pages work at 200% zoom and set `color-scheme` and `theme-color` to their
  theme.

## 10. Verification

- `bun run check:web-style` (part of `bun run check`): no hex colour outside
  the tokens, no font size under 13 px, no weight of 700 or more, no upper-case
  transform or `text-uppercase` / `text-overline` class, no retired
  `--admin-*` property and no card nested in a card in one template.
  `text-caption` is allowed: the app styles map it to the 13 caption.
- `bun run test:ui-tokens`: contrast of every role pair, light and dark.
- Typecheck, tests and build of both apps; screenshots of the changed pages
  at the widths, themes and languages in §3.
- Review changed files against the
  [Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines)
  and tune interactions with Emil Kowalski's design engineering notes,
  except where this document decides otherwise (§7).
