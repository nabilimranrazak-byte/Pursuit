"""Synthetic board messages, no real OAuth, inbox, webhook or paid provider."""

import base64
import csv
from email.message import EmailMessage
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch
from urllib.parse import quote

from backend import providers, store
from backend.bridge import canonical
from backend.urls import url_key
from classifier import candidate
from hiring import role_text, signals
from main import main, simulated
from sources import Config
from sources.malaysia_source import BOARDS, extract

CONFIG = Path(__file__).resolve().parents[1] / "config.yaml"
LINKS = {
    "JobStreet": "https://my.jobstreet.com/job/12345678",
    "Hiredly": "https://my.hiredly.com/jobs/jobs-malaysia-example-job-software-developer",
    "LinkedIn": "https://www.linkedin.com/jobs/view/12345678/",
    "MYFutureJobs": "https://candidates.myfuturejobs.gov.my/search-jobs/description?jobId="
    + "abcd" * 8,
}


def card(url, title="Jurutera Perisian Junior"):
    return f'<article><a href="{url}">{title}</a> Shah Alam · private@example.test</article>'


class MalaysiaTests(unittest.TestCase):
    def setUp(self):
        self.config = Config.load(CONFIG)
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.config.sources.malaysia.directory = str(self.root)

    def message(self, name, text, html=False, subject="Jawatan kosong", date=None):
        msg = EmailMessage()
        msg["Subject"] = subject
        if date:
            msg["Date"] = date
        msg.set_content(text, subtype="html" if html else "plain")
        (self.root / (name + ".eml")).write_bytes(msg.as_bytes())

    def test_four_platforms_direct_tracking_redirects_and_rejections(self):
        for board, url in LINKS.items():
            with self.subTest(board=board):
                suffix = "&" if "?" in url else "?"
                tagged = url + suffix + "otpToken=private"
                self.assertEqual(canonical(tagged), (board, url))
                self.assertEqual(url_key(tagged), url_key(url))
                host = url.split("/")[2]
                wrapper = (
                    "https://click." + host + "/track?target=" + quote(tagged, safe="")
                )
                (post,) = extract(card(wrapper))
                self.assertEqual(
                    (post.source, post.url, post.location), (board, url, "Shah Alam")
                )
                self.assertEqual(post.raw_text, "Jurutera Perisian Junior")
                self.assertNotIn("private", str(post))
                for invalid in (
                    url.replace(host, host + ".invalid"),
                    url.replace("https:", "http:"),
                    url.replace(host, "user@" + host),
                    url.replace(host, host + ":8080"),
                ):
                    self.assertEqual(list(extract(card(invalid))), [])
        self.assertFalse(list(extract(card("https://my.hiredly.com/jobs/unsubscribe"))))
        self.assertFalse(
            list(extract(card(LINKS["JobStreet"], "Your name person@example.test")))
        )

    def test_local_files_multipart_plaintext_age_and_application_receipts(self):
        self.message("dual", card(LINKS["JobStreet"]) + card(LINKS["Hiredly"]), True)
        self.message("plain", "Pembangun Web\n" + LINKS["LinkedIn"])
        self.message(
            "old",
            card(LINKS["MYFutureJobs"]),
            True,
            date="Fri, 10 May 2024 10:00:00 +0800",
        )
        self.message(
            "receipt",
            card(LINKS["MYFutureJobs"]),
            True,
            subject="Permohonan anda telah diterima",
        )
        (self.root / "oversize.eml").write_bytes(b"x" * 4_000_001)
        sources = self.config.sources.enabled(["frontend"], "malaysia")
        with patch.object(providers, "auth") as auth, self.assertLogs(
            "pursuit.scanner", level="WARNING"
        ):
            jobs = [job for source in sources for job in source.fetch()]
        auth.assert_not_called()
        self.assertEqual([j.source for j in jobs], ["JobStreet", "Hiredly", "LinkedIn"])
        self.assertEqual(jobs[-1].title, "Pembangun Web")
        self.assertEqual(len(self.config.sources.enabled(["frontend"], "hiredly")), 1)

    def test_gmail_queries_scoped_per_board(self):
        self.config.sources.malaysia.gmail = True
        for board in BOARDS:
            with self.subTest(board=board), patch.object(
                providers, "auth", return_value={}
            ), patch.object(providers, "get") as get:
                payload = {
                    "mimeType": "text/html",
                    "headers": [{"name": "Subject", "value": "Malaysia jobs"}],
                    "body": {
                        "data": base64.urlsafe_b64encode(
                            card(LINKS[board]).encode()
                        ).decode()
                    },
                }
                get.side_effect = [
                    {"messages": [{"id": "fixture"}]},
                    {"payload": payload},
                ]
                (source,) = self.config.sources.enabled(["frontend"], board)
                self.assertEqual([job.source for job in source.fetch()], [board])
                q = get.call_args_list[0].kwargs["params"]["q"]
                self.assertIn(providers.ALERT_QUERIES[board], q)
                self.assertIn("newer_than:30d", q)
                get.side_effect = TimeoutError
                with self.assertRaises(TimeoutError):
                    list(source.fetch())

    def test_malaysia_cli_to_csv_and_review_without_network(self):
        for board, url in LINKS.items():
            self.message(board, card(url), True)
        self.message("duplicate", card(LINKS["JobStreet"] + "?ref=mail"), True)
        self.config.output.csv_path = str(self.root / "jobs.csv")
        self.config.output.sqlite_path = str(self.root / "seen.db")
        model = Mock(side_effect=simulated)
        with patch.object(Config, "load", return_value=self.config), patch(
            "main.Classifier", return_value=model
        ), patch.dict(
            os.environ, OPENAI_API_KEY="test", PURSUIT_HOME=str(self.root)
        ), patch.object(
            store, "PG", None
        ), patch.object(
            providers, "auth"
        ) as auth:
            for _ in range(2):
                self.assertEqual(
                    main(["--source", "malaysia", "--csv-only", "--pursuit"]), 0
                )
            rows = store.snapshot()["jobs"]
        auth.assert_not_called()
        self.assertEqual(model.call_count, 4)
        self.assertEqual(len(rows), 4)
        self.assertTrue(
            all(j["review"] and j["partial"] and not j["email"] for j in rows)
        )
        with (self.root / "jobs.csv").open(encoding="utf-8-sig") as f:
            self.assertEqual({row["source"] for row in csv.DictReader(f)}, set(LINKS))

    def test_bilingual_hiring_and_false_positives(self):
        positive = [
            "Jawatan kosong! Jurutera Perisian Junior di Kuala Lumpur.",
            "Kami sedang mencari pembangun perisian. Graduan baharu dialu-alukan.",
            "Kerja kosong sebagai pembangun laman sesawang di Penang.",
            "We are hiring a back-end developer. Lepasan universiti digalakkan memohon.",
            "Kami cari front end developer untuk team kami.",
            "Pengambilan pekerja untuk Pembangun bahagian hadapan.",
        ]
        negative = [
            "Saya graduan baharu sedang mencari kerja sebagai jurutera perisian",
            "Sy cari peluang pekerjaan sebagai frontend developer",
            "Kursus pembangun web untuk graduan baru",
            "Jurutera Perisian Kanan",
            "Backend developer. Jawatan telah diisi.",
            "Looking for a new role as a software engineer",
            "Jawatan kosong! Kami sedang mencari juruwang.",
            "Kami sedang mencari jurutera perisian. Permohonan sudah ditutup.",
        ]
        from sources.base import JobPost

        for expected, texts in [(True, positive), (False, negative)]:
            for text in texts:
                post = JobPost(
                    "threads",
                    "1",
                    None,
                    None,
                    None,
                    text,
                    "https://example.org/job",
                    None,
                )
                self.assertEqual(candidate(post, self.config.search), expected, text)
        self.assertEqual(role_text("Jurutera Perisian"), "software engineer")
        self.assertEqual(
            signals(positive[1]), ["hiring language", "entry-level language"]
        )
        (thread,) = self.config.sources.enabled(self.config.search.keywords, "threads")
        self.assertIn("jurutera perisian", thread.keywords)
