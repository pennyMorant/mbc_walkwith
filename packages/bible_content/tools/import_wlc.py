#!/usr/bin/env python3
"""Download and normalize the Public Domain Westminster Leningrad Codex (hebwlc) USFM pack.

Usage:
    python3 packages/bible_content/tools/import_wlc.py [--force]

Outputs:
    packages/bible_content/sources/hebwlc/normalized/books.json
    packages/bible_content/sources/hebwlc/normalized/verses.jsonl
"""

from __future__ import annotations

import argparse
import json
import re
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
SOURCES_DIR = REPO_ROOT / "packages" / "bible_content" / "sources"
WEB_BOOKS_PATH = SOURCES_DIR / "web" / "normalized" / "books.json"
WLC_RAW_DIR = SOURCES_DIR / "hebwlc" / "raw"
WLC_NORM_DIR = SOURCES_DIR / "hebwlc" / "normalized"
WLC_DETAILS_URL = "https://www.ebible.org/Scriptures/details.php?id=hebwlc"
WLC_ZIP_PATH = WLC_RAW_DIR / "hebwlc_usfm.zip"

RE_FOOTNOTE = re.compile(r"\\f\b.*?\\f\*", re.DOTALL)
RE_ENDNOTE = re.compile(r"\\fe\b.*?\\fe\*", re.DOTALL)
RE_XREF = re.compile(r"\\x\b.*?\\x\*", re.DOTALL)
# USFM 3.0 word attributes: \w surface|lemma="..." \w* -> surface
RE_WORD_ATTR = re.compile(r"(\\\+?w\s+[^\\|]+)\|[^\\]*?(?=\\\+?w\*)")
# Any remaining USFM opening/closing marker (e.g. \w, \w*, \+wj, \nd, \nd*, \qs, \q1)
RE_USFM_TAG = re.compile(r"\\\+?[a-zA-Z]+[0-9]*\*?")
RE_MULTI_SPACE = re.compile(r"\s+")
RE_VERSE_SPLIT = re.compile(r"\\v\s+(\d+)(?:-\d+)?\s+")

NON_VERSE_LINE_PREFIXES = (
    "\\id",
    "\\ide",
    "\\usfm",
    "\\h",
    "\\toc",
    "\\mt",
    "\\mte",
    "\\ms",
    "\\mr",
    "\\s",
    "\\r",
    "\\cl",
    "\\rem",
    "\\sts",
    "\\ip",
    "\\is",
    "\\imt",
    "\\iot",
    "\\io",
)


def resolve_usfm_zip_url() -> str:
    req = urllib.request.Request(
        WLC_DETAILS_URL,
        headers={"User-Agent": "mbc-walkwith-bible-pack-builder/1.0"},
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        html = resp.read().decode("utf-8", errors="replace")
    match = re.search(r'href=["\']([^"\']*hebwlc_usfm\.zip)["\']', html, re.IGNORECASE)
    if match:
        return urllib.parse.urljoin(WLC_DETAILS_URL, match.group(1))
    return urllib.parse.urljoin(WLC_DETAILS_URL, "hebwlc_usfm.zip")


def download_zip(force: bool = False) -> Path:
    WLC_RAW_DIR.mkdir(parents=True, exist_ok=True)
    if WLC_ZIP_PATH.exists() and not force and WLC_ZIP_PATH.stat().st_size > 100_000:
        print(f"[CACHE] Using existing {WLC_ZIP_PATH}")
        return WLC_ZIP_PATH
    zip_url = resolve_usfm_zip_url()
    print(f"[DOWNLOAD] Fetching {zip_url} ...")
    req = urllib.request.Request(
        zip_url,
        headers={"User-Agent": "mbc-walkwith-bible-pack-builder/1.0"},
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = resp.read()
    tmp_path = WLC_ZIP_PATH.with_suffix(".zip.part")
    tmp_path.write_bytes(data)
    tmp_path.replace(WLC_ZIP_PATH)
    print(f"[OK] Saved {WLC_ZIP_PATH} ({len(data) / 1024 / 1024:.2f} MB)")
    return WLC_ZIP_PATH


def clean_usfm_fragment(raw: str) -> str:
    text = RE_FOOTNOTE.sub(" ", raw)
    text = RE_ENDNOTE.sub(" ", text)
    text = RE_XREF.sub(" ", text)
    text = RE_WORD_ATTR.sub(r"\1", text)
    # Strip any orphan |attribute fragments if attributes spanned lines
    text = re.sub(r"\|[^\s\\]+", "", text)
    text = RE_USFM_TAG.sub(" ", text)
    # Remove any stray slash/star artifacts
    text = text.replace("\\", " ").replace("*", "")
    text = RE_MULTI_SPACE.sub(" ", text).strip()
    return text


def is_non_verse_marker(line: str) -> bool:
    if not line.startswith("\\"):
        return False
    token = line.split(None, 1)[0]
    for prefix in NON_VERSE_LINE_PREFIXES:
        if token == prefix or (
            token.startswith(prefix)
            and len(token) > len(prefix)
            and token[len(prefix) :].isdigit()
        ):
            return True
    return False


def parse_usfm_book(
    usfm_text: str,
    book_meta: dict[str, Any],
    source_filename: str,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    book_id = book_meta["id"]
    hebrew_name: str | None = None
    current_chapter = 0
    current_verse = 0
    verse_buffers: dict[tuple[int, int], list[str]] = {}

    for raw_line in usfm_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue

        if line.startswith("\\h "):
            candidate = clean_usfm_fragment(line[3:])
            if candidate and not hebrew_name:
                hebrew_name = candidate
            continue
        if line.startswith("\\mt1 ") or line.startswith("\\mt "):
            candidate = clean_usfm_fragment(line.split(None, 1)[1])
            if candidate and not hebrew_name:
                hebrew_name = candidate
            continue

        if line.startswith("\\c "):
            parts = line.split()
            if len(parts) >= 2 and parts[1].isdigit():
                current_chapter = int(parts[1])
                current_verse = 0
            continue

        if is_non_verse_marker(line):
            continue

        if current_chapter <= 0:
            continue

        matches = list(RE_VERSE_SPLIT.finditer(line))
        if not matches:
            if current_verse > 0:
                verse_buffers.setdefault((current_chapter, current_verse), []).append(
                    line
                )
            continue

        prefix = line[: matches[0].start()].strip()
        if prefix and current_verse > 0:
            verse_buffers.setdefault((current_chapter, current_verse), []).append(
                prefix
            )

        for idx, match in enumerate(matches):
            verse_num = int(match.group(1))
            start = match.end()
            end = matches[idx + 1].start() if idx + 1 < len(matches) else len(line)
            body = line[start:end].strip()
            current_verse = verse_num
            verse_buffers.setdefault((current_chapter, current_verse), []).append(body)

    verses: list[dict[str, Any]] = []
    chapters_seen: set[int] = set()
    for (chapter, verse_num) in sorted(verse_buffers.keys()):
        raw_joined = " ".join(verse_buffers[(chapter, verse_num)])
        cleaned = clean_usfm_fragment(raw_joined)
        if not cleaned:
            continue
        chapters_seen.add(chapter)
        verses.append(
            {
                "id": f"{book_id}.{chapter}.{verse_num}",
                "versionId": "hebwlc",
                "bookId": book_id,
                "chapterId": f"{book_id}.{chapter}",
                "chapter": chapter,
                "verse": verse_num,
                "text": cleaned,
                "isEmpty": False,
                "sourceFile": source_filename,
            }
        )

    local_name = hebrew_name or book_meta["nameEn"]
    book_out = {
        "id": book_id,
        "versionId": "hebwlc",
        "usfmId": book_meta["usfmId"],
        "osisId": book_meta["osisId"],
        "testament": "old",
        "category": book_meta["category"],
        "canonicalOrder": book_meta["canonicalOrder"],
        "nameEn": book_meta["nameEn"],
        "nameZh": book_meta.get("nameZh", book_meta["nameEn"]),
        "nameLocal": local_name,
        "abbrEn": book_meta["abbrEn"],
        "abbrZh": book_meta.get("abbrZh", book_meta["abbrEn"]),
        "abbrLocal": local_name,
        "chapterCount": max(chapters_seen) if chapters_seen else book_meta["chapterCount"],
        "textDirection": "rtl",
        "sourceFile": source_filename,
    }
    return book_out, verses


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="Re-download source zip")
    args = parser.parse_args()

    zip_path = download_zip(force=args.force)
    web_books = json.loads(WEB_BOOKS_PATH.read_text(encoding="utf-8"))
    ot_by_usfm = {
        b["usfmId"].upper(): b for b in web_books if b.get("testament") == "old"
    }

    parsed_books: dict[str, dict[str, Any]] = {}
    parsed_verses_by_book: dict[str, list[dict[str, Any]]] = {}

    with zipfile.ZipFile(zip_path, "r") as zf:
        usfm_names = sorted(
            name for name in zf.namelist() if name.lower().endswith(".usfm")
        )
        for name in usfm_names:
            text = zf.read(name).decode("utf-8-sig", errors="replace")
            usfm_id: str | None = None
            for line in text.splitlines()[:10]:
                if line.startswith("\\id "):
                    parts = line.split()
                    if len(parts) >= 2:
                        usfm_id = parts[1].strip().upper()
                    break
            if not usfm_id or usfm_id not in ot_by_usfm:
                continue
            book_meta = ot_by_usfm[usfm_id]
            book_out, verses = parse_usfm_book(text, book_meta, Path(name).name)
            parsed_books[book_out["id"]] = book_out
            parsed_verses_by_book[book_out["id"]] = verses

    missing = [b["id"] for b in ot_by_usfm.values() if b["id"] not in parsed_books]
    if missing:
        raise RuntimeError(f"Missing OT books in WLC zip: {missing}")

    ordered_books = sorted(
        parsed_books.values(), key=lambda item: int(item["canonicalOrder"])
    )
    WLC_NORM_DIR.mkdir(parents=True, exist_ok=True)
    books_path = WLC_NORM_DIR / "books.json"
    verses_path = WLC_NORM_DIR / "verses.jsonl"

    books_path.write_text(
        json.dumps(ordered_books, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    total_verses = 0
    leaked_markers = 0
    with verses_path.open("w", encoding="utf-8") as fh:
        for book in ordered_books:
            for verse in parsed_verses_by_book[book["id"]]:
                if "\\" in verse["text"] or "|" in verse["text"]:
                    leaked_markers += 1
                fh.write(json.dumps(verse, ensure_ascii=False) + "\n")
                total_verses += 1

    print(
        f"[OK] Normalized WLC: {len(ordered_books)} OT books, {total_verses} verses "
        f"(leaked_markers={leaked_markers})"
    )
    if leaked_markers > 0:
        raise RuntimeError(f"Detected {leaked_markers} verses with leaked USFM markers!")


if __name__ == "__main__":
    main()
