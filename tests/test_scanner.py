"""Exercise real SQLite and CSV files in temporary folders, no paid calls."""

import csv
import io
import json
import os
import tempfile
import unittest
from contextlib import redirect_stdout
from dataclasses import replace
from pathlib import Path
from unittest.mock import Mock, patch

import httpx
import requests
from pydantic import ValidationError

import main
from backend import providers, store as workspace
from classifier import Classifier, Decision, candidate
from discovery import publish
from notifier import Discord, embed
from sources import Config
from storage import Match, Store, append_csv

CONFIG = Path(__file__).resolve().parents[1] / "config.yaml"


class ScannerTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.cfg = Config.load(CONFIG)
        self.csv = self.root / "found.csv"
        self.db = self.root / "seen.db"
        self.cfg.output.csv_path = str(self.csv)
        self.cfg.output.sqlite_path = str(self.db)
        self.post = next(iter(main.examples("rss1")))
        self.result = main.simulated(self.post)

    def source(self, *posts):
        src = Mock()
        src.name = posts[0].source
        src.fetch.return_value = posts
        return src

    def rows(self):
        with self.csv.open(encoding="utf-8-sig", newline="") as stream:
            return list(csv.DictReader(stream))

    def scan(self, sources, model, webhook=None):
        store = Store(self.db, "test")
        try:
            return main.run(
                self.cfg,
                sources,
                model,
                store,
                webhook,
                ["csv", "discord"] if webhook else ["csv"],
            )
        finally:
            store.close()

    @patch("main.Classifier")
    @patch("requests.sessions.Session.request")
    def test_offline_preview_no_writes(self, http, classifier):
        with patch.object(Config, "load", return_value=self.cfg), redirect_stdout(
            io.StringIO()
        ) as output:
            self.assertEqual(
                main.main(["--dry-run", "--source", "rss", "--pursuit"]), 0
            )
            self.assertIn(
                "we_work_remotely",
                json.loads(output.getvalue())["embeds"][0]["footer"]["text"],
            )
            self.assertEqual(
                main.main(["--dry-run", "--source", "threads", "--csv-only"]), 0
            )
            self.assertEqual(len(list(self.root.iterdir())), 0)
        http.assert_not_called()
        classifier.assert_not_called()

    @patch("requests.post")
    @patch("requests.get")
    def test_cli_live_path_with_fake_http_and_real_sdk(self, fetch, webhook):
        config = self.root / "config.yaml"
        config.write_text(self.cfg.model_dump_json(), encoding="utf-8")
        (self.root / ".env").write_text(
            "OPENAI_API_KEY=fixture\nOPENAI_BASE_URL=https://example.invalid/v1\n"
            "LLM_MODEL=test-model\nDISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/123/demo\n",
            encoding="utf-8",
        )
        fetch.return_value.content = b"""<rss version="2.0"><channel><item>
           <title>Demo: Frontend Developer</title><link>https://example.org/job</link>
           <description>Fresh graduate vacancy in Kuala Lumpur.</description>
           </item></channel></rss>"""
        webhook.return_value.status_code = 204

        def completion(request, **kwargs):
            self.assertEqual(
                str(request.url), "https://example.invalid/v1/chat/completions"
            )
            self.assertEqual(json.loads(request.content)["model"], "test-model")
            return httpx.Response(
                200,
                request=request,
                json={
                    "id": "fixture",
                    "object": "chat.completion",
                    "model": "test-model",
                    "created": 1,
                    "choices": [
                        {
                            "index": 0,
                            "message": {
                                "role": "assistant",
                                "content": self.result.model_dump_json(),
                            },
                            "finish_reason": "stop",
                        }
                    ],
                },
            )

        with patch.dict(os.environ, {}, clear=True), patch.object(
            httpx.Client, "send", side_effect=completion
        ) as sdk:
            for _ in range(2):
                self.assertEqual(
                    main.main(["--source", "rss", "--config", str(config)]), 0
                )
        self.assertEqual(sdk.call_count, 1)
        webhook.assert_called_once()
        self.assertEqual(self.rows()[0]["company"], "Demo")
        self.assertEqual(
            webhook.call_args.kwargs["json"]["embeds"][0]["url"],
            "https://example.org/job",
        )

    @patch.dict(os.environ, {"OPENAI_API_KEY": "test", "LLM_JSON_MODE": "schema"})
    @patch("classifier.OpenAI")
    def test_classifier_schema_and_validation(self, client):
        model = Classifier(self.cfg.search)
        send = client.return_value.chat.completions.create
        choice = Mock()
        choice.message.content = self.result.model_dump_json()
        send.return_value.choices = [choice]
        self.assertEqual(model(self.post), self.result)
        kwargs = send.call_args.kwargs
        self.assertTrue(kwargs["response_format"]["json_schema"]["strict"])
        self.assertIn("Malaysia", kwargs["messages"][0]["content"])
        self.assertEqual(
            json.loads(kwargs["messages"][1]["content"])["url"], self.post.url
        )
        for patch_data in [
            {"confidence": 1.1},
            {"confidence": "0.9"},
            {"is_relevant_job": "yes"},
            {"role": True},
            {"summary": " "},
            {"unknown": "x"},
        ]:
            choice.message.content = json.dumps(
                {**self.result.model_dump(), **patch_data}
            )
            with self.assertRaises(ValidationError):
                model(self.post)
        with self.assertRaises(ValidationError):
            Decision.model_validate_json("{}")

    def test_filters_and_cutoff(self):
        for desc in (
            "SENIOR role",
            "requires 5+ YEARS",
            "I'm Open to Work",
            "Lead engineer",
        ):
            self.assertFalse(
                candidate(replace(self.post, raw_text=desc), self.cfg.search)
            )
        self.assertTrue(
            candidate(
                replace(
                    self.post,
                    raw_text="Leading company seeks a front-end developer",
                    title=None,
                ),
                self.cfg.search,
            )
        )
        self.assertFalse(
            candidate(
                replace(self.post, raw_text="Cafe", title="Cook"), self.cfg.search
            )
        )
        low, no = [
            replace(self.post, source_id=x, url=self.post.url + x)
            for x in ("low", "no")
        ]
        model = Mock(
            side_effect=[
                self.result.model_copy(update={"confidence": 0.7}),
                self.result.model_copy(update={"confidence": 0.69}),
                self.result.model_copy(update={"is_relevant_job": False}),
            ]
        )
        self.scan([self.source(self.post, low, no)], model)
        self.assertEqual(len(self.rows()), 1)

    def test_duplicate_id_and_url_across_sources_and_runs(self):
        moved = replace(self.post, url=self.post.url + "/changed")
        cross = replace(
            self.post,
            source="rss2",
            source_id="different",
            url=self.post.url + "/?utm_source=x#apply",
        )
        other = replace(self.post, source="rss2", url=self.post.url + "?jk=123")
        sources = [self.source(self.post, moved), self.source(cross, other)]
        model, webhook = Mock(return_value=self.result), Mock()
        for _ in range(2):
            self.assertEqual(self.scan(sources, model, webhook), 0)
        self.assertEqual((model.call_count, webhook.call_count), (2, 2))
        self.assertEqual([r["source"] for r in self.rows()], ["rss1", "rss2"])

    def test_source_error_and_failed_classification_recover(self):
        broken = self.source(replace(self.post, source="other"))
        broken.fetch.side_effect = requests.Timeout("private-token")
        good = self.source(self.post)
        model = Mock(side_effect=[ValueError("private-token"), self.result])
        with self.assertLogs("pursuit.scanner", level="ERROR") as errors:
            self.assertEqual(self.scan([broken, good], model), 1)
        self.assertNotIn("private-token", str(errors.output))
        self.assertFalse(self.csv.exists())
        self.assertEqual(self.scan([good], model), 0)
        self.assertEqual(len(self.rows()), 1)

    def test_failed_outputs_retry_even_after_job_leaves_feed(self):
        source = self.source(self.post)
        model, webhook = Mock(return_value=self.result), Mock(
            side_effect=[requests.Timeout, None]
        )
        with patch("main.append_csv", side_effect=PermissionError), self.assertLogs(
            "pursuit.scanner", level="ERROR"
        ):
            self.assertEqual(self.scan([source], model, webhook), 1)
        source.fetch.return_value = []
        self.assertEqual(self.scan([source], model, webhook), 0)
        self.assertEqual(self.scan([source], model, webhook), 0)
        self.assertEqual(
            (len(self.rows()), model.call_count, webhook.call_count), (1, 1, 2)
        )

    def test_csv_only_does_not_queue_alert_or_repeat_after_crash(self):
        post = replace(self.post, company="  =1+2")
        src, model, webhook = self.source(post), Mock(return_value=self.result), Mock()
        self.scan([src], model)
        append_csv(self.csv, [Match(1, post, self.result)])
        self.scan([src], model, webhook)
        webhook.assert_not_called()
        self.assertEqual(len(self.rows()), 1)
        self.assertTrue(self.rows()[0]["company"].startswith("'"))

    @patch("notifier.time.sleep")
    @patch("notifier.time.monotonic", return_value=0.0)
    @patch("notifier.requests.post")
    def test_rate_limit_and_pacing(self, send, monotonic, sleep):
        throttle = Mock(status_code=429)
        throttle.json.return_value = {"retry_after": 1.8}
        send.side_effect = [throttle, Mock(status_code=204), Mock(status_code=200)]
        discord = Discord("https://discord.com/api/webhooks/123/fixture")
        discord(self.post, self.result)
        discord(self.post, self.result)
        self.assertEqual([c.args[0] for c in sleep.call_args_list], [1.8, 0.5])
        self.assertEqual(
            send.call_args.kwargs["json"]["allowed_mentions"], {"parse": []}
        )
        self.assertFalse(send.call_args.kwargs["allow_redirects"])
        self.assertNotEqual(
            embed(self.post, self.result)["embeds"][0]["color"],
            embed(replace(self.post, source="threads"), self.result)["embeds"][0][
                "color"
            ],
        )

    def test_employer_refresh_upgrades_partial_without_losing_user_actions(self):
        job = dict(
            origin="Scanner",
            source="rss1",
            partial=True,
            stage=1,
            id="keep",
            vote=1,
            url=self.post.url + "?utm_medium=test",
            expires=1,
        )
        state = {"jobs": [job]}
        board = providers.vacancy(
            "Developer", "Example", "KL", "Full listing", "Lever", self.post.url
        )
        board["board"] = "lever:example"
        self.assertFalse(providers.merge(state, board))
        self.assertEqual((job["id"], job["vote"], job["stage"]), ("keep", 1, 1))
        self.assertEqual(job["body"], "Full listing")
        self.assertNotIn("expires", job)
        self.assertFalse(job["partial"])
        self.assertTrue(job["review"])

    def test_private_review_preserves_tracked_job_and_evidence(self):
        with patch.dict(os.environ, PURSUIT_HOME=str(self.root)), patch.object(
            workspace, "PG", None
        ):
            lead = Match(
                1, self.post, self.result.model_copy(update={"salary": "RM9500"})
            )
            stale = Match(
                2,
                replace(self.post, posted_at="2020-01-01T00:00:00+00:00"),
                self.result,
            )
            self.assertEqual(publish([stale]), 0)
            self.assertEqual(publish([lead]), 1)
            with workspace.db() as state:
                (job,) = state["jobs"]
                self.assertTrue(job["partial"] and job["review"])
                self.assertEqual(
                    (job["origin"], job["pay"], job["body"], job["email"]),
                    ("Scanner", 0, self.post.raw_text, ""),
                )
                self.assertEqual(job["discovery"]["confidence"], 0.94)
                job.update(
                    stage=3,
                    vote=1,
                    url=self.post.url + "?utm_medium=demo",
                    body="verified",
                )
            self.assertEqual(publish([lead]), 0)
            (job,) = workspace.snapshot()["jobs"]
            self.assertEqual(
                (job["stage"], job["vote"], job["body"]), (3, 1, "verified")
            )
