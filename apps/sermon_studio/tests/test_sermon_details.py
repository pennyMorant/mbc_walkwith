from __future__ import annotations

import unittest
from pathlib import Path

from sermon_studio.sermon_details import Line, SermonDetails, details_from, read_details


class SermonDetailsTest(unittest.TestCase):
    def test_reads_a_cover_of_the_church(self) -> None:
        cover = [
            Line("示例国语浸信会", 0.04),
            Line("Example Baptist Church", 0.02),
            Line("主必快来！我愿主来？？", 0.14),
            Line("The Lord is coming soon!", 0.066),
            Line("王约翰执事", 0.066),
            Line("12/27/26 1:00 PM", 0.04),
        ]
        self.assertEqual(
            details_from(cover),
            SermonDetails("主必快来！我愿主来？", "王约翰 执事", "2026-12-27"),
        )
        # As the church wrote the name before.
        self.assertEqual(details_from(cover, ["王约翰"]).speaker, "王约翰")

    def test_reads_an_english_cover(self) -> None:
        cover = [
            Line("Hope in Suffering", 0.12),
            Line("Pastor John Doe", 0.05),
            Line("2027-01-03", 0.03),
        ]
        self.assertEqual(
            details_from(cover),
            SermonDetails("Hope in Suffering", "Pastor John Doe", "2027-01-03"),
        )

    def test_a_title_that_names_an_office_is_no_speaker(self) -> None:
        self.assertEqual(
            details_from([Line("作主忠心的好执事", 0.1)]).title, "作主忠心的好执事"
        )
        self.assertEqual(details_from([Line("13/45/26", 0.1)]).date, "")

    def test_a_title_can_be_about_the_church(self) -> None:
        for title in ("教会的使命", "The Church of Christ"):
            found = details_from([Line("示例教会", 0.2), Line("Grace Church", 0.2), Line(title, 0.1)])
            self.assertEqual(found.title, title)

    def test_without_a_cover_the_file_tells_the_day(self) -> None:
        found = read_details(Path("/no/cover.jpg"), "2026-12-27 Service [abcdefghijk]")
        self.assertEqual(found, SermonDetails(date="2026-12-27"))


if __name__ == "__main__":
    unittest.main()
