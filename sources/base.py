"""Provider boundary and shared, network-free normalization."""

from abc import ABC, abstractmethod
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from hashlib import sha256
from html import unescape

from bs4 import BeautifulSoup

from backend.urls import url_key

TIMEOUT = 25


def plain(value: str) -> str:
    """Handle ordinary HTML and HTML-encoded board descriptions."""
    return BeautifulSoup(unescape(value or ""), "html.parser").get_text(" ", strip=True)


def published(value: str | int | None) -> str | None:
    """Convert Unix seconds, ISO dates or feed timestamps to UTC when known."""
    if not value:
        return None
    try:
        if isinstance(value, int) or str(value).isdigit():
            date = datetime.fromtimestamp(int(value), timezone.utc)
        else:
            try:
                date = datetime.fromisoformat(str(value))
            except ValueError:
                date = parsedate_to_datetime(str(value))
        return (
            date.replace(tzinfo=date.tzinfo or timezone.utc)
            .astimezone(timezone.utc)
            .isoformat()
        )
    except (ValueError, TypeError, OverflowError, OSError):
        return None


@dataclass(frozen=True)
class JobPost:
    source: str
    source_id: str
    title: str | None
    company: str | None
    location: str | None
    raw_text: str
    url: str
    posted_at: str | None

    def __post_init__(self) -> None:
        key = url_key(self.url)
        if not self.source_id:
            object.__setattr__(self, "source_id", sha256(key.encode()).hexdigest())
        if not self.raw_text.strip() and not self.title:
            raise ValueError("Empty listing")


class JobSource(ABC):
    """One independently enabled source. Failures are isolated by the runner."""

    name: str

    @abstractmethod
    def fetch(self) -> Iterable[JobPost]:
        """Yield normalized public vacancies without classifying or saving them."""
