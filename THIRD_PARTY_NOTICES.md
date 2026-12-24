# Third-Party Notices

This file summarizes repository-bundled resources. Package-manager dependencies
retain the licenses declared by their respective authors and registries.

## Bible Text

The repository includes normalized and source copies of these texts obtained
from eBible.org:

- World English Bible, source ID `engwebp`, Public Domain. `World English Bible`
  is a trademark of eBible.org; modified text must not be represented as the
  World English Bible.
- Chinese Union Version, Simplified, source ID `cmn-cu89s`, Public Domain.
- Chinese Union Version, Traditional, source ID `cmn-cu89t`, Public Domain.
- Santa Biblia, Reina-Valera 1909, source ID `spaRV1909`, Public Domain. The
  App's copy is moved onto KJV verse ids and the printed all-capital chapter
  openings are set in ordinary case; no word is changed.
- Westminster Leningrad Codex (Hebrew Old Testament), source ID `hebwlc`,
  from the Westminster Hebrew Institute, Philadelphia, Public Domain.

Source URLs, archive hashes, dates, normalization outputs, and preserved
copyright pages are recorded under `packages/bible_content/sources/<version>/`.
Those source-specific notices govern the Bible text independently of the
Apache-2.0 software license.

## Material Design Icons

The Web applications depend on `@mdi/font`. Icons remain subject to the license
distributed with that package.

## Inter

The Web applications depend on `@fontsource-variable/inter`, which bundles the
Inter typeface by The Inter Project Authors (https://github.com/rsms/inter)
under the SIL Open Font License 1.1. The font files and their license ship in
the Web builds unchanged.

## Contributor Responsibility

Do not add sermon recordings, photographs, fonts, PDFs, transcripts, artwork,
or other third-party content without documenting a redistribution-compatible
license or written authorization here and alongside the source metadata.
