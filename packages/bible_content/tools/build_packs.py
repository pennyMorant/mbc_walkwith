#!/usr/bin/env python3
"""Compile normalized Bible sources into read-only SQLite .db.gz content packs.

Usage:
    python3 -I packages/bible_content/tools/build_packs.py [--pack PACK_ID ...]

With --pack, only the named packs are built; the manifest keeps the entries of
the other packs as they are.

Outputs:
    apps/mobile/assets/bible_packs/<pack_id>.db.gz
    apps/mobile/assets/bible_packs/manifest.json
"""

from __future__ import annotations

import argparse
import datetime as dt
import gzip
import hashlib
import json
import os
import re
import sqlite3
import sys
import tempfile
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))

from verse_grid_checks import check_kjv_grid, load_kjv_counts, load_verse_ids  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parents[3]
SOURCES_DIR = REPO_ROOT / "packages" / "bible_content" / "sources"
LEGACY_ASSETS_DIR = REPO_ROOT / "apps" / "mobile" / "assets" / "bible"
OUTPUT_DIR = REPO_ROOT / "apps" / "mobile" / "assets" / "bible_packs"

PACK_VERSION = "2026.12.1"

STANDARD_CAPABILITIES = {
    "read": True,
    "search": True,
    "annotate": True,
    "reading_plan": True,
    "reference_only": False,
}

REFERENCE_ONLY_CAPABILITIES = {
    "read": True,
    "search": True,
    "annotate": False,
    "reading_plan": False,
    "reference_only": True,
}

PACK_CONFIGS: list[dict[str, Any]] = [
    {
        "pack_id": "cuvs",
        "kind": "bible_text",
        "locale": "zh-Hans",
        "name": "新标点和合本",
        "abbreviation": "和合本",
        "text_direction": "ltr",
        "scope": "full",
        "versification": "protestant",
        "capabilities": STANDARD_CAPABILITIES,
        "use_fts5": False,
        "copyright": "Public Domain",
        "source_url": "https://ebible.org/cmn-cu89s/",
    },
    {
        "pack_id": "cuvt",
        "kind": "bible_text",
        "locale": "zh-Hant",
        "name": "新標點和合本",
        "abbreviation": "和合本",
        "text_direction": "ltr",
        "scope": "full",
        "versification": "protestant",
        "capabilities": STANDARD_CAPABILITIES,
        "use_fts5": False,
        "copyright": "Public Domain",
        "source_url": "https://ebible.org/cmn-cu89t/",
    },
    {
        "pack_id": "web",
        "kind": "bible_text",
        "locale": "en",
        "name": "World English Bible",
        "abbreviation": "WEB",
        "text_direction": "ltr",
        "scope": "full",
        "versification": "protestant",
        "capabilities": STANDARD_CAPABILITIES,
        "use_fts5": True,
        "copyright": "Public Domain",
        "source_url": "https://ebible.org/eng-web/",
    },
    {
        "pack_id": "rvr1909",
        "kind": "bible_text",
        "locale": "es",
        "name": "Reina-Valera 1909",
        "abbreviation": "RVR1909",
        "text_direction": "ltr",
        "scope": "full",
        "versification": "protestant",
        "capabilities": STANDARD_CAPABILITIES,
        "use_fts5": True,
        "copyright": "Public Domain",
        "source_url": "https://ebible.org/spaRV1909/copyright.htm",
        # The pack must have exactly the KJV verse ids (see
        # sources/rvr1909/versification/); the build fails otherwise.
        "kjv_verse_grid": {
            "counts": "rvr1909/versification/kjv_verse_counts.json",
            "alignment": "rvr1909/versification/kjv_alignment.json",
        },
    },
    # Optional original-language reference-only packs (compiled when sources exist):
    {
        "pack_id": "hebwlc",
        "kind": "bible_text",
        "locale": "hbo",
        "name": "Westminster Leningrad Codex (Hebrew OT)",
        "abbreviation": "WLC",
        "text_direction": "rtl",
        "scope": "ot",
        "versification": "hebrew_wlc",
        "capabilities": REFERENCE_ONLY_CAPABILITIES,
        "use_fts5": False,
        "copyright": "Public Domain",
        "source_url": "https://ebible.org/details.php?id=hebwlc",
    },
]

CJK_CHAR_CLASS = r"[\u3000-\u303F\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]"
RE_MERGED_PREFIX = re.compile(r"^-\d+(?:\s+|(?=\S))")
RE_SPACE_BEFORE_CJK = re.compile(rf"\s+(?={CJK_CHAR_CLASS})")
RE_SPACE_AFTER_CJK = re.compile(rf"(?<={CJK_CHAR_CLASS})\s+")
RE_MULTI_SPACE = re.compile(r"[ \t]{2,}")
RE_HAS_CJK = re.compile(CJK_CHAR_CLASS)


def clean_verse_text(text: str, locale: str) -> str:
    if not text:
        return ""
    cleaned = text.strip()
    cleaned = RE_MERGED_PREFIX.sub("", cleaned).strip()
    if locale.startswith("zh"):
        # Strip all anomalous USFM tag-split spaces, including the traditional space before 「神」.
        cleaned = RE_SPACE_BEFORE_CJK.sub("", cleaned)
        cleaned = RE_SPACE_AFTER_CJK.sub("", cleaned)
    cleaned = RE_MULTI_SPACE.sub(" ", cleaned)
    return cleaned.strip()


def resolve_source_dir(pack_id: str) -> Path | None:
    candidates = [
        SOURCES_DIR / pack_id / "normalized",
        LEGACY_ASSETS_DIR / pack_id,
    ]
    for candidate in candidates:
        if (candidate / "books.json").exists() and (candidate / "verses.jsonl").exists():
            return candidate
    return None


def normalize_book_row(raw: dict[str, Any], config: dict[str, Any]) -> tuple[Any, ...]:
    locale = config["locale"]
    is_zh = locale.startswith("zh")

    name_en = (raw.get("nameEn") or raw.get("titleEn") or raw["id"]).strip()
    if is_zh:
        name_local = (raw.get("nameLocal") or raw.get("nameZh") or name_en).strip()
    else:
        name_local = (raw.get("nameLocal") or name_en).strip()

    abbr_en = (raw.get("abbrEn") or raw.get("osisId") or name_en[:4]).strip()
    if RE_HAS_CJK.search(abbr_en):
        abbr_en = (raw.get("osisId") or raw.get("usfmId") or abbr_en).strip()

    if is_zh:
        abbr_local = (raw.get("abbrZh") or raw.get("abbrLocal") or name_local[:1]).strip()
    else:
        abbr_local = (raw.get("abbrLocal") or abbr_en).strip()

    return (
        raw["id"],
        raw.get("testament", "old"),
        raw.get("category", "law"),
        name_local,
        name_en,
        abbr_local,
        abbr_en,
        int(raw["chapterCount"]),
        int(raw.get("canonicalOrder") or raw.get("sortOrder") or 0),
        raw.get("textDirection") or config["text_direction"],
    )


def check_verse_grid(config: dict[str, Any], verse_rows: list[tuple[Any, ...]]) -> None:
    """Fails the build when a pack that must use the KJV verse ids does not."""
    grid = config.get("kjv_verse_grid")
    if grid is None:
        return
    table = json.loads((SOURCES_DIR / grid["alignment"]).read_text(encoding="utf-8"))
    differences = table["differencesFromWeb"]
    problems = check_kjv_grid(
        [(row[0], row[4]) for row in verse_rows],
        load_kjv_counts(SOURCES_DIR / grid["counts"]),
        load_verse_ids(SOURCES_DIR / "web" / "normalized" / "verses.jsonl"),
        differences["onlyInWeb"],
        differences["onlyInRvr1909"],
    )
    if problems:
        raise SystemExit(
            f"[FAIL] {config['pack_id']}: " + "; ".join(problems)
        )


def build_pack(config: dict[str, Any], source_dir: Path, built_at: str) -> dict[str, Any]:
    pack_id = config["pack_id"]
    locale = config["locale"]
    use_fts5 = bool(config.get("use_fts5", False))

    books_raw = json.loads((source_dir / "books.json").read_text(encoding="utf-8"))
    book_rows = [normalize_book_row(book, config) for book in books_raw]

    verse_rows: list[tuple[Any, ...]] = []
    with (source_dir / "verses.jsonl").open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            item = json.loads(line)
            cleaned_text = clean_verse_text(item.get("text", ""), locale)
            spans = item.get("spans")
            spans_json = json.dumps(spans, ensure_ascii=False) if spans else None
            verse_rows.append(
                (
                    item["id"],
                    item["bookId"],
                    int(item["chapter"]),
                    int(item["verse"]),
                    cleaned_text,
                    spans_json,
                )
            )
    check_verse_grid(config, verse_rows)

    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp:
        tmp_db_path = Path(tmp.name)

    try:
        conn = sqlite3.connect(str(tmp_db_path))
        try:
            conn.execute("PRAGMA page_size = 4096;")
            conn.execute("PRAGMA journal_mode = OFF;")
            conn.execute("PRAGMA synchronous = OFF;")
            conn.executescript(
                """
                CREATE TABLE meta (
                    key TEXT PRIMARY KEY NOT NULL,
                    value TEXT NOT NULL
                );
                CREATE TABLE books (
                    id TEXT PRIMARY KEY NOT NULL,
                    testament TEXT NOT NULL,
                    category TEXT NOT NULL,
                    name_local TEXT NOT NULL,
                    name_en TEXT NOT NULL,
                    abbr_local TEXT NOT NULL,
                    abbr_en TEXT NOT NULL,
                    chapter_count INTEGER NOT NULL,
                    sort_order INTEGER NOT NULL,
                    text_direction TEXT NOT NULL DEFAULT 'ltr'
                );
                CREATE TABLE verses (
                    id TEXT PRIMARY KEY NOT NULL,
                    book_id TEXT NOT NULL,
                    chapter INTEGER NOT NULL,
                    verse INTEGER NOT NULL,
                    text TEXT NOT NULL,
                    spans_json TEXT
                );
                CREATE INDEX idx_verses_book_chapter
                    ON verses(book_id, chapter, verse);
                """
            )

            meta_rows = [
                ("schema_version", "1"),
                ("pack_id", pack_id),
                ("kind", config["kind"]),
                ("version", PACK_VERSION),
                ("locale", locale),
                ("name", config["name"]),
                ("abbreviation", config["abbreviation"]),
                ("text_direction", config["text_direction"]),
                ("scope", config["scope"]),
                ("versification", config["versification"]),
                ("capabilities", json.dumps(config["capabilities"], ensure_ascii=False)),
                ("has_fts5", "1" if use_fts5 else "0"),
                ("copyright", config["copyright"]),
                ("source_url", config["source_url"]),
                ("built_at", built_at),
            ]
            conn.executemany("INSERT INTO meta(key, value) VALUES (?, ?)", meta_rows)
            conn.executemany(
                """
                INSERT INTO books(
                    id, testament, category, name_local, name_en,
                    abbr_local, abbr_en, chapter_count, sort_order, text_direction
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                book_rows,
            )
            conn.executemany(
                """
                INSERT INTO verses(id, book_id, chapter, verse, text, spans_json)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                verse_rows,
            )
            if use_fts5:
                conn.executescript(
                    """
                    CREATE VIRTUAL TABLE verses_fts USING fts5(
                        text,
                        content = 'verses',
                        content_rowid = 'rowid',
                        tokenize = 'unicode61'
                    );
                    INSERT INTO verses_fts(verses_fts) VALUES('rebuild');
                    """
                )
            conn.commit()
            conn.execute("ANALYZE;")
            conn.execute("VACUUM;")
            conn.commit()
        finally:
            conn.close()

        raw_bytes = tmp_db_path.read_bytes()
        gz_bytes = gzip.compress(raw_bytes, compresslevel=9, mtime=0)
        sha256 = hashlib.sha256(gz_bytes).hexdigest()

        OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
        out_path = OUTPUT_DIR / f"{pack_id}.db.gz"
        out_path.write_bytes(gz_bytes)

        print(
            f"[OK] {pack_id}: {len(book_rows)} books, {len(verse_rows)} verses | "
            f"raw={len(raw_bytes) / 1024 / 1024:.2f} MB -> gz={len(gz_bytes) / 1024 / 1024:.2f} MB"
        )

        return {
            "pack_id": pack_id,
            "kind": config["kind"],
            "version": PACK_VERSION,
            "locale": locale,
            "name": config["name"],
            "abbreviation": config["abbreviation"],
            "text_direction": config["text_direction"],
            "scope": config["scope"],
            "versification": config["versification"],
            "capabilities": config["capabilities"],
            "bundled_asset": f"assets/bible_packs/{pack_id}.db.gz",
            "sha256": sha256,
            "compressed_bytes": len(gz_bytes),
            "copyright": config["copyright"],
            "source_url": config["source_url"],
        }
    finally:
        if tmp_db_path.exists():
            os.unlink(tmp_db_path)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--pack",
        action="append",
        choices=[config["pack_id"] for config in PACK_CONFIGS],
        help="build only this pack (repeatable); the others keep their manifest entry",
    )
    selected = set(parser.parse_args().pack or [])
    built_at = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    manifest_path = OUTPUT_DIR / "manifest.json"
    existing: dict[str, dict[str, Any]] = {}
    if selected and manifest_path.exists():
        previous = json.loads(manifest_path.read_text(encoding="utf-8"))
        existing = {pack["pack_id"]: pack for pack in previous["packs"]}
    manifest_packs: list[dict[str, Any]] = []

    for config in PACK_CONFIGS:
        pack_id = config["pack_id"]
        if selected and pack_id not in selected:
            if pack_id in existing:
                manifest_packs.append(existing[pack_id])
            continue
        source_dir = resolve_source_dir(pack_id)
        if source_dir is None:
            print(f"[SKIP] {pack_id}: source files not found in sources/{pack_id}/normalized/")
            continue
        manifest_packs.append(build_pack(config, source_dir, built_at))

    manifest = {
        "schema_version": 1,
        "generated_at": built_at,
        "packs": manifest_packs,
    }
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"[OK] Wrote {manifest_path} ({len(manifest_packs)} packs)")


if __name__ == "__main__":
    main()
