# Bible Content

This package stores source Bible content and normalized artifacts shared by the
mobile app, backend, and other first-party clients.

## Layout

```text
packages/bible_content/
  sources/
    web/
      metadata.json
      raw/
        engwebp_usfm.zip
      licenses/
        copyright.html
        license.md
      normalized/
        book_mappings.json
        books.json
        chapters.jsonl
        index.json
        verses.jsonl
    cuvs/
      metadata.json
      raw/
      licenses/
      normalized/
    cuvt/
      metadata.json
      raw/
      licenses/
      normalized/
    rvr1909/
      metadata.json
      book_names.json
      raw/
        spaRV1909_usfm.zip
      licenses/
        copr.htm
        license.md
      versification/
        kjv_alignment.json
        kjv_verse_counts.json
      normalized/
        books.json
        chapters.jsonl
        index.json
        verses.jsonl
    hebwlc/
      metadata.json
      raw/
      licenses/
      normalized/
  tools/
    normalize_web_usfm.dart
    normalize_rvr1909.py
    rvr1909_source.py
    rvr1909_capitals.py
    rvr1909_alignment.py
    verse_grid_checks.py
    import_wlc.py
    build_packs.py
```

## Source Rules

- Keep original downloaded files under `sources/<version>/raw/`.
- Keep copyright and license material under `sources/<version>/licenses/`.
- Generated normalized files belong under `sources/<version>/normalized/`.
- Do not edit Bible source text manually.
- If a source text is corrected or updated, record the new source URL, date, and checksum in `metadata.json`.

## Current Sources

```text
versionId: web
sourceId: engwebp
name: World English Bible
language: en
bookSet: 66-book protocanon
format: USFM
license: Public Domain

versionId: cuvs
sourceId: cmn-cu89s
name: Chinese Union Version, Simplified
language: zh-Hans
bookSet: 66-book protocanon
format: USFM
license: Public Domain

versionId: cuvt
sourceId: cmn-cu89t
name: Chinese Union Version, Traditional
language: zh-Hant
bookSet: 66-book protocanon
format: USFM
license: Public Domain

versionId: rvr1909
sourceId: spaRV1909
name: Reina-Valera 1909
language: es
bookSet: 66-book protocanon
format: USFM
license: Public Domain
```

The "World English Bible" name is a trademark of eBible.org. If the text is changed, the changed text must not be called World English Bible.

## Normalized Mapping

Run the normalizer from the repository root:

```bash
dart packages/bible_content/tools/normalize_web_usfm.dart
```

The generated IDs are stable and should be used by the mobile app, backend, sermons, AI explanation records, bookmarks, highlights, and reading progress.

```text
versionId: web | cuvs | cuvt
bookId: rom
chapterId: rom.8
verseId: rom.8.28
```

Generated outputs:

```text
normalized/index.json
  Summary counts and output names.

normalized/books.json
  One object per Bible book. Includes `bookId`, `usfmId`, `osisId`, testament,
  category, canonical order, localized names, abbreviations, and chapter count.

normalized/book_mappings.json
  Alias table for resolving names such as `Romans`, `Rom`, `ROM`, `罗马书`,
  and canonical order values to the stable `bookId`.

normalized/chapters.jsonl
  One JSON object per chapter. `id` is `<bookId>.<chapter>`.

normalized/verses.jsonl
  One JSON object per source verse marker. `id` is
  `<bookId>.<chapter>.<verse>`.
```

Current normalization counts:

```text
web:
  books: 66
  chapters: 1189
  source verse markers: 31103
  empty verse markers: 5

cuvs:
  books: 66
  chapters: 1189
  source verse markers: 31021

cuvt:
  books: 66
  chapters: 1189
  source verse markers: 31021
```

The source includes five empty verse markers:

```text
luk.17.36
act.8.37
act.15.34
act.24.7
rom.16.25
```

These are preserved with `isEmpty: true` and `text: ""` so cross-reference and verse-number mapping remains stable.

## Reina-Valera 1909

The eBible.org text keeps the verse divisions of the 1909 printing. In 14
places they differ from the KJV divisions the App's verse ids follow, and 18
of its verse markers are blank because the words sit under a neighbouring
number. Run the normalizer from the repository root:

```bash
python3 -I packages/bible_content/tools/normalize_rvr1909.py
```

It checks the archive's SHA-256 (recorded in `metadata.json`) and each file
against the archive's signed `signature.txt.asc`, strips the USFM markup and
Strong's numbers, sets each chapter's printed all-capital opening in
ordinary case ("EN el principio" -> "En el principio"; capitals elsewhere
are the translators' and stay), and applies
`versification/kjv_alignment.json`. That table lists, per group, the blank
source slots, merges, moves and splits; a split names the words the new
verse starts with, and each such anchor must occur exactly once. It was
reviewed against the KJV verse by verse (the source's Strong's numbers
compared with the KJV's) and against the Wikisource transcription of the
1909 text, which numbers it by the KJV.

The normalizer writes nothing unless every group and every book keeps its
text and the result has the KJV's verse ids, chapter by chapter
(`versification/kjv_verse_counts.json`, 31,102), none empty and none with
markup. `build_packs.py` runs the same checks before it writes the pack.
Moved verses keep their source numbers in `sourceVerseIds`; the parts of a
split verse also have `isPartOfSourceVerse: true`.

Kept from the source on purpose:

- Romans: the closing doxology is `rom.16.25-27`, as in the KJV; `web` has
  it as `rom.14.24-26`. These five ids are the only difference from `web`.
- The 1909 spelling and accents (`fué`, `á`, `Ezechîas`), and the
  subscriptions at the end of the epistles.
- Psalm titles at the start of verse 1, and the 1909 divisions of
  `1ch.1.30-32` and `1ki.18.33-34`, which have the KJV's verse count.

Book names and abbreviations come from `book_names.json`: the source has no
abbreviations and calls two gospels "San Mateo" and "San Lucas".

`rvr1909` counts: 66 books, 1189 chapters, 31102 verses, none empty, 212 of
them from moved or split source verses.

## Building packs

```bash
python3 -I packages/bible_content/tools/build_packs.py              # every pack
python3 -I packages/bible_content/tools/build_packs.py --pack rvr1909
```

Building every pack writes a new `built_at` into each, so all assets change;
`--pack` rebuilds only the named packs and keeps the other manifest entries.
