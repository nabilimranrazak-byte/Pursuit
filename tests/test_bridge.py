import os
import tempfile
import time
import unittest
from unittest.mock import patch
from backend.bridge import canonical, ingest
from backend.store import snapshot


class GmailBridge(unittest.TestCase):
    def test_direct_links(self):
        self.assertEqual(
            canonical("https://www.linkedin.com/comm/jobs/view/12345678/?otpToken=bad")[
                1
            ],
            "https://www.linkedin.com/jobs/view/12345678/",
        )
        self.assertEqual(
            canonical(
                "https://malaysia.indeed.com/rc/clk/dl?jk=1234567890abcdef&x=bad"
            )[1],
            "https://malaysia.indeed.com/viewjob?jk=1234567890abcdef",
        )
        self.assertEqual(
            canonical("https://my.jobstreet.com/job/1234567?ref=bad")[1],
            "https://my.jobstreet.com/job/1234567",
        )
        self.assertEqual(
            canonical("https://candidates.myfuturejobs.gov.my/jobs/12345?token=bad")[1],
            "https://candidates.myfuturejobs.gov.my/jobs/12345",
        )
        for url in [
            "https://linkedin.com.fake.org/jobs/view/1234567",
            "javascript:alert()",
            "https://my.jobstreet.com/unsubscribe",
            "https://myfuturejobs.gov.my/login",
        ]:
            with self.assertRaises(ValueError):
                canonical(url)

    def test_dedup_and_no_delivery(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(
            os.environ, {"PURSUIT_HOME": tmp}
        ), patch("backend.store.PG", None), patch("backend.providers.deliver") as send:
            row = dict(
                url="https://www.linkedin.com/jobs/view/123456/",
                received=int(time.time() * 1000),
                title="Engineer",
                company="Example",
                city="KL",
            )
            self.assertEqual(ingest([row, row])["new"], 1)
            self.assertEqual(ingest([row])["new"], 0)
            self.assertEqual(
                ingest([{**row, "body": "https://example.com/login?otp=123"}])[
                    "skipped"
                ],
                1,
            )
            s = snapshot()
            self.assertTrue(s["profile"]["paused"])
            self.assertTrue(s["jobs"][0]["review"])
            self.assertTrue(s["jobs"][0]["partial"])
            self.assertEqual(len(s["jobs"]), 1)
            send.assert_not_called()
