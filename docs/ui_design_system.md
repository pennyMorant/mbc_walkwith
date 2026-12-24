# MBC WalkWith UI Design System

Status: active

The app should feel calm, readable, trustworthy, and practical. It should not feel like a marketing landing page or a social media app. Many members are older readers, and guests use the App without an account.

This document describes how the App should look and behave. When it disagrees with what works better on a device, change the document in the same change as the code, with the reason; do not keep a rule only because it is written here.

## 1. Design Principles

1. **One focus per screen.** Each main screen has at most one focal card: real content the user can act on (continue reading, the current sermon, this week's bulletin), never decoration. It takes at most a third of the screen height at the default text size and scrolls with the content.
2. **One accent fill per screen.** The `primaryContainer` fill is used once per screen, for the focal card. Selected segments, the book being read, tiles and secondary cards use neutral surfaces; selection uses `secondaryContainer` with a bold label (§9).
3. **Key information is never cut off.** Dates, durations, speakers, names and counts wrap to another line instead of ending in an ellipsis. Only long free text (summaries, bodies) may be clamped, and the full text is one tap away.
4. **Controls that cannot work are not shown.** A sermon with no audio shows one line saying so, not a disabled player. Show a disabled control only when the user can make it work on the same screen.
5. **Content first.** A screen opens on content (the recent sermons, the bulletin, the book being read), not on an empty filter result. Filters and pickers narrow content; they do not decide whether the screen has any.
6. **Readable and reachable for older members.** Less familiar actions get an icon and a text label (an icon alone only for universal actions such as back, search, close); touch targets are at least 44x44; text scaling to 2.0 must not clip or overflow (§11).

Foundation:

- Use Material Design 3 as the UI foundation, with dynamic color where available.
- Prioritize text clarity for Bible reading, sermon notes, and bulletins.
- Use cards for repeated items and framed tools, not for every page section.
- Follow the app Material 3 shape scale: cards use 24dp corners; modal bottom sheets use 28dp top corners.

## 2. Theme

Current implementation:

```text
lib/theme/
  app_colors.dart
  app_theme.dart
  theme_provider.dart
```

Theme rules:

- `useMaterial3: true` is required.
- Dynamic color should be used when available.
- Fallback seed color should stay stable.
- Keep AppBar surfaces neutral and low elevation.
- Use `AppTheme.cardRadius` for cards and card-like surfaces.
- Use `AppTheme.chipRadius` for chips and compact label pills.
- Use `AppTheme.bottomSheetRadius` for modal bottom sheet top corners.
- Use `AppColorSchemeX` for semantic dynamic surfaces. `scaffoldBg` maps to `surface` and `insetSurfaceColor` to `surfaceContainerHighest`. In light mode, `tintedCardColor` maps to `surfaceContainerLow` and `navigationBg` to `surfaceContainer`; in dark mode they map to `surfaceContainer` and `surfaceContainerHigh` so cards and persistent navigation remain distinct from the base surface. Do not blend `primary` into these surfaces; Android and Material already own the dynamic palette.
- Persist user-selected light/dark/system mode through `themeModeProvider`.
- Avoid one-note color palettes.
- Avoid decorative gradients, blobs, and decorative shapes. A focal card (§1) is content, not a banner: no illustration, no gradient, no full-bleed image.

Fallback seed:

```text
#4285F4
```

This keeps the fallback close to the current `AppTheme.seedColor`; Android dynamic color can override it when available.

## 3. Typography

Text hierarchy:

```text
headlineSmall:
  page section titles, sermon title in player panel

titleLarge:
  bottom sheet title, detail page title

titleMedium:
  card title, section title

bodyLarge:
  Bible verse text, long-form reading text

bodyMedium:
  card body, summary, normal UI text

labelMedium:
  chips, metadata, compact labels
```

Reader text:

- Default verse font size should be comfortable, around 18px.
- Line height should be generous, around 1.6-1.8.
- Support dynamic scaling through reader settings.
- Do not put dense controls inside the reading text flow.

## 4. App Shell

Main navigation:

```text
Tab 1: Bible    (zh 读经, es Biblia)   route and code name: study
Tab 2: Sermons  (zh 讲道, es Sermones)
Tab 3: Life     (zh 生活, es Vida)
Tab 4: Mine     (zh 我的, es Mi perfil)
```

Use Material 3 `NavigationBar`, with a label on every destination.

Rules:

- A tab's label and its screen title say the same thing in every locale.
- Keep the four main tabs focused on primary app areas: the Bible, Sermons, Life, and Mine.
- Use detail routes for deeper screens.
- Sheets and dialogs cover the navigation bar: they open on the root navigator, so the member cannot switch tabs with one open (§9).
- Preserve tab state when switching tabs.
- Avoid global drawers unless admin/member tools require them later.

## 5. Study UI

Study screen structure:

```text
Large app bar (title matches the tab label)
Continue reading card            focal card
Search Scripture / My reading plans tiles
Testament segmented control
Book category cards
Chapter picker bottom sheet
Reader detail route
Explanation bottom sheet
Lexicon bottom sheet
```

Book library rules:

- Split the Bible into testament and category groups such as Gospel, History, Wisdom, Prophets, and Letters.
- Wrap each category group in one Material 3 card surface (segmented 24dp corners). Every category is always open: its header (title and a neutral book count chip) and all its books. There is no expand or collapse.
- Books sit in a grid of equal-width cells, 8 apart, whose rows share the tallest cell's height. A cell (neutral `surfaceContainerLowest` light / `surfaceContainerHigh` dark, 16dp corners, at least 44 high) shows the book name (titleMedium w700) and under it the chapter count (labelMedium, onSurfaceVariant).
- Each testament has one column count, so all its categories line up: the most columns, up to 3, at which every name of the testament fits its cell in two lines without breaking a Latin word (Chinese may break between any characters), and on one line above text scale 1.3; every chapter count fits one line. It is measured with the real text style and text scale. On a 411dp phone at 1.0 that is 3 columns in Chinese and 2 in English and Spanish; at 2.0 it is 1.
- In one column a cell puts the chapter count to the right of the name while both fit on one line, and under it otherwise.
- The continue-reading card is the screen's one accent fill. The book being read keeps the neutral cell and is marked by a dot before its name, a primary w800 name and selected semantics.
- A category of a single book (for example Acts in History) is an ordinary category card with one cell. Tapping a one-chapter book opens the reader directly; other books open the chapter picker.
- The loading skeleton draws the same category cards and grid.
- Quick tiles (Search Scripture, My reading plans) give their subtitle two lines and keep equal heights.

Chapter picker rules:

- Open chapter selection in a modal bottom sheet (`showAppBottomSheet`, §9), at most about 80% of the viewport high: Psalms has 150 chapters and a half-height sheet hides most of them. Its content stays clear of the home indicator.
- Keep the sheet header (book name and a neutral chapter count chip) and the 50-chapter range chips of long books fixed; the chapter grid scrolls internally, and the book introduction scrolls after it.
- Five chapter cells a row, 48 high (four above text scale 1.25, three above 1.6). A book of six chapters or fewer keeps two wide "Ch 1" cells a row.
- The chapter being read is filled with `primary`, its number bold in `onPrimary` with a small dot under it, and its button semantics are selected. The picker opens on its range with it in view, centred where the grid allows; with no chapter being read it opens at the top, and choosing another range starts that range at its top.
- Use 28dp top corners for the sheet shape.

Reader rules:

- Each verse is its own tap target (tap: tools, long press: explanation), so verses stay separate tiles; there is no continuous-paragraph layout.
- Space between verses is small (about 4-6 per side) so the chapter reads as text, not as a list; the line height stays 1.6-1.8 (RTL Hebrew a little more).
- The parallel Hebrew line, the annotation indicators (bookmark, note, highlight) and highlighted backgrounds stay visibly separate from the next verse.
- Read aloud stays out of the text while idle: the reader app bar offers Read aloud; while reading or paused, a compact bar docked at the bottom holds play/pause, previous/next verse, stop and speed, and the list leaves room so the last verse is never covered. Stopping hides the bar.

Verse tile rules:

- Verse number is visually secondary but easy to scan.
- Long press opens explanation.
- Tappable original-language terms show a clear icon or subtle marker.
- Keep verse text uncluttered.

Explanation sheet rules:

- Use a bottom sheet.
- Show verse reference.
- Show concise summary first.
- Then show sections such as context, explanation, pastoral note.
- Show source categories.
- Show disclaimer at bottom.

## 6. Sermon UI

Sermons tab structure:

```text
Large app bar, with the period button (Recent ▾, or the chosen month)
Focus card                       focal card, Recent mode only
The other recent sermons         the 4 most recent, less the focus card's
```

Sermons tab rules:

- The tab opens on the 4 most recent sermons, newest first (about a month of Sundays), so it is never empty because a month has just begun.
- The period button reads "Recent", with a drop-down arrow so it reads as a choice; it is the one way to a month, always in the app bar, and the list has no second entry under its cards. Choosing a month shows that month's sermons; the month picker's first option, and a clear action on the chosen month, return to Recent in one step. Search and filters ignore the period.
- A chosen month with no sermons says so and offers Back to recent sermons. With no sermons at all, the empty state names no month.
- The focus card shows, in order: the sermon playing, or paused after the member played it (Pause / Resume); else the recently played sermon while its progress is unfinished (Continue listening); else the newest sermon (Play, or Play again while the App remembers it was finished). Opening a detail page alone does not move a sermon into the card. A sermon without audio shows "Audio not uploaded yet" and Read notes instead. Its eyebrow and button label stay on one line, so the main button keeps one place and size in every state; it is disabled while its sermon loads or has failed. Tapping the card body opens the sermon. It is hidden when a month, a search or a filter is active.
- Playing from the focus card uses the same player session as the detail page (an application action, not the widget); it never starts on its own. A load error shows on the card with Retry, not in a SnackBar.
- The cards under the focus card are the 4 most recent sermons less the focus card's sermon, so no sermon shows twice: three when the card features the newest, all four when it features an older one being continued. A month or a search lists every sermon, and there a card marks the sermon in the player (Playing / Paused). Any card shows saved progress (Listened 15 min, next to its bar). List cards are not tinted: the focus card is the screen's one accent fill.
- Sermon card metadata takes two lines (date and duration; then the speaker) and is never cut off.

Sermon detail structure:

```text
Secondary app bar
Header card: reference, series, date, duration, title, speaker
Player
Notes | Scripture | Text
```

Player rules:

- Primary action is play/pause.
- Secondary actions are skip back, skip forward, speed.
- Use a stable control layout so buttons do not jump.
- Keep metadata visible: speaker, date, series, primary reference.
- A sermon without audio shows one line in place of the player ("Audio not uploaded yet. The notes and Scripture are below."). A load error keeps the player with its retry; loading keeps its progress state.

Outline rules:

- Each outline item should show title, start time, and summary.
- Transcript can be added later under detail route or a tabbed section.

Cited Scripture rules:

- Scripture cards should be tappable.
- Tapping should navigate to the Study route for that verse/chapter.

## 7. Life UI

Life screen structure:

```text
Large app bar: title, Check in (icon and label), the week's dates or the month picker
Weekly bulletin                  focal card
Church ministry hub: Groups, Courses, Serving, Prayer
This week | Events
  This week: New here? card, this week's posts
  Events: the chosen month's events
```

Rules:

- The weekly bulletin is the one focal card. Its empty state is neutral and its text wraps in full.
- The four ministry tiles are equal: neutral surfaces, each with its own coloured icon badge; a locked tile (members only) shows a lock, an unread count shows a badge.
- The New here? card uses a neutral surface; its filled button carries the emphasis.
- On This week the app bar shows the week's dates (for example Dec 21-27), not a label repeating the tab; on Events it shows the month picker.
- Check in has an icon and a label; it falls back to the icon with its tooltip only when the label does not fit (large text, long locales).
- Treat bulletin items as structured cards, not embedded PDFs.
- Keep privacy-aware content clearly marked.
- Prayer content should not appear on public surfaces.
- Giving lives in Mine, not in the Life feed; when it appears it looks serious and quiet, not promotional.

## 8. Mine UI

Mine screen structure:

```text
Default app bar
Guest: Optional sign in card     focal card for a guest
Member: Member profile card
My reading plans
Recent notifications, Giving and annual statements, Preferences, About
Account detail route
```

Rules:

- A guest sees Optional sign in first: the App works without an account, and signing in is offered, not required. Member-only screens elsewhere show the shared member sign-in card (Sign in to view).
- The profile card shows member identity first, then group/fellowship chips when
  available.
- Detailed profile editing belongs on a secondary route with filled input
  fields and the save action outside the content card.
- Donation history and annual statements are secondary flows from Mine, not Life
  feed content.
- Theme mode uses a segmented control for system, light, and dark.
- Font size uses a slider because older church members need easy text scaling.
- Notification settings expose the native permission path: request permission
  when missing, and open system app settings when already granted.
- Language follows the platform app language setting; the app opens native
  settings instead of storing an in-app override.
- Show the active Bible translation clearly because it is derived from the current app locale.

## 9. Shared Components

Shared widgets in `apps/mobile/lib/shared/widgets/`:

```text
SectionHeader
AppButton
AppChip
AppMessageCard
AppErrorState
AppLoadingState
AppSkeletonGroup, AppSkeletonBox
AppBottomSheetScaffold
SecondaryAppBar
Md3ExpressiveEmptyCard and the other md3_expressive/ widgets
```

`AppErrorState` owns the shared icon, message, and retry-action layout. Feature
adapters provide localized copy, choose any domain-specific icon, and retain
ownership of retry behavior.

`AppLoadingState` is the canonical centered progress state for page and panel
loading branches. Inline action progress remains owned by the relevant button
or action component.

`AppMessageCard` owns the standard optional title, secondary body copy, and
optional action layout for informational, empty, and recovery cards. Feature
wrappers retain placement, localized copy, and action behavior.

`AppButton` owns shared button variants, shape, loading, selected state, and
minimum touch height. Use `expanded: true` when an action must fill its available
width instead of wrapping the button in a page-local `SizedBox`.

`AppBottomSheetScaffold` is the canonical keyboard-safe, scrollable frame for
form-style modal sheets. Feature widgets own their fields, validation, business
state, and submission; they should not duplicate SafeArea, keyboard inset, or
standard content-padding code.

Every modal bottom sheet opens with `showAppBottomSheet`. It opens the sheet
on the root navigator, from a tab and from a pushed page alike: the sheet
covers the navigation bar, and its barrier dims the bar and takes its taps,
so the member cannot switch tabs with a sheet open. The sheet is
scroll-controlled, as tall as its content up to the screen, with a drag
handle. `showDragHandle: false` is for a sheet that draws its own header,
`useSafeArea: true` keeps a tall sheet below the status bar, and
`backgroundColor` gives a surface other than the theme's.

The sheet reaches the bottom edge of the screen, under the home indicator and
the keyboard, so its content keeps clear of both: `AppBottomSheetScaffold`
does, and other sheets use a bottom `SafeArea` (or pad their scroll end by
`MediaQuery.paddingOf(context).bottom`) and read the keyboard inset from the
sheet's own `context` while it shows, not once when it opens.

The sheet's `context` is under the root navigator: `Navigator.of(context)`
there pops the sheet. To move on from a sheet, close it first, then push the
next route or show the message: the chapter picker and the reading plan
sheets push the reader from the `context` of the screen that opened them,
and the form sheets close and then show their SnackBar on that screen. A
SnackBar shown while the sheet stays open sits under it, so the sheet shows
the message itself: an error line in the form, or the sheet's own
`ScaffoldMessenger` (the Life post sheet).

Call `showModalBottomSheet` directly only for a sheet the helper cannot
open, and then with `useRootNavigator: true`. Do not call `showBottomSheet`:
a persistent sheet has no barrier and sits in a Scaffold that ends at the
bar. `bun run check:mobile-sheets` fails on either. Dialogs (`showDialog`)
open on the root navigator by default. A notification that opens a tab
closes the sheets and dialogs open over the shell
(`app/app_location_opening.dart`).

Admin Web responsive result lists use `AdminMobileRecord` for the small-screen
interactive row, truncation, trailing status area, and navigation affordance.
Feature components provide record content and retain command ownership.

Use `AdminRefreshAlert` when background refresh fails but canonical content
remains visible. The shared component owns warning presentation and responsive
retry layout; Feature controllers retain query and retry ownership.

Use `AdminRetryAlert` as the presentation primitive when an admin error or
warning needs an explicit retry action. It owns the responsive message and
button layout only; Feature code still decides the alert meaning, visibility,
message, and retry behavior. `AdminDataState` and `AdminRefreshAlert` compose
this primitive for their narrower loading-state and stale-data contracts.

Use `AdminRefreshButton` for the standard primary refresh action in admin page
headers. The component owns the icon and button styling while the page supplies
localized copy, pending/disabled state, and the refresh callback.

Admin Web lists filter through `AdminFilterBar` and `useAdminFilters`
(`apps/admin_web/src/core/ui/`). The composable turns the editable form into
the applied snapshot the query reads: a select applies when chosen, search and
typed fields once typing pauses, and Clear filters restores the defaults. The
bar owns the layout: search first, the other controls beside it, on phones
folded behind one Filters button that counts the filters set, and a Clear
filters text button only while something is set. Features own the form, the
snapshot, the options and the query; group and sermon filters use the shared
name pickers in `core/query/use_admin_name_options.ts`.

`AdminShownCount` says how many rows a list shows ("50 shown", "50 shown ·
more below" when another page can load) and hides on an empty list.
`AdminMetricGrid` shows backend totals as cards, optionally linked; on phones
it is two compact columns without icons.

Public Web standard content sections use `LandingSectionHeading` for eyebrow,
heading hierarchy, optional body copy, and the existing section/gallery style
variants. Hero and compound content layouts keep their own heading structure.

`Md3ExpressiveBentoTabBar` and `Md3ExpressiveBentoTabControllerBar` are the
segmented tab bars (testament, This week | Events, and others). The selected
item uses `secondaryContainer` with a bold label and `Semantics(selected:)`; it
is never the screen's accent fill (§1). A label wraps onto more lines at large
text sizes or in long languages ("Antiguo Testamento") instead of being cut, and
the segments keep one height (§1.3).

`MemberSignInCard` (Sign in to view) and `ContentLoadErrorView` (This content
could not be loaded) name no screen, so they read the same wherever they are
shown.

Shared component rules:

- Generic components go under `shared/widgets/`.
- Feature-specific components go under `features/<feature>/presentation/widgets/`.
- Do not over-configure shared widgets.
- If a component needs many feature-specific options, it probably belongs inside the feature.

## 10. States

Every data-driven screen should support:

```text
loading
success
empty
error
offline
unauthorized
```

Error states:

- Use plain language.
- Offer a retry action when possible.
- Do not show raw exception text.

Empty states:

- Explain what is missing.
- Offer the next useful action.
- Prefer a default that has content (§1 Content first) over an empty state the user must leave.

Refresh failures:

- When a pull to refresh fails and content stays on screen, `AppRefreshIndicator` says so once with a light hint; the content is not replaced by an error.

Offline states:

- Show cached data if available.
- Clearly mark stale or offline content where needed.

## 11. Accessibility

Rules:

- All icon-only buttons need tooltips; less familiar actions get a text label as well (§1).
- Important controls need semantic labels where default semantics are insufficient.
- Text should scale to 2.0 without clipping or overflow; check 1.0, 1.3 and 2.0 and Spanish, the longest locale, for every changed screen.
- Touch targets should be at least 44x44.
- Color should not be the only signal for state.

## 12. Web

The admin Web and the public Web share the colour tokens in `@mbc/ui-tokens`
and follow the App's principles (§1) where they apply: one emphasis per
screen, key information never cut off, no control that cannot work, content
first. Check every changed page at 1440, 1280, 1024 and 390 wide, in light
and dark, in en, es and zh-Hans.

### Admin Web

Church staff use it between other work, often in Chinese, sometimes on a
phone. It should read like a calm worksheet, not a dashboard of decorations.

- **One title.** A page says its name once (its page header: title, one line
  of description, actions). The top bar holds search, tools and the account.
- **One primary action per page header** (filled). Refresh and export are
  secondary (tonal or text). Buttons use sentence case in every language,
  never all capitals.
- **Words, never codes.** Statuses, types, roles, providers and categories show
  their localized label; groups, funds and members show their name; languages
  show their name (简体中文, English); dates and times follow the UI language,
  and a range on one day names the day once ("5月10日 10:00–11:30"). Nothing an
  admin reads is a slug, an id, an enum value or an English fallback in another
  language.
- **One filter bar.** Every list filters the same way through one shared
  component: search and typed fields apply once typing pauses, selects apply
  when chosen, there is no Apply button, and one "Clear filters" action
  appears only while a filter is set. A filter or form field that names a
  group, fund, sermon or person is a picker of names, not an id field; an
  account that cannot read that list sees no picker, or a line saying the
  access is needed. Years are year selects. On a
  phone the search stays and the other filters fold behind one Filters button.
- **Numbers say what they count.** A count is a backend total, captioned
  when it depends on filters ("Succeeded gifts in 2026"). A list says only how
  many rows it shows ("50 shown"); it never tallies loaded rows into status
  cards or charts.
- **Tables fit.** At 1280 wide a table needs no horizontal scroll and no
  column breaks a short value into one character per line; secondary facts go
  on the second line of the first column. Phones show `AdminMobileRecord`
  cards.
- **Create and edit in a drawer.** A page shows its list or record; a create
  form opens from the header's primary action instead of sitting beside the
  list.
- **The dashboard leads with work.** Today's work first (what needs a person
  now), then a few totals; a number does not appear twice, and a zero total is
  not shown.

### Public Web

Visitors, often on a phone, want to know when and where, and how to start.

- **The first screen answers when and where**: the Sunday service time, the
  address with a map link, one primary action (I'm new) and a way to contact
  the church.
- **Each way in appears once.** The same action is not repeated as a button
  row, a tile row and a card section.
- **No action leads nowhere.** A section or action whose content is not set
  (schedule, people, gallery, contact links, service facts) is hidden, never
  shown as a heading over nothing or a link to an empty place.
- **Plain words.** Visitor language, no internal terms (TTS, entrance,
  module names), natural copy in each language rather than translation.
- **Restrained motion and ornament.** The logo appears once; ornaments never
  overlap text; there is no opening animation, and the first screen's fade-in
  takes under a second and blocks nothing (`docs/surfaces/public_web.md` §5).
- **Floating controls never cover text**, at any width: the language button
  scrolls away with the first screen.
- **Even layouts.** Cards in a row have equal heights and no stepped offsets;
  a grid shows as many columns as it has cards; buttons use sentence case.
- **One owner for what shows.** `planLanding` decides which sections and
  buttons remain (`docs/surfaces/public_web.md` §6); components do not each
  decide.

### One source for church facts

The church address, map link, phone and email are entered once, in the
Church profile settings, and both the App's About card and the public site
read them. Public site settings hold copy, images and page links only; a
landing action is a page section or a web page, never a phone number or a
map. The Sunday service time is localized copy ("主日崇拜 10:00", "Sunday
worship 10:00 AM") written per language in the public site's service times,
and only there; the weekly schedule lists the other gatherings. The admin
Settings page shows which facts the public site and the App still lack.
