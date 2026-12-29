"""Reads a sermon's title, speaker and date from its cover.

The church's videos are all named alike; what a sermon is called stands on its
picture. A Mac reads it by itself, without a network. Elsewhere, or without a
cover, only the date is known, from the name of the downloaded file.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, replace
from datetime import date
from pathlib import Path
from typing import Iterable, Sequence

# What follows a speaker's name on a cover, in simplified characters.
_OFFICES = (
    "牧师", "传道", "执事", "长老", "弟兄", "姊妹", "姐妹", "师母", "博士", "教授", "老师",
)
_ENGLISH_SPEAKER = re.compile(
    r"^(?:(?:rev(?:erend)?|dr|pastor|elder|deacon(?:ess)?|minister)\b\.?\s*)+(.+)$", re.I
)
_LABEL = re.compile(r"^(?:讲员|证道|主讲|speaker|preacher)\s*[:：]?\s*", re.I)
_CHURCH = re.compile(
    # At the end: a title can be about the church.
    r"(?:浸信会|教会|礼拜堂|\S\s+church)$|baptist church|www\.|\.(?:com|org)\b", re.I
)
_CHINESE = re.compile(r"[\u3400-\u9fff]")
_NUMERIC_DATE = re.compile(r"\b(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})\b")
_ISO_DATE = re.compile(r"\b(\d{4})[-/.年]\s*(\d{1,2})[-/.月]\s*(\d{1,2})")


@dataclass(frozen=True)
class Line:
    text: str
    # Of the picture, 0 to 1.
    height: float


@dataclass(frozen=True)
class SermonDetails:
    title: str = ""
    speaker: str = ""
    # YYYY-MM-DD
    date: str = ""


def read_details(
    cover: Path, source_name: str, known_speakers: Sequence[str] = ()
) -> SermonDetails:
    found = details_from(read_picture(cover), known_speakers) if cover.is_file() else None
    found = found or SermonDetails()
    return found if found.date else replace(found, date=_find_date(source_name))


def details_from(
    lines: Iterable[Line], known_speakers: Sequence[str] = ()
) -> SermonDetails:
    title: Line | None = None
    speaker = found_date = ""
    for line in lines:
        text = " ".join(line.text.split())
        if day := _find_date(text):
            found_date = found_date or day
            continue
        if not text or _CHURCH.search(text):
            continue
        if name := _speaker(text, known_speakers):
            speaker = speaker or name
            continue
        if _outranks(line, title):
            title = replace(line, text=text)
    return SermonDetails(
        title=_tidy(title.text) if title else "", speaker=speaker, date=found_date
    )


def _outranks(line: Line, best: Line | None) -> bool:
    """The Chinese title goes before its translation, then the larger one."""
    if best is None:
        return True
    chinese = (bool(_CHINESE.search(line.text)), bool(_CHINESE.search(best.text)))
    return chinese[0] if chinese[0] != chinese[1] else line.height > best.height


def _speaker(text: str, known: Sequence[str]) -> str:
    text = _LABEL.sub("", text)
    close = text.replace(" ", "")
    for name in known:
        # A name inside a longer sentence is a title about someone.
        if name and name.replace(" ", "") in close and len(close) <= len(name) + 6:
            return name
    for office in _OFFICES:
        name = close.removesuffix(office)
        if name != close and 1 < len(name) <= 4 and _CHINESE.search(name):
            return f"{name} {office}"
    if (match := _ENGLISH_SPEAKER.match(text)) and len(match[1].split()) <= 4:
        return text
    return ""


def _find_date(text: str) -> str:
    if match := _ISO_DATE.search(text):
        year, month, day = map(int, match.groups())
    elif match := _NUMERIC_DATE.search(text):
        # As it is written in the United States.
        month, day, year = map(int, match.groups())
        year += 2000 if year < 100 else 0
    else:
        return ""
    try:
        return date(year, month, day).isoformat()
    except ValueError:
        return ""


def _tidy(title: str) -> str:
    # "！？" in ornate type reads as "？？".
    return re.sub(r"([！!？?])\1+", r"\1", title).strip(" -–—·|")


def read_picture(path: Path) -> list[Line]:
    """The text of a picture in simplified characters; none where the system
    cannot read it."""
    try:
        import Foundation
        import Vision
    except ImportError:
        return []
    request = Vision.VNRecognizeTextRequest.alloc().init()
    request.setRecognitionLevel_(Vision.VNRequestTextRecognitionLevelAccurate)
    request.setRecognitionLanguages_(["zh-Hans", "zh-Hant", "en-US"])
    address = Foundation.NSURL.fileURLWithPath_(str(path))
    handler = Vision.VNImageRequestHandler.alloc().initWithURL_options_(address, None)
    done, _error = handler.performRequests_error_([request], None)
    if not done:
        return []
    lines = []
    for found in request.results() or []:
        text = found.topCandidates_(1)[0].string()
        plain = Foundation.NSString.stringWithString_(
            text
        ).stringByApplyingTransform_reverse_("Hant-Hans", False)
        lines.append(Line(str(plain or text), float(found.boundingBox().size.height)))
    return lines
