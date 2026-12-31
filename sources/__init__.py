"""Typed YAML settings and the registry of independent source instances."""

from pathlib import Path

import yaml
from pydantic import BaseModel, ConfigDict, Field, model_validator

from .base import JobSource
from .html_watch_source import HTMLWatchSource
from .job_board_api_source import ArbeitnowSource
from .malaysia_source import BOARDS, AlertFolder, MalaysiaSource
from .rss_source import RSSSource
from .threads_source import ThreadsSource


class Settings(BaseModel):
    model_config = ConfigDict(
        extra="forbid", strict=True, str_strip_whitespace=True, str_min_length=1
    )


class Search(Settings):
    keywords: list[str] = Field(min_length=1, max_length=100)
    target_roles: list[str] = []
    preferred_locations: list[str]
    exclude_terms: list[str]
    min_confidence: float = Field(ge=0, le=1)


class Threads(Settings):
    enabled: bool = False
    max_per_keyword: int = Field(default=20, ge=1, le=100)
    extra_keywords: list[str] = []


class Malaysia(Settings):
    enabled: bool = False
    directory: str = "private/alerts"
    gmail: bool = False
    providers: list[str] = Field(default_factory=lambda: list(BOARDS), min_length=1)
    max_messages: int = Field(default=50, ge=1, le=100)

    @model_validator(mode="after")
    def known_boards(self) -> "Malaysia":
        if not set(self.providers).issubset(BOARDS):
            raise ValueError("Unsupported Malaysian job board")
        return self


class Feed(Settings):
    enabled: bool
    name: str
    url: str


class Page(Feed):
    item_selector: str
    title_selector: str
    link_selector: str


class Board(Settings):
    enabled: bool = False
    provider: str = "arbeitnow"
    max_results: int = Field(default=30, ge=1, le=100)


class Sources(Settings):
    threads: Threads = Threads()
    malaysia: Malaysia = Malaysia()
    rss_feeds: list[Feed] = []
    job_board_api: Board = Board()
    career_pages: list[Page] = []

    def enabled(self, keywords: list[str], only: str | None) -> list[JobSource]:
        entries: list[tuple[str, JobSource]] = []
        my = self.malaysia
        if my.enabled:
            folder = AlertFolder(Path(my.directory), my.max_messages)
            for name in my.providers:
                entries.append(("malaysia", MalaysiaSource(name, folder, my.gmail)))
        if self.threads.enabled:
            terms = list(dict.fromkeys(keywords + self.threads.extra_keywords))
            if len(terms) > 100:
                raise ValueError("Threads accepts up to 100 search terms")
            entries.append(
                ("threads", ThreadsSource(terms, self.threads.max_per_keyword))
            )
        for feed in self.rss_feeds:
            if feed.enabled:
                entries.append(("rss", RSSSource(feed.name, feed.url)))
        if self.job_board_api.enabled:
            if self.job_board_api.provider != "arbeitnow":
                raise ValueError("Unknown board provider")
            entries.append(
                ("job_board_api", ArbeitnowSource(self.job_board_api.max_results))
            )
        for page in self.career_pages:
            if page.enabled:
                entries.append(
                    (
                        "career_pages",
                        HTMLWatchSource(**page.model_dump(exclude={"enabled"})),
                    )
                )
        if len({s.name.casefold() for _, s in entries}) != len(entries):
            raise ValueError("Source names must be unique")
        return [
            s
            for group, s in entries
            if only is None or only.casefold() in (group, s.name.casefold())
        ]


class Output(Settings):
    csv_path: str
    sqlite_path: str

    @model_validator(mode="after")
    def distinct(self) -> "Output":
        if Path(self.csv_path).resolve() == Path(self.sqlite_path).resolve():
            raise ValueError("Use distinct CSV and SQLite files")
        return self


class Config(Settings):
    search: Search
    sources: Sources
    output: Output

    @classmethod
    def load(cls, path: Path) -> "Config":
        config = cls.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))
        config.sources.malaysia.directory = str(
            path.parent / config.sources.malaysia.directory
        )
        config.output.csv_path = str(path.parent / config.output.csv_path)
        config.output.sqlite_path = str(path.parent / config.output.sqlite_path)
        return config
