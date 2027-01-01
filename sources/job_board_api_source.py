"""Structured board adapters. Preserve location even for remote listings."""

from collections.abc import Iterable
from dataclasses import dataclass

import requests

from .base import TIMEOUT, JobPost, JobSource, plain, published


@dataclass
class ArbeitnowSource(JobSource):
    max_results: int = 30
    name = "arbeitnow"

    def fetch(self) -> Iterable[JobPost]:
        response = requests.get(
            "https://www.arbeitnow.com/api/job-board-api", timeout=TIMEOUT
        )
        response.raise_for_status()
        rows = response.json()["data"]
        if not isinstance(rows, list):
            raise ValueError("Unexpected Arbeitnow response")
        for row in rows[: self.max_results]:
            try:
                location = row.get("location") or ""
                if row.get("remote"):
                    location = f"Remote ({location})" if location else "Remote"
                yield JobPost(
                    self.name,
                    str(row.get("slug") or ""),
                    row["title"],
                    row.get("company_name"),
                    location or None,
                    plain(row["description"]),
                    row["url"],
                    published(row.get("created_at")),
                )
            except (KeyError, ValueError, TypeError, AttributeError):
                continue
