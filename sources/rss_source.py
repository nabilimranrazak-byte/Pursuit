"""RSS and Atom via a timed HTTP request, including We Work Remotely regions."""

import io
from collections.abc import Iterable
from dataclasses import dataclass
from urllib.parse import urljoin, urlsplit

import feedparser
import requests

from .base import TIMEOUT, JobPost, JobSource, plain, published


@dataclass
class RSSSource(JobSource):
    name: str
    url: str

    def fetch(self) -> Iterable[JobPost]:
        response = requests.get(self.url, timeout=TIMEOUT)
        response.raise_for_status()
        # File-like input prevents feedparser treating a response as a URL or filename.
        feed = feedparser.parse(io.BytesIO(response.content))
        if not feed.version or (feed.bozo and not feed.entries):
            raise ValueError("Invalid RSS/Atom response")
        for item in feed.entries:
            if not item.get("link"):
                continue
            title = plain(item.get("title", ""))
            company = item.get("company")
            if urlsplit(self.url).hostname == "weworkremotely.com" and ": " in title:
                company, title = title.split(": ", 1)
            body = (item.get("content") or [{}])[0].get("value") or item.get(
                "summary", ""
            )
            try:
                yield JobPost(
                    self.name,
                    str(item.get("id") or ""),
                    title or None,
                    company,
                    item.get("region") or item.get("location"),
                    plain(body) or title,
                    urljoin(self.url, item.link),
                    published(item.get("published") or item.get("updated")),
                )
            except ValueError:
                continue
