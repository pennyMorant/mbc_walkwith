from __future__ import annotations

import json
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from sermon_studio.church_api import ChurchApi, ChurchApiError, SermonToSend
from sermon_studio.processing_control import CancellationToken, ProcessingCancelled


class Backend:
    """Answers as the church's backend does for what is sent here."""

    def __init__(self) -> None:
        self.sermon: dict | None = None
        self.calls: list[str] = []
        self.drafts: dict[str, dict] = {}
        self.fail: dict[str, tuple[int, dict]] = {}
        self.lose: set[str] = set()
        backend = self

        class Handler(BaseHTTPRequestHandler):
            def handle_any(self) -> None:
                body = self.rfile.read(int(self.headers.get("content-length") or 0))
                path = self.path.split("?")[0].removeprefix("/v1")
                call = f"{self.command} {path}"
                backend.calls.append(call)
                if call in backend.fail:
                    status, answer = backend.fail.pop(call)
                else:
                    status, answer = backend.answer(call, body, self.headers)
                if call in backend.lose:
                    backend.lose.remove(call)
                    self.close_connection = True
                    self.connection.close()
                    return
                data = json.dumps(answer).encode()
                self.send_response(status)
                if status == 302:
                    self.send_header("location", "http://127.0.0.1:1/elsewhere")
                self.send_header("content-length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            do_GET = do_POST = do_PATCH = handle_any

            def log_message(self, *_args: object) -> None:
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}/v1"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()

    def answer(self, call: str, body: bytes, headers) -> tuple[int, dict]:
        if call.startswith("POST /admin/auth/"):
            return 200, {
                "data": {"accessToken": "a", "refreshToken": "r2", "user": {"name": "Ann"}}
            }
        assert headers["authorization"] == "Bearer a"
        if call == "POST /admin/sermons/local-drafts":
            asked = json.loads(body)
            earlier = self.drafts.get(asked["clientRequestId"])
            if earlier and earlier != asked:
                return 409, {"error": {"code": "idempotency_conflict", "message": "No."}}
            self.drafts[asked["clientRequestId"]] = asked
            self.sermon = {
                **asked, "id": "s1", "revision": 0, "status": "draft",
                "audio": {"sizeBytes": 0},
            }
            return 200, {"data": self.sermon}
        if self.sermon is None:
            return 404, {"error": {"code": "sermon_not_found", "message": "Gone."}}
        if call.startswith("GET "):
            return 200, {"data": self.sermon}
        assert headers["x-sermon-revision"] == str(self.sermon["revision"])
        self.sermon["revision"] += 1
        if call.endswith("/audio"):
            self.sermon["audio"] = {"sizeBytes": len(body)}
        elif call.endswith("/publish"):
            self.sermon["status"] = "published"
        else:
            self.sermon.update(json.loads(body))
        return 200, {"data": self.sermon}


class ChurchApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self.backend = Backend()
        self.addCleanup(self.backend.close)
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name)
        (self.folder / "sermon_audio.m4a").write_bytes(b"sound" * 50_000)

    def send(self, text: str = "神爱世人", publish: bool = False, token=None) -> dict:
        api = ChurchApi(self.backend.url)
        self.assertEqual(api.resume("r1"), ("r2", "Ann"))
        sermon = SermonToSend(
            self.folder, "Title", "Speaker", "2026-12-27", text, "whisper", "zh-Hans", publish
        )
        self.parts: list[float] = []
        return api.send(
            sermon, "ffmpeg", self.parts.append, token or CancellationToken()
        )

    def count(self, call: str) -> int:
        return self.backend.calls.count(call)

    def test_a_draft_with_its_sound_then_the_same_one_published(self) -> None:
        self.assertEqual(self.send()["status"], "draft")
        self.assertEqual(self.backend.sermon["audio"]["sizeBytes"], 250_000)
        self.assertEqual(self.parts, sorted(self.parts))

        self.assertEqual(self.send("corrected", publish=True)["status"], "published")
        self.assertEqual(self.backend.sermon["transcript"]["text"], "corrected")
        self.assertEqual(self.count("POST /admin/sermons/local-drafts"), 1)
        self.assertEqual(self.count("POST /admin/sermons/s1/audio"), 1, "sent once")

    def test_a_lost_answer_makes_no_second_sermon(self) -> None:
        self.backend.lose.add("POST /admin/sermons/local-drafts")
        with self.assertRaisesRegex(ChurchApiError, "could not be reached"):
            self.send()
        self.send()
        self.assertEqual(len(self.backend.drafts), 1)

        # The text changed after the answer was lost: say so, do not guess.
        self.setUp()
        self.backend.lose.add("POST /admin/sermons/local-drafts")
        with self.assertRaises(ChurchApiError):
            self.send()
        with self.assertRaisesRegex(ChurchApiError, "may have arrived"):
            self.send("other text")

    def test_goes_on_after_the_sound_failed(self) -> None:
        call = "POST /admin/sermons/s1/audio"
        self.backend.fail[call] = (500, {"error": {"code": "x", "message": "Disk full."}})
        with self.assertRaisesRegex(ChurchApiError, "Disk full."):
            self.send(publish=True)
        self.assertEqual(self.backend.sermon["status"], "draft", "never without sound")
        self.assertEqual(self.send(publish=True)["status"], "published")

    def test_says_which_field_was_refused(self) -> None:
        self.backend.fail["POST /admin/sermons/local-drafts"] = (400, {"error": {
            "code": "validation_failed",
            "message": "Request validation failed.",
            "details": {"formErrors": [], "fieldErrors": {"sermonDate": ["Invalid date"]}},
        }})
        with self.assertRaisesRegex(ChurchApiError, "sermonDate: Invalid date"):
            self.send()

    def test_a_sermon_deleted_there_is_sent_anew(self) -> None:
        self.send()
        self.backend.sermon = None
        self.send("again")
        self.assertEqual(len(self.backend.drafts), 2)

    def test_stops_when_cancelled(self) -> None:
        token = CancellationToken()
        token.cancel()
        with self.assertRaises(ProcessingCancelled):
            self.send(publish=True, token=token)

    def test_an_ended_session_asks_to_sign_in(self) -> None:
        self.backend.fail["POST /admin/auth/refresh"] = (
            401, {"error": {"code": "admin_token_invalid", "message": "Sign in."}},
        )
        with self.assertRaises(ChurchApiError) as raised:
            self.send()
        self.assertTrue(raised.exception.is_sign_in)

    def test_the_token_goes_to_no_other_address(self) -> None:
        self.backend.fail["POST /admin/sermons/local-drafts"] = (302, {})
        with self.assertRaisesRegex(ChurchApiError, "302"):
            self.send()
        for url in ("", "http://church.example/v1", "ftp://church.example"):
            with self.assertRaises(ValueError):
                ChurchApi(url)


if __name__ == "__main__":
    unittest.main()
