"""Undo the printed opening capitals of each chapter of the 1909 text.

The 1909 printing sets the first word of every chapter in capitals
("EN el principio", "Y MOISÉS dijo", "Salmo de David. JEHOVÁ es mi pastor"),
and the source keeps them. On a phone they read as shouting and the system
voice spells some of them out, so the opening run of verse 1 of each source
chapter is set in ordinary case: its first word keeps a capital initial, a
later word keeps one only if it is a proper noun ("Y Moisés dijo", "Y fué").
Capitals anywhere else are the translators' (YO SOY EL QUE SOY, MENE, MENE,
TEKEL, UPHARSIN) and are kept.
"""

from __future__ import annotations

import collections
import re
import unicodedata
from typing import Callable, Dict, Iterable, List, Optional, Tuple

RE_WORD = re.compile(r"[^\W\d_]+")
# What may stand before the opening run: nothing or opening punctuation, or a
# Psalm or Proverbs title that ends a sentence or a clause.
RE_OPENING_PREFIX = re.compile(r"^(?:[¿¡\"“(]*|.*[.:!?]\s+[¿¡\"“(]*)$", re.DOTALL)


def _is_capitals(word: str) -> bool:
    return word.isupper()


def word_census(texts: Iterable[str]) -> collections.Counter:
    """How often each word, in its own case, occurs inside a sentence in
    [texts]: after a letter, a digit or a comma. A word that opens a sentence
    is capitalized whatever it is, so it is not counted."""
    census: collections.Counter = collections.Counter()
    for text in texts:
        for match in RE_WORD.finditer(text):
            before = text[: match.start()].rstrip()
            if before and (before[-1].isalnum() or before[-1] == ","):
                census[match.group()] += 1
    return census


def _without_accents(word: str) -> str:
    decomposed = unicodedata.normalize("NFD", word)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def proper_noun_test(census: collections.Counter) -> Callable[[str], bool]:
    """A word is a proper noun when the text capitalizes it inside a sentence
    more often than not (`Moisés`, `Jehová`, but not `tornéme`). A word the
    text never has in that spelling is looked up without accents: the
    capitals drop the circumflex of `Achâb`."""
    unaccented: collections.Counter = collections.Counter()
    for word, count in census.items():
        unaccented[_without_accents(word)] += count

    def is_proper(word: str) -> bool:
        lower = word.lower()
        capitalized = lower[:1].upper() + lower[1:]
        if census[capitalized] or census[lower]:
            return census[capitalized] > census[lower]
        return (
            unaccented[_without_accents(capitalized)]
            > unaccented[_without_accents(lower)]
        )

    return is_proper


def opening_run(text: str) -> Optional[Tuple[int, int]]:
    """The span of the printed capitals that open [text], or None.

    The run holds the first word of two or more capital letters, the
    one-letter capitals right before it ("Y", "E", "Y Á") and the capital
    words right after it ("DE VEINTICINCO"), each one space apart.
    """
    words = list(RE_WORD.finditer(text))
    first = next(
        (
            i
            for i, word in enumerate(words)
            if len(word.group()) > 1 and _is_capitals(word.group())
        ),
        None,
    )
    if first is None:
        return None
    start = first
    while (
        start > 0
        and len(words[start - 1].group()) == 1
        and _is_capitals(words[start - 1].group())
        and text[words[start - 1].end() : words[start].start()] == " "
    ):
        start -= 1
    end = first
    while (
        end + 1 < len(words)
        and _is_capitals(words[end + 1].group())
        and text[words[end].end() : words[end + 1].start()] == " "
    ):
        end += 1
    if not RE_OPENING_PREFIX.match(text[: words[start].start()]):
        raise ValueError(f"capitals not at the opening of {text[:80]!r}")
    return words[start].start(), words[end].end()


def lower_opening_run(text: str, is_proper: Callable[[str], bool]) -> str:
    span = opening_run(text)
    if span is None:
        return text
    begin, end = span
    run = text[begin:end]
    words = list(RE_WORD.finditer(run))

    def recase(index: int, word: str) -> str:
        lower = word.lower()
        if index == 0 or is_proper(word):
            return lower[:1].upper() + lower[1:]
        return lower

    pieces: List[str] = []
    cursor = 0
    for index, match in enumerate(words):
        pieces.append(run[cursor : match.start()])
        pieces.append(recase(index, match.group()))
        cursor = match.end()
    pieces.append(run[cursor:])
    return text[:begin] + "".join(pieces) + text[end:]


def lower_chapter_openings(
    texts_by_id: Dict[str, str], chapter_openings: Iterable[str]
) -> Dict[str, Tuple[str, str]]:
    """Recases the opening run of each verse in [chapter_openings] in place.

    Returns verse id -> (before, after) for each verse it changed. A change
    may only alter case; anything else is a defect and raises.
    """
    is_proper = proper_noun_test(word_census(texts_by_id.values()))
    changes: Dict[str, Tuple[str, str]] = {}
    for verse_id in chapter_openings:
        before = texts_by_id[verse_id]
        after = lower_opening_run(before, is_proper)
        if after != before:
            if after.lower() != before.lower():
                raise ValueError(f"{verse_id}: recasing changed more than case")
            texts_by_id[verse_id] = after
            changes[verse_id] = (before, after)
    return changes
