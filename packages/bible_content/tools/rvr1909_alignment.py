"""Move the 1909 verse divisions of the source onto KJV verse ids.

The reviewed table `sources/rvr1909/versification/kjv_alignment.json` lists,
per group of verses, the blank verse slots of the source, which source verses
merge, which move to another id and where a verse splits (at a text anchor).
This module applies it and refuses anything the table does not say exactly:
an anchor that is missing or occurs twice, an id that is missing or taken, an
operation outside its group's span, or a span whose text changes.
"""

from __future__ import annotations

import re
from typing import Dict, List, NamedTuple, Sequence, Tuple

RE_VERSE_RANGE = re.compile(r"^([1-3]?[a-z]{2,3})\.(\d+)\.(\d+)(?:-(\d+))?$")


class Verse(NamedTuple):
    """A verse being aligned: its text, the source verses it came from, and
    whether it is only part of them (one side of a split)."""

    text: str
    sources: Tuple[str, ...]
    partial: bool = False


def verse_key(verse_id: str, book_order: Dict[str, int]) -> Tuple[int, int, int]:
    book, chapter, verse = verse_id.split(".")
    return book_order[book], int(chapter), int(verse)


def expand(reference: str) -> List[str]:
    """`num.13.2-4` -> [num.13.2, num.13.3, num.13.4]."""
    match = RE_VERSE_RANGE.match(reference)
    if match is None:
        raise ValueError(f"not a verse or verse range: {reference!r}")
    book, chapter, first = match.group(1), match.group(2), int(match.group(3))
    last = int(match.group(4) or first)
    if last < first:
        raise ValueError(f"empty verse range: {reference!r}")
    return [f"{book}.{chapter}.{verse}" for verse in range(first, last + 1)]


def joined(texts: Sequence[str]) -> str:
    return " ".join(text for text in texts if text)


def _span_ids(
    verses: Dict[str, Verse], span: Sequence[str], book_order: Dict[str, int]
) -> List[str]:
    first, last = (verse_key(verse_id, book_order) for verse_id in span)
    inside = [
        verse_id
        for verse_id in verses
        if first <= verse_key(verse_id, book_order) <= last
    ]
    return sorted(inside, key=lambda verse_id: verse_key(verse_id, book_order))


def _merge(verses: Dict[str, Verse], members: Sequence[str]) -> None:
    head, rest = members[0], members[1:]
    for verse_id in rest:
        verses[head] = Verse(
            joined([verses[head].text, verses[verse_id].text]),
            verses[head].sources + verses[verse_id].sources,
            verses[head].partial or verses[verse_id].partial,
        )
        del verses[verse_id]


def _move(verses: Dict[str, Verse], moves: Sequence[dict]) -> None:
    pairs: List[Tuple[str, str]] = []
    for move in moves:
        sources, targets = expand(move["from"]), expand(move["to"])
        if len(sources) != len(targets):
            raise ValueError(f"move {move} has ranges of different lengths")
        pairs.extend(zip(sources, targets))
    missing = [source for source, _ in pairs if source not in verses]
    if missing:
        raise ValueError(f"move of {missing}, which do not exist")
    moved = {target: verses.pop(source) for source, target in pairs}
    for target, verse in moved.items():
        if target in verses:
            raise ValueError(f"move onto {target}, which is not free")
        verses[target] = verse


def _split(verses: Dict[str, Verse], split: dict) -> None:
    verse_id, anchor, new_id = split["verse"], split["at"], split["newVerse"]
    if verse_id not in verses:
        raise ValueError(f"split of {verse_id}, which does not exist")
    text = verses[verse_id].text
    if text.count(anchor) != 1:
        raise ValueError(
            f"anchor {anchor!r} occurs {text.count(anchor)} times in {verse_id}"
        )
    if new_id in verses:
        raise ValueError(f"split of {verse_id} makes {new_id}, which is taken")
    at = text.index(anchor)
    head, tail = text[:at].rstrip(), text[at:]
    if not head:
        raise ValueError(f"anchor {anchor!r} starts {verse_id}; nothing to split")
    sources = verses[verse_id].sources
    verses[verse_id] = Verse(head, sources, True)
    verses[new_id] = Verse(tail, sources, True)


def apply_group(
    verses: Dict[str, Verse], group: dict, book_order: Dict[str, int]
) -> None:
    span = group["span"]
    before_ids = _span_ids(verses, span, book_order)
    before_text = joined([verses[verse_id].text for verse_id in before_ids])
    allowed = set(before_ids)

    def check(verse_id: str) -> str:
        if verse_id not in allowed:
            raise ValueError(f"{verse_id} is outside the span {span}")
        return verse_id

    for reference in group.get("empty", []):
        for verse_id in expand(reference):
            if verses[check(verse_id)].text:
                raise ValueError(f"{verse_id} is listed as empty but has text")
            del verses[verse_id]
    for members in group.get("merge", []):
        _merge(verses, [check(verse_id) for verse_id in members])
    for move in group.get("move", []):
        for verse_id in expand(move["from"]) + expand(move["to"]):
            check(verse_id)
    _move(verses, group.get("move", []))
    for split in group.get("split", []):
        check(split["verse"])
        check(split["newVerse"])
        _split(verses, split)

    after_ids = _span_ids(verses, span, book_order)
    if after_ids != before_ids:
        raise ValueError(f"group {span} changes its verse ids")
    if joined([verses[verse_id].text for verse_id in after_ids]) != before_text:
        raise ValueError(f"group {span} changes its text")


def align(
    source: Sequence[Tuple[str, str]], table: dict, book_order: Dict[str, int]
) -> Dict[str, Verse]:
    """Applies [table] to the source verses (id, text), in canonical order."""
    verses = {verse_id: Verse(text, (verse_id,)) for verse_id, text in source}
    if len(verses) != len(source):
        raise ValueError("the source has a verse id twice")
    for group in table["groups"]:
        apply_group(verses, group, book_order)
    ordered = sorted(verses, key=lambda verse_id: verse_key(verse_id, book_order))
    return {verse_id: verses[verse_id] for verse_id in ordered}
