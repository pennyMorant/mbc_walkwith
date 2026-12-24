"""Structural checks of a Bible text that must use the App's KJV verse ids.

Both the rvr1909 normalizer and the pack build run them, so neither a source
update nor a hand edit of the normalized files can ship a text with missing,
extra, empty or duplicate verses or leftover USFM markup.
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Dict, Iterable, List, Sequence, Set, Tuple

LEFTOVER_MARKUP = ("\\", "|", "*", "strong=", "<", ">", "{", "}")


def load_kjv_counts(path: Path) -> Dict[str, List[int]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    counts = data["books"]
    if sum(sum(chapters) for chapters in counts.values()) != data["verseCount"]:
        raise ValueError(f"{path}: verse counts do not add up to verseCount")
    return counts


def load_verse_ids(verses_jsonl: Path) -> Set[str]:
    with verses_jsonl.open(encoding="utf-8") as handle:
        return {json.loads(line)["id"] for line in handle if line.strip()}


def check_kjv_grid(
    verses: Sequence[Tuple[str, str]],
    kjv_counts: Dict[str, List[int]],
    web_ids: Set[str],
    only_in_web: Iterable[str],
    only_here: Iterable[str],
) -> List[str]:
    """Returns every problem of [verses] (id, text) in canonical order.

    The ids must be exactly the KJV's, chapter by chapter and in order, and
    differ from WEB's (the App's other Latin-script pack) only by
    [only_in_web] and [only_here]. No verse may be empty, padded, or keep
    USFM markup.
    """
    problems: List[str] = []
    ids = [verse_id for verse_id, _ in verses]
    duplicates = sorted(verse_id for verse_id, n in Counter(ids).items() if n > 1)
    if duplicates:
        problems.append(f"duplicate verse ids: {duplicates[:10]}")

    expected = [
        f"{book}.{chapter}.{verse}"
        for book, chapters in kjv_counts.items()
        for chapter, count in enumerate(chapters, start=1)
        for verse in range(1, count + 1)
    ]
    if ids != expected:
        books = {verse_id.split(".")[0] for verse_id in ids}
        chapters = {verse_id.rsplit(".", 1)[0] for verse_id in ids}
        actual_counts = Counter(verse_id.rsplit(".", 1)[0] for verse_id in ids)
        wrong = [
            f"{book}.{chapter}: {actual_counts[f'{book}.{chapter}']} not {count}"
            for book, counts in kjv_counts.items()
            for chapter, count in enumerate(counts, start=1)
            if actual_counts[f"{book}.{chapter}"] != count
        ]
        problems.append(
            f"verse ids are not the KJV's ({len(books)} books, "
            f"{len(chapters)} chapters, {len(ids)} verses; "
            f"chapters with other counts: {wrong[:10]})"
        )

    id_set = set(ids)
    missing_from_web = sorted(web_ids - id_set)
    extra_to_web = sorted(id_set - web_ids)
    if missing_from_web != sorted(only_in_web) or extra_to_web != sorted(only_here):
        problems.append(
            f"verse ids differ from WEB by {missing_from_web} (only in WEB) "
            f"and {extra_to_web} (only here), not by the documented ones"
        )

    empty = [verse_id for verse_id, text in verses if not text.strip()]
    if empty:
        problems.append(f"{len(empty)} empty verses: {empty[:10]}")
    markup = [
        verse_id
        for verse_id, text in verses
        if any(token in text for token in LEFTOVER_MARKUP)
    ]
    if markup:
        problems.append(f"{len(markup)} verses keep markup: {markup[:10]}")
    padded = [
        verse_id
        for verse_id, text in verses
        if text != text.strip() or "  " in text
    ]
    if padded:
        problems.append(f"{len(padded)} verses have stray spaces: {padded[:10]}")
    return problems
