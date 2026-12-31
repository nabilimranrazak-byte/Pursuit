"""Keyword search through the public Threads Search Scraper on Apify."""

import os
from collections.abc import Iterable
from dataclasses import dataclass
from urllib.parse import urlsplit

import requests

from .base import TIMEOUT, JobPost, JobSource, published

API = "https://api.apify.com/v2"
ACTOR = "scraping_solutions~threads-search-scraper"


@dataclass
class ThreadsSource(JobSource):
    keywords: list[str]
    max_per_keyword: int = 20
    name = "threads"

    def fetch(self) -> Iterable[JobPost]:
        token = os.getenv("APIFY_TOKEN")
        if not token:
            raise ValueError("Missing APIFY_TOKEN")
        headers = {"Authorization": f"Bearer {token}"}
        # Start exactly once. Retrying a timed-out POST could create a second paid run.
        response = requests.post(
            f"{API}/acts/{ACTOR}/runs",
            headers=headers,
            timeout=TIMEOUT,
            params={"waitForFinish": 15, "timeout": 180},
            json={
                "mode": "keyword",
                "keywords": self.keywords,
                "sort": "recent",
                "maxResultsPerInput": self.max_per_keyword,
            },
            allow_redirects=False,
        )
        response.raise_for_status()
        run = response.json()["data"]
        for _ in range(12):
            if run["status"] not in {"READY", "RUNNING"}:
                break
            response = requests.get(
                f"{API}/actor-runs/{run['id']}",
                headers=headers,
                timeout=TIMEOUT,
                params={"waitForFinish": 15},
            )
            response.raise_for_status()
            run = response.json()["data"]
        if run["status"] != "SUCCEEDED":
            raise RuntimeError("Threads run did not complete")
        response = requests.get(
            f"{API}/datasets/{run['defaultDatasetId']}/items",
            headers=headers,
            timeout=TIMEOUT,
            params={
                "clean": "true",
                "limit": len(self.keywords) * self.max_per_keyword,
            },
        )
        response.raise_for_status()
        rows = response.json()
        if not isinstance(rows, list):
            raise ValueError("Expected dataset items")
        for row in rows:
            try:
                url = row["postUrl"]
                if urlsplit(url).hostname not in {
                    "www.threads.com",
                    "threads.com",
                    "www.threads.net",
                    "threads.net",
                }:
                    continue
                yield JobPost(
                    self.name,
                    str(row.get("postId") or ""),
                    None,
                    None,
                    None,
                    row["text"],
                    url,
                    published(row.get("publishedAt")),
                )
            except (KeyError, ValueError, TypeError, AttributeError):
                continue
