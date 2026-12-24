#!/usr/bin/env python3
"""Normalize the Reina-Valera 1909 (eBible.org spaRV1909) into the App's ids.

Usage:
    python3 -I packages/bible_content/tools/normalize_rvr1909.py

Reads packages/bible_content/sources/rvr1909/ (the archive, its metadata, the
reviewed KJV alignment table and the Spanish book names) and writes its
normalized/ files. It fails, writing nothing, when the archive or any file in
it does not match its recorded SHA-256, when the alignment table does not fit
the text exactly, or when the result is not the KJV verse grid with every
verse non-empty and free of markup.
"""

from __future__ import annotations

import json
import sys
import zipfile
from pathlib import Path
from typing import Dict, List

TOOLS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOLS_DIR))

from rvr1909_alignment import Verse, align, joined  # noqa: E402
from rvr1909_capitals import lower_chapter_openings  # noqa: E402
from rvr1909_source import (  # noqa: E402
    book_files,
    parse_book,
    verify_archive,
    verify_entries,
)
from verse_grid_checks import (  # noqa: E402
    check_kjv_grid,
    load_kjv_counts,
    load_verse_ids,
)

REPO_ROOT = TOOLS_DIR.parents[2]
SOURCES_DIR = TOOLS_DIR.parent / "sources"
SOURCE_DIR = SOURCES_DIR / "rvr1909"
WEB_DIR = SOURCES_DIR / "web" / "normalized"
VERSION_ID = "rvr1909"


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_outputs(files: Dict[str, str]) -> None:
    out_dir = SOURCE_DIR / "normalized"
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, content in files.items():
        (out_dir / name).write_text(content, encoding="utf-8")


def json_lines(rows: List[dict]) -> str:
    return "".join(
        json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n" for row in rows
    )


def main() -> None:
    metadata = read_json(SOURCE_DIR / "metadata.json")
    archive_path = SOURCE_DIR / metadata["rawArchive"]["path"]
    verify_archive(archive_path, metadata["rawArchive"]["sha256"])

    web_books = read_json(WEB_DIR / "books.json")
    book_order = {book["id"]: index for index, book in enumerate(web_books)}
    names = {book["id"]: book for book in read_json(SOURCE_DIR / metadata["bookNames"])["books"]}
    if list(names) != list(book_order):
        raise ValueError("book_names.json must list the 66 books in canonical order")

    with zipfile.ZipFile(archive_path) as archive:
        files = book_files(archive)
        if sorted(files) != sorted(book["usfmId"] for book in web_books):
            raise ValueError(f"the archive has books {sorted(files)}")
        if len(archive.namelist()) != metadata["rawArchive"]["fileCount"]:
            raise ValueError("the archive does not have the recorded number of files")
        verify_entries(archive, sorted(files.values()) + ["copr.htm"])
        license_copy = SOURCE_DIR / metadata["license"]["localHtml"]
        if archive.read("copr.htm") != license_copy.read_bytes():
            raise ValueError("licenses/copr.htm differs from the archive's copr.htm")
        source = []
        for book in web_books:
            usfm = archive.read(files[book["usfmId"]]).decode("utf-8-sig")
            source.extend(parse_book(usfm, book["id"], files[book["usfmId"]]))

    texts = {verse.id: verse.text for verse in source}
    if len(texts) != len(source):
        raise ValueError("the source has a verse id twice")
    openings = [verse.id for verse in source if verse.verse == 1]
    recased = lower_chapter_openings(texts, openings)

    versification = metadata["versification"]
    table = read_json(SOURCE_DIR / versification["alignment"])
    aligned = align([(verse.id, texts[verse.id]) for verse in source], table, book_order)

    for book in web_books:
        prefix = book["id"] + "."
        before = joined([text for verse_id, text in texts.items() if verse_id.startswith(prefix)])
        after = joined([v.text for verse_id, v in aligned.items() if verse_id.startswith(prefix)])
        if before != after:
            raise ValueError(f"{book['id']}: the alignment changed the text of the book")

    differences = table["differencesFromWeb"]
    problems = check_kjv_grid(
        [(verse_id, verse.text) for verse_id, verse in aligned.items()],
        load_kjv_counts(SOURCE_DIR / versification["kjvVerseCounts"]),
        load_verse_ids(WEB_DIR / "verses.jsonl"),
        differences["onlyInWeb"],
        differences["onlyInRvr1909"],
    )
    if problems:
        raise ValueError("rvr1909 fails its structural checks:\n- " + "\n- ".join(problems))

    write_outputs(build_outputs(metadata, web_books, names, files, aligned, recased, table))
    print(
        f"[OK] rvr1909: {len(web_books)} books, {len(aligned)} verses; "
        f"{len(table['groups'])} alignment groups, {len(recased)} chapter openings recased"
    )


def build_outputs(
    metadata: dict,
    web_books: List[dict],
    names: Dict[str, dict],
    files: Dict[str, str],
    aligned: Dict[str, Verse],
    recased: Dict[str, tuple],
    table: dict,
) -> Dict[str, str]:
    """The normalized files, in the format of the other packs' sources."""
    books, chapters, verses = [], [], []
    for book in web_books:
        book_id, source_file = book["id"], files[book["usfmId"]]
        verse_counts: Dict[int, int] = {}
        for verse_id, verse in aligned.items():
            if not verse_id.startswith(book_id + "."):
                continue
            _, chapter, number = verse_id.split(".")
            verse_counts[int(chapter)] = verse_counts.get(int(chapter), 0) + 1
            row = {
                "id": verse_id,
                "versionId": VERSION_ID,
                "bookId": book_id,
                "chapterId": f"{book_id}.{chapter}",
                "chapter": int(chapter),
                "verse": int(number),
                "text": verse.text,
                "isEmpty": False,
                "sourceFile": source_file,
            }
            if verse.sources != (verse_id,) or verse.partial:
                row["sourceVerseIds"] = list(verse.sources)
            if verse.partial:
                row["isPartOfSourceVerse"] = True
            verses.append(row)
        for chapter, count in verse_counts.items():
            chapters.append(
                {
                    "id": f"{book_id}.{chapter}",
                    "versionId": VERSION_ID,
                    "bookId": book_id,
                    "chapter": chapter,
                    "verseCount": count,
                    "canonicalOrder": book["canonicalOrder"],
                    "sourceFile": source_file,
                }
            )
        books.append(
            {
                "id": book_id,
                "versionId": VERSION_ID,
                "usfmId": book["usfmId"],
                "osisId": book["osisId"],
                "testament": book["testament"],
                "category": book["category"],
                "canonicalOrder": book["canonicalOrder"],
                "nameEn": book["nameEn"],
                "nameLocal": names[book_id]["name"],
                "abbrEn": book["abbrEn"],
                "abbrLocal": names[book_id]["abbreviation"],
                "chapterCount": len(verse_counts),
                "sourceFile": source_file,
            }
        )
    index = {
        "versionId": VERSION_ID,
        "sourceId": metadata["sourceId"],
        "sourceArchive": str(
            (SOURCE_DIR / metadata["rawArchive"]["path"]).relative_to(REPO_ROOT)
        ),
        "sourceArchiveSha256": metadata["rawArchive"]["sha256"],
        "bookCount": len(books),
        "chapterCount": len(chapters),
        "verseCount": len(verses),
        "emptyVerseCount": 0,
        "remappedVerseCount": sum(1 for row in verses if "sourceVerseIds" in row),
        "alignmentGroupCount": len(table["groups"]),
        "recasedChapterOpenings": len(recased),
        "idPattern": {"bookId": "rom", "chapterId": "rom.8", "verseId": "rom.8.28"},
        "outputs": {
            "books": "books.json",
            "chapters": "chapters.jsonl",
            "verses": "verses.jsonl",
        },
    }
    return {
        "books.json": json.dumps(books, ensure_ascii=False, indent=2) + "\n",
        "chapters.jsonl": json_lines(chapters),
        "verses.jsonl": json_lines(verses),
        "index.json": json.dumps(index, ensure_ascii=False, indent=2) + "\n",
    }


if __name__ == "__main__":
    main()
