from __future__ import annotations

import unittest

from sermon_studio.downloader import _Progress, _reason, video_id
from sermon_studio.processing_control import CancellationToken, ProcessingCancelled


class DownloaderTest(unittest.TestCase):
    def test_reads_the_links_people_paste(self) -> None:
        site = "youtube.com"
        for link in (
            f"https://www.{site}/watch?v=aqz-KE-bpKQ&t=30s&list=PL1",
            " https://youtu.be/aqz-KE-bpKQ?si=abc ",
            f"{site}/live/aqz-KE-bpKQ?feature=share",
            f"https://m.{site}/shorts/aqz-KE-bpKQ",
            f"https://studio.{site}/video/aqz-KE-bpKQ/edit",
        ):
            self.assertEqual(video_id(link), "aqz-KE-bpKQ", link)

    def test_refuses_what_is_no_single_video(self) -> None:
        site = "youtube.com"
        for link in (
            "",
            "--config",
            f"https://www.{site}/@church",
            f"https://www.{site}/playlist?list=PL1",
            "https://example.com/watch?v=aqz-KE-bpKQ",
            "https://youtu.be/short",
        ):
            with self.assertRaises(ValueError, msg=link):
                video_id(link)

    def test_progress_counts_pieces_or_bytes_and_never_goes_back(self) -> None:
        reported: list[int] = []
        token = CancellationToken()
        progress = _Progress(reported.append, token)
        progress({"fragment_index": 50, "fragment_count": 100, "downloaded_bytes": 9})
        progress({"fragment_index": 49, "fragment_count": 100})
        progress({"downloaded_bytes": 100, "total_bytes": 100})
        self.assertEqual(reported, [50, 50, 99])
        token.cancel()
        with self.assertRaises(ProcessingCancelled):
            progress({})

    def test_says_what_to_do_about_a_private_video(self) -> None:
        reason = _reason("ERROR: [youtube] aqz-KE-bpKQ: Private video. Sign in")
        self.assertIn("Unlisted", reason)


if __name__ == "__main__":
    unittest.main()
