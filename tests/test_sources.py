"""Synthetic success and failure responses for each provider."""

import os
import unittest
from unittest.mock import Mock, patch

import requests

from sources import ArbeitnowSource, HTMLWatchSource, RSSSource, ThreadsSource
from sources.base import url_key


def response(data=None, body=b""):
    result = Mock(url="https://example.org/careers/", content=body)
    result.json.return_value = data
    return result


class SourceTests(unittest.TestCase):
    @patch("requests.get")
    def test_rss_and_atom(self, get):
        get.return_value = response(body=b"""<rss version="2.0"><channel><item>
           <guid isPermaLink="false">posting-1</guid><title>Demo: Backend Developer</title>
           <description>&lt;p&gt;Remote work&lt;/p&gt;</description><region>USA Only</region>
           <pubDate>Wed, 10 Jun 2026 06:00:00 +0000</pubDate>
           <link>https://example.org/job/46</link></item></channel></rss>""")
        rss = RSSSource("wwr", "https://weworkremotely.com/remote-jobs.rss")
        (post,) = rss.fetch()
        self.assertEqual(
            (post.source_id, post.company, post.title),
            ("posting-1", "Demo", "Backend Developer"),
        )
        self.assertEqual((post.raw_text, post.location), ("Remote work", "USA Only"))
        self.assertEqual(post.posted_at, "2026-06-10T06:00:00+00:00")
        self.assertEqual(get.call_args.kwargs["timeout"], 25)
        get.return_value = response(body=b"""<feed xmlns="http://www.w3.org/2005/Atom">
           <entry><id>abc</id><title>Frontend</title><link href="/jobs/1"/>
           <content type="html">&lt;b&gt;Hiring&lt;/b&gt;</content></entry></feed>""")
        (atom,) = RSSSource("atom", "https://example.org/feed").fetch()
        self.assertEqual(
            (atom.url, atom.raw_text), ("https://example.org/jobs/1", "Hiring")
        )
        get.return_value = response(body=b"<html>Access denied</html>")
        with self.assertRaises(ValueError):
            list(rss.fetch())

    @patch("requests.get")
    def test_board(self, get):
        row = dict(
            slug="job",
            title="Web Developer",
            company_name="Demo",
            location="Berlin",
            remote=True,
            url="https://example.org/web",
            description="&lt;div&gt;Frontend&lt;/div&gt;",
            created_at=1735689600,
        )
        get.return_value = response({"data": [row, row]})
        (job,) = ArbeitnowSource(1).fetch()
        self.assertEqual(
            (job.source, job.source_id, job.location, job.raw_text),
            ("arbeitnow", "job", "Remote (Berlin)", "Frontend"),
        )
        self.assertTrue(job.posted_at.startswith("2025-01-01"))
        get.return_value = response({"data": "error"})
        with self.assertRaises(ValueError):
            list(ArbeitnowSource().fetch())

    @patch("requests.get")
    def test_css(self, get):
        page = HTMLWatchSource(
            "careers", "https://example.org/careers/", "article", "h3", "a"
        )
        get.return_value = response(body=b"""
          <article><h3>Broken</h3></article>
          <article><h3>Ignore</h3><a href="javascript:alert(1)">Apply</a></article>
          <article><h3>Engineer</h3><a href="job">Apply</a></article>""")
        (post,) = page.fetch()
        self.assertEqual(post.url, "https://example.org/careers/job")
        self.assertEqual(len(post.source_id), 64)
        get.side_effect = requests.Timeout
        with self.assertRaises(requests.Timeout):
            list(page.fetch())

    @patch.dict(os.environ, APIFY_TOKEN="fixture")
    @patch("requests.get")
    @patch("requests.post")
    def test_threads_poll_dataset_and_failed_run(self, start, get):
        src = ThreadsSource(["frontend"], 2)
        start.return_value = response({"data": {"status": "RUNNING", "id": "abc"}})
        get.side_effect = [
            response({"data": {"status": "SUCCEEDED", "defaultDatasetId": "123"}}),
            response(
                [
                    {
                        "postId": 57,
                        "text": "Hiring frontend",
                        "postUrl": "https://www.threads.com/@example/post/xx",
                        "publishedAt": "2026-06-10T05:00:00Z",
                    },
                    {"text": "no URL"},
                ]
            ),
        ]
        (job,) = src.fetch()
        self.assertEqual(
            (job.source, job.source_id, job.raw_text),
            ("threads", "57", "Hiring frontend"),
        )
        self.assertEqual(start.call_args.kwargs["json"]["maxResultsPerInput"], 2)
        self.assertEqual(
            start.call_args.kwargs["headers"]["Authorization"], "Bearer fixture"
        )
        self.assertNotIn("fixture", start.call_args.args[0])
        start.return_value = response({"data": {"status": "FAILED"}})
        with self.assertRaises(RuntimeError):
            list(src.fetch())
        self.assertEqual(get.call_count, 2)

    def test_url_identity(self):
        self.assertEqual(
            url_key("https://EXAMPLE.org:443/jobs/?utm_medium=a&b=2&a=1#apply"),
            url_key("http://example.org/jobs?a=1&b=2"),
        )
        self.assertNotEqual(
            url_key("https://example.org/view?jk=A"),
            url_key("https://example.org/view?jk=B"),
        )
        self.assertNotEqual(
            url_key("https://example.org/#/jobs/1"),
            url_key("https://example.org/#/jobs/2"),
        )
        for url in [
            "file:///tmp",
            "https://user@example.org",
            "https://",
            "https://bad host/a",
        ]:
            with self.assertRaises(ValueError):
                url_key(url)
