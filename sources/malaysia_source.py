"""Read opted-in Malaysian job alerts. Never visit a link from an email."""

import logging
import re
import time
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from email import policy
from email.parser import BytesParser
from functools import cached_property
from pathlib import Path

from backend import providers
from backend.bridge import canonical

from .base import JobPost, JobSource, published

BOARDS = ("JobStreet", "Hiredly", "LinkedIn", "MYFutureJobs")
LOG = logging.getLogger("pursuit.scanner")
MAX_AGE = 30 * 86400
PLACE = re.compile(
    r"\b(Kuala Lumpur|Shah Alam|Petaling Jaya|Subang Jaya|Cyberjaya|Puchong|Klang|"
    r"Selangor|Johor Bahru|Penang|Pulau Pinang|Putrajaya|Ipoh|Melaka|Sarawak|Sabah|"
    r"KLCC|KL|Malaysia|Remote|Kerja dari rumah|WFH)\b",
    re.I,
)


def extract(content: str) -> Iterable[JobPost]:
    """Forward only a short job label, recognized location and canonical URL."""
    for job in providers.alert_links(content):
        if job["source"] not in BOARDS:
            continue
        board, url = canonical(job["url"])
        title = " ".join(job["title"].split())
        if len(title) > 140 or re.search(
            r"@|https?:|unsubscribe|otpToken|[\x00-\x1f]", title, re.I
        ):
            continue
        # Only look for a city inside a single-link card. Never export the parent
        # element, message body, inbox subject, recipient or sender.
        text = job["body"] if len(job["body"]) <= 250 else title
        city = PLACE.search(text)
        yield JobPost(
            board, "", title, None, city[0] if city else None, title, url, None
        )


@dataclass
class AlertFolder:
    """Parse each local message once, even if several boards are enabled."""

    directory: Path
    max_messages: int

    @cached_property
    def posts(self) -> list[JobPost]:
        if not self.directory.exists():
            return []
        if not self.directory.is_dir() or self.directory.is_symlink():
            raise ValueError("Expected a local alert directory")
        posts = []
        files = [
            p
            for p in self.directory.iterdir()
            if p.suffix.casefold() == ".eml" and not p.is_symlink() and p.is_file()
        ]
        files.sort(key=lambda path: path.stat().st_mtime, reverse=True)
        for path in files[: self.max_messages]:
            try:
                stat = path.stat()
                if stat.st_size > 4_000_000:
                    LOG.warning("Skipped oversized EML")
                    continue
                with path.open("rb") as file:
                    message = BytesParser(policy=policy.default).parsebytes(
                        file.read(4_000_000)
                    )
                if providers.alert_subject(str(message.get("Subject", ""))) != "Alert":
                    continue
                received = published(str(message.get("Date", "")))
                timestamp = (
                    datetime.fromisoformat(received).timestamp()
                    if received
                    else stat.st_mtime
                )
                if not time.time() - MAX_AGE <= timestamp <= time.time() + 300:
                    continue
                part = message.get_body(preferencelist=("html", "plain"))
                if part:
                    posts.extend(extract(part.get_content()))
            except (OSError, ValueError, TypeError, LookupError, AttributeError) as exc:
                LOG.warning("Skipped malformed EML (%s)", type(exc).__name__)
        return posts


@dataclass
class MalaysiaSource(JobSource):
    """One board per source, using local exports and optional read-only Gmail."""

    name: str
    folder: AlertFolder
    gmail: bool

    def fetch(self) -> Iterable[JobPost]:
        yield from (post for post in self.folder.posts if post.source == self.name)
        if not self.gmail:
            return
        headers = providers.auth()
        query = (
            "newer_than:30d -in:spam -in:trash " + providers.ALERT_QUERIES[self.name]
        )
        response = providers.get(
            providers.GMAIL,
            headers=headers,
            params={"q": query, "maxResults": self.folder.max_messages},
        )
        for entry in response.get("messages", []):
            message = providers.get(
                providers.GMAIL + "/" + entry["id"], headers=headers
            )
            payload = message["payload"]
            subject = next(
                (
                    v["value"]
                    for v in payload.get("headers", [])
                    if v["name"].lower() == "subject"
                ),
                "",
            )
            if providers.alert_subject(subject) != "Alert":
                continue
            for content in providers.parts(payload):
                yield from (
                    post for post in extract(content) if post.source == self.name
                )
