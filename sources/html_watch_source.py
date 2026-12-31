"""Read a permitted server-rendered careers page using configured CSS selectors."""

from collections.abc import Iterable
from dataclasses import dataclass
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

from .base import TIMEOUT, JobPost, JobSource


@dataclass
class HTMLWatchSource(JobSource):
    name: str
    url: str
    item_selector: str
    title_selector: str
    link_selector: str

    def fetch(self) -> Iterable[JobPost]:
        response = requests.get(self.url, timeout=TIMEOUT)
        response.raise_for_status()
        page = BeautifulSoup(response.content, "html.parser")
        for item in page.select(self.item_selector):
            title = item.select_one(self.title_selector)
            link = item.select_one(self.link_selector)
            if (
                not title
                or not link
                or not link.get("href")
                or link["href"].startswith("#")
            ):
                continue
            try:
                yield JobPost(
                    self.name,
                    "",
                    title.get_text(" ", strip=True),
                    None,
                    None,
                    item.get_text(" ", strip=True),
                    urljoin(response.url, link["href"]),
                    None,
                )
            except ValueError:
                continue
