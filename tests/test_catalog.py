import base64, os, time, unittest, tempfile
from unittest.mock import patch
from email.message import EmailMessage
from fastapi.testclient import TestClient
from backend.catalog import collect
from backend.providers import alert_links
from backend.main import app, apply_board
from backend.store import snapshot


class CatalogTests(unittest.TestCase):
    def test_collapses_reposted_url(self):
        now = int(time.time() * 1000)
        with patch(
            "backend.catalog._collect",
            return_value=[
                {"url": "x", "posted": now - 1},
                {"url": "x", "posted": now},
                {"url": "y", "posted": now - 91 * 86400000},
            ],
        ):
            self.assertEqual(collect("smart:test"), [{"url": "x", "posted": now}])

    def test_import(self):
        direct = [
            "www.linkedin.com/jobs/view/12345678",
            "my.indeed.com/viewjob?jk=1234567800000000",
            "www.myfuturejobs.gov.my/job/123456",
            "my.jobstreet.com/job/123456",
            "my.hiredly.com/jobs/123",
            "www.glassdoor.com/JobListing/123",
        ]
        mail = EmailMessage()
        html = "".join(
            f'<a href="https://{path}">Developer</a>'
            for path in direct + ["linkedin.com.fake.test/jobs/123"]
        )
        mail.set_content(html, subtype="html")
        self.assertEqual(len(alert_links(html)), 6)
        with tempfile.TemporaryDirectory() as folder, patch.dict(
            os.environ, {"PURSUIT_HOME": folder}
        ), patch("backend.store.PG", None):
            client = TestClient(app, headers={"X-Pursuit": "local"})
            for i in range(2):
                result = client.post(
                    "/api/import-alert",
                    json={"encoded": base64.b64encode(mail.as_bytes()).decode()},
                )
                self.assertEqual(result.status_code, 200)
                rows = result.json()["jobs"]
                self.assertEqual(len(rows), 6)
                self.assertTrue(all(j["review"] for j in rows))

    def test_refresh_retains_tracker(self):
        j = dict(
            time=int(time.time() * 1000),
            board="smart:Test",
            company="Test",
            source="SmartRecruiters",
            external="1",
            title="Engineer",
            city="KL",
            url="https://example.org/a",
            body="React",
            pay=0,
            high=0,
            minutes=0,
            work="Remote",
            stage=1,
        )
        s = {"jobs": [j], "events": []}
        apply_board(s, "smart:Test", [])
        self.assertIn("expires", j)
        apply_board(s, "smart:Test", [{**j, "stage": 0, "work": "Hybrid"}])
        self.assertEqual(j["stage"], 1)
        self.assertNotIn("expires", j)
        self.assertEqual(j["work"], "Hybrid")
