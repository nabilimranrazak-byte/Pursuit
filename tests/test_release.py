import unittest, tempfile
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch
from fastapi import HTTPException
from backend import main, personal


class Release(unittest.TestCase):
    def test_send_locked(self):
        with self.assertRaises(HTTPException) as caught:
            main.send({"id": "test"})
        self.assertEqual(caught.exception.status_code, 409)
        self.assertIn("UAT", caught.exception.detail)

    def test_description_requires_unique_active_board(self):
        alert = dict(
            company="Test",
            title="Engineer",
            city="Kuala Lumpur",
            partial=True,
            body="snippet",
            url="https://example.org/alert",
        )
        post = dict(
            alert,
            board=next(iter(main.BOARDS)),
            partial=False,
            body="full",
            url="https://example.org/employer",
        )
        for rows in (
            [post, post],
            [dict(post, expires=1)],
            [dict(post, city="Penang")],
            [dict(post, board="unknown")],
        ):
            main.link_descriptions({"jobs": [alert, *rows]})
            self.assertEqual(alert["body"], "snippet")
        main.link_descriptions({"jobs": [alert, post]})
        self.assertEqual(alert["body"], "full")
        self.assertTrue(alert["review"])
        self.assertEqual(alert["evidenceUrl"], post["url"])
        self.assertNotEqual(alert["url"], post["url"])

    def test_google_readonly_and_single_use(self):
        with tempfile.TemporaryDirectory() as d, patch.object(
            personal, "directory", return_value=Path(d)
        ), patch.object(
            personal, "credentials", return_value={"client_id": "test"}
        ), patch.object(
            personal.requests, "post"
        ) as http:
            q = parse_qs(urlsplit(personal.begin()["url"]).query)
            self.assertEqual(q["scope"], [personal.SCOPE])
            self.assertEqual(q["code_challenge_method"], ["S256"])
            http.return_value.json.return_value = dict(
                scope=personal.SCOPE, refresh_token="fixture"
            )
            response = personal.callback(q["state"][0], "stub")
            with patch.object(main, "gmail_sync") as sync:
                import asyncio

                asyncio.run(response.background())
                sync.assert_called_once_with()
            self.assertTrue(personal.connected())
            with self.assertRaises(HTTPException):
                personal.callback(q["state"][0], "stub")
            personal.disconnect()
            self.assertFalse((Path(d) / "gmail.token").exists())
