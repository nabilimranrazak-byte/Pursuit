import tempfile, unittest, os
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.main import app, automate, send_one, HTTPException
from backend.store import rules, db, snapshot
from backend.providers import vacancy, merge, board


class Private(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        env = patch.dict(
            os.environ,
            dict(
                PURSUIT_HOME=tmp.name,
                ENABLE_EMAIL="yes",
                GOOGLE_REFRESH_TOKEN="fake",
                APPROVED_EMAILS="jobs@example.test",
            ),
        )
        env.start()
        os.environ.pop("DATABASE_URL", None)
        self.addCleanup(env.stop)
        self.client = TestClient(app, headers={"X-Pursuit": "local"})
        self.profile = {
            **rules()["profile"],
            "name": "Test",
            "role": "Engineer",
            "resume": "Built React apps",
            "years": 3,
            "paused": False,
            "limit": 1,
        }
        self.job = vacancy(
            "Engineer",
            "A",
            "KL",
            "Remote full-time React. RM5000 per month.\nApply to: jobs@example.test",
            "Manual",
        )
        self.job = rules(listings=[self.job])[0]
        with db() as s:
            s["profile"] = self.profile
            merge(s, self.job)
        self.payload = dict(
            id=self.job["id"], draft=self.profile["resume"], email="jobs@example.test"
        )

    def test_api(self):
        self.assertEqual(TestClient(app).get("/api/state").status_code, 403)
        self.assertEqual(self.client.get("/api/state").json()["jobs"][0]["pay"], 5000)
        r = self.client.post(
            "/api/change",
            json={"rows": [dict(id=self.job["id"], versions=["Invented"])]},
        )
        self.assertEqual(r.status_code, 409)
        with patch("backend.providers.auth", side_effect=ConnectionError):
            r = self.client.post("/api/scan")
            self.assertTrue(any("failed" in e["text"] for e in r.json()["events"]))

    @patch("backend.providers.deliver", return_value="receipt")
    def test_send(self, mock):
        automate()
        with self.assertRaises(HTTPException):
            send_one({**self.payload, "email": "other@example.test"}, transport=mock)
        send_one(self.payload, transport=mock)
        with self.assertRaises(HTTPException):
            send_one(self.payload, transport=mock)
        self.assertEqual(mock.call_count, 1)
        self.assertEqual(snapshot()["jobs"][0]["stage"], 3)

    @patch("backend.providers.deliver", side_effect=TimeoutError)
    def test_interrupted(self, mock):
        automate()
        for _ in range(2):
            with self.assertRaises(HTTPException):
                send_one(self.payload, transport=mock)
        self.assertEqual(mock.call_count, 1)
        self.assertEqual(snapshot()["ledger"][self.job["id"]]["status"], "uncertain")

    def test_paused(self):
        with db() as s:
            s["profile"]["paused"] = True
        automate()
        self.assertEqual(snapshot()["jobs"][0]["stage"], 0)
        with self.assertRaises(HTTPException):
            send_one(self.payload)

    def test_duplicate_salary(self):
        with db() as s:
            self.assertFalse(merge(s, {**self.job, "pay": 7000, "body": "RM7000"}))
            self.assertTrue(s["jobs"][0]["review"])
            self.assertEqual(len(s["jobs"]), 1)
        with self.assertRaises(ValueError):
            board("lever:../local")
        with self.assertRaises(ValueError):
            vacancy("", "", "", "", "")

    @patch(
        "backend.providers.get",
        return_value=[
            {
                "text": "QA",
                "categories": {"location": "KL"},
                "description": "<p>React</p>",
                "hostedUrl": "https://example.test",
            }
        ],
    )
    def test_feed(self, mock):
        self.assertEqual(board("lever:abc")[0]["body"], "React")
