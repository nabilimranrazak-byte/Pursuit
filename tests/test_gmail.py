from unittest import TestCase
from unittest.mock import patch
from backend import providers as p
import base64


class Gmail(TestCase):
    def test_portal_job_id(self):
        from backend.bridge import canonical

        link = (
            "https://candidates.myfuturejobs.gov.my/match-jobs/description?jobId="
            + "ab12" * 8
        )
        url = link + "&tracking=discard#private"
        self.assertEqual(canonical(url), ("MYFutureJobs", link))
        for message in [
            f'<a href="{url}">Junior Developer</a>',
            "Junior Developer\n" + url,
        ]:
            self.assertEqual([row["url"] for row in p.alert_links(message)], [link])
        for invalid in [
            link + "&jobId=other",
            link[:-1],
            link.replace(".gov.my", ".gov.my.invalid"),
        ]:
            with self.assertRaises(ValueError):
                canonical(invalid)

    @patch("backend.providers.auth", return_value={})
    def test_alerts(self, auth):
        emails = [
            (
                "Jobs this week",
                '<a href="https://click.e.jobstreet.com/t?url=https%3A%2F%2Fmy.jobstreet.com%2Fjob%2F12345678">IT Support</a>',
            ),
            (
                "New jobs",
                "Technician: https://candidates.myfuturejobs.gov.my/jobs/123456",
            ),
            (
                "Your application was successfully submitted",
                '<a href="https://my.jobstreet.com/job/12345677">Do not import</a>',
            ),
        ]

        def get(url, headers, params=None):
            if params:
                q = params["q"]
                ids = (
                    [0, 2]
                    if "jobstreet.com" in q
                    else (
                        [1]
                        if "myfuturejobs.gov.my" in q
                        else [0, 1, 2] if "label:" in q else []
                    )
                )
                return {"messages": [{"id": str(i)} for i in ids]}
            subject, content = emails[int(url.split("/")[-1])]
            return {
                "payload": {
                    "headers": [{"name": "Subject", "value": subject}],
                    "mimeType": "text/html",
                    "body": {"data": base64.urlsafe_b64encode(content.encode())},
                }
            }

        s = {"inbox": []}
        with patch.object(p, "get", side_effect=get), patch.object(
            p, "deliver"
        ) as send:
            jobs = p.alerts(s)
            self.assertEqual([j["source"] for j in jobs], ["JobStreet", "MYFutureJobs"])
            self.assertTrue(all(j["partial"] and j["review"] for j in jobs))
            stats = s["nativeSync"]["mail"]
            self.assertEqual(stats["JobStreet"]["skipped"], 1)
            self.assertEqual(stats["MYFutureJobs"]["links"], 1)
            self.assertEqual(stats["Job-Alerts label"]["messages"], 0)
            self.assertEqual(p.alerts(s), [])
            self.assertEqual(s["nativeSync"]["mail"]["MYFutureJobs"]["checked"], 0)
            send.assert_not_called()
