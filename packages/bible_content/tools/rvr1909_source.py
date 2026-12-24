"""Read the eBible.org spaRV1909 USFM archive: verify it, then parse its books.

The archive is checked twice before any text is read: its SHA-256 must be the
one recorded in metadata.json, and every USFM file must have the SHA-256 that
eBible.org lists in the archive's signed `signature.txt.asc`.
"""

from __future__ import annotations

import hashlib
import re
import zipfile
from pathlib import Path
from typing import Dict, List, NamedTuple

SIGNATURE_ENTRY = "signature.txt.asc"
RE_SIGNED_CHECKSUM = re.compile(r"^([0-9a-f]{64})\s+\*?(\S+)$")
RE_BOOK_FILE = re.compile(r"^\d+-([1-3]?[A-Z]{2,3})spaRV1909\.usfm$")

RE_FOOTNOTE = re.compile(r"\\f\s+.*?\\f\*")
RE_CROSS_REFERENCE = re.compile(r"\\x\s+.*?\\x\*")
# \w surface|strong="H0430"\w* (and nested \+w) -> surface. The Strong's
# numbers are dropped: the App ships the words only.
RE_WORD = re.compile(r"\\\+?w\s+([^|\\]+)(?:\|[^\\]*?)?\\\+?w\*")
RE_MARKER = re.compile(r"\\\+?[A-Za-z0-9-]+\*?")
RE_SPACE_BEFORE_PUNCTUATION = re.compile(r"\s+([,.;:?!)\]])")
RE_SPACE_AFTER_OPENING = re.compile(r"([¿¡“‘\"(\[])\s+")
RE_SPACE = re.compile(r"\s+")
RE_CHAPTER = re.compile(r"^\\c\s+(\d+)\s*$")
RE_VERSE = re.compile(r"^\\v\s+(\d+)(?:\s+(.*))?$")
# Lines that carry no verse text: book identification, titles, paragraphs.
RE_NON_VERSE_LINE = re.compile(r"^\\(?:id|h|toc\d|mt\d?|p)(?:\s|$)")


class SourceVerse(NamedTuple):
    book_id: str
    chapter: int
    verse: int
    text: str

    @property
    def id(self) -> str:
        return f"{self.book_id}.{self.chapter}.{self.verse}"


def sha256_of(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def verify_archive(archive_path: Path, expected_sha256: str) -> None:
    actual = sha256_of(archive_path.read_bytes())
    if actual != expected_sha256:
        raise ValueError(
            f"{archive_path} has SHA-256 {actual}, metadata.json records "
            f"{expected_sha256}"
        )


def signed_checksums(archive: zipfile.ZipFile) -> Dict[str, str]:
    """The `sha256  file` lines of the archive's PGP-signed checksum list."""
    text = archive.read(SIGNATURE_ENTRY).decode("utf-8")
    body = text.split("-----BEGIN PGP SIGNATURE-----", 1)[0]
    checksums = {}
    for line in body.splitlines():
        match = RE_SIGNED_CHECKSUM.match(line.strip())
        if match:
            checksums[match.group(2)] = match.group(1)
    return checksums


def verify_entries(archive: zipfile.ZipFile, names: List[str]) -> Dict[str, str]:
    """Checks each entry against the signed list; returns name -> SHA-256."""
    checksums = signed_checksums(archive)
    verified = {}
    for name in names:
        expected = checksums.get(name)
        if expected is None:
            raise ValueError(f"{name} is not in {SIGNATURE_ENTRY}")
        actual = sha256_of(archive.read(name))
        if actual != expected:
            raise ValueError(
                f"{name} has SHA-256 {actual}, {SIGNATURE_ENTRY} lists {expected}"
            )
        verified[name] = actual
    return verified


def book_files(archive: zipfile.ZipFile) -> Dict[str, str]:
    """USFM book id (`GEN`) -> archive entry name."""
    files = {}
    for name in archive.namelist():
        match = RE_BOOK_FILE.match(name)
        if match:
            files[match.group(1)] = name
    return files


def clean_verse_text(raw: str) -> str:
    """The words of a verse without USFM markup, Strong's numbers or notes."""
    text = RE_FOOTNOTE.sub(" ", raw)
    text = RE_CROSS_REFERENCE.sub(" ", text)
    text = RE_WORD.sub(r"\1", text)
    text = RE_MARKER.sub(" ", text)
    text = RE_SPACE_BEFORE_PUNCTUATION.sub(r"\1", text)
    text = RE_SPACE_AFTER_OPENING.sub(r"\1", text)
    return RE_SPACE.sub(" ", text.replace("\u00a0", " ")).strip()


def parse_book(usfm: str, book_id: str, source_file: str) -> List[SourceVerse]:
    """The verses of one book in source order, with the source's numbering.

    Every verse of this source is one `\\v` line; any other line must be a
    known non-verse marker, so text cannot be dropped unnoticed.
    """
    verses: List[SourceVerse] = []
    chapter = 0
    for number, raw_line in enumerate(usfm.splitlines(), start=1):
        line = raw_line.strip()
        if not line or RE_NON_VERSE_LINE.match(line):
            continue
        chapter_match = RE_CHAPTER.match(line)
        if chapter_match:
            chapter = int(chapter_match.group(1))
            continue
        verse_match = RE_VERSE.match(line)
        if verse_match is None or chapter == 0:
            raise ValueError(f"{source_file}:{number}: unexpected line {line[:60]!r}")
        verses.append(
            SourceVerse(
                book_id,
                chapter,
                int(verse_match.group(1)),
                clean_verse_text(verse_match.group(2) or ""),
            )
        )
    return verses
