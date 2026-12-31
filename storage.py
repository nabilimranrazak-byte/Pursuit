"""SQLite decision cache and durable per-destination delivery queue."""

import csv
import json
import os
import sqlite3
from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from dataclasses import asdict, dataclass
from pathlib import Path

from classifier import Decision
from sources.base import JobPost, url_key


@dataclass(frozen=True)
class Match:
    id: int
    post: JobPost
    result: Decision


class Store:
    def __init__(self, path: Path, search_key: str):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(path, timeout=30)
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS seen (
                id INTEGER PRIMARY KEY, source TEXT NOT NULL, source_id TEXT NOT NULL,
                url TEXT NOT NULL UNIQUE, post TEXT, decision TEXT, rejected_for TEXT,
                UNIQUE(source, source_id)
            );
            CREATE TABLE IF NOT EXISTS pending (
                lead INTEGER NOT NULL, destination TEXT NOT NULL,
                PRIMARY KEY(lead, destination)
            );
        """)
        self.search_key = search_key
        with self.db:
            # Reconsider rejected posts after search edits, never resend accepted jobs.
            self.db.execute("DELETE FROM seen WHERE rejected_for <> ?", (search_key,))

    def close(self) -> None:
        self.db.close()

    def seen(self, post: JobPost) -> bool:
        return (
            self.db.execute(
                "SELECT 1 FROM seen WHERE (source=? AND source_id=?) OR url=?",
                (post.source, post.source_id, url_key(post.url)),
            ).fetchone()
            is not None
        )

    def record(
        self, post: JobPost, result: Decision | None, destinations: Sequence[str]
    ) -> bool:
        """Only record completed decisions. A failed model request remains retryable."""
        with self.db:
            row = self.db.execute(
                """INSERT INTO seen(source,source_id,url,post,decision,rejected_for)
                   VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING""",
                (
                    post.source,
                    post.source_id,
                    url_key(post.url),
                    json.dumps(asdict(post)) if result else None,
                    result.model_dump_json() if result else None,
                    None if result else self.search_key,
                ),
            )
            if not row.rowcount:
                return False
            if result:
                self.db.executemany(
                    "INSERT INTO pending VALUES (?,?)",
                    [(row.lastrowid, name) for name in destinations],
                )
            return True

    @contextmanager
    def batch(self, source: str, destination: str, limit: int) -> Iterator[list[Match]]:
        """Serialize delivery and acknowledge only after this output succeeds."""
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            rows = self.db.execute(
                """SELECT id, post, decision FROM seen JOIN pending ON pending.lead=seen.id
                   WHERE source=? AND destination=? ORDER BY id LIMIT ?""",
                (source, destination, limit),
            )
            matches = [
                Match(
                    i, JobPost(**json.loads(post)), Decision.model_validate_json(data)
                )
                for i, post, data in rows
            ]
            yield matches
            self.db.executemany(
                "DELETE FROM pending WHERE lead=? AND destination=?",
                [(m.id, destination) for m in matches],
            )


COLUMNS = [
    "source",
    "source_id",
    "url",
    "posted_at",
    "title",
    "company",
    "location",
    "role",
    "salary",
    "apply_method",
    "summary",
    "confidence",
    "is_relevant_job",
]


def cell(value: object) -> str:
    """Keep imported text from being interpreted as a spreadsheet formula."""
    text = "" if value is None else str(value)
    return "'" + text if text.lstrip().startswith(("=", "+", "-", "@")) else text


def append_csv(path: Path, matches: list[Match]) -> None:
    """Recover if a previous process appended the CSV but missed its SQLite commit."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a+", newline="", encoding="utf-8-sig") as file:
        file.seek(0)
        reader = csv.DictReader(file)
        if reader.fieldnames is not None and reader.fieldnames != COLUMNS:
            raise ValueError("Unexpected CSV header")
        existing = {(r["source"], r["source_id"]) for r in reader}
        file.seek(0, os.SEEK_END)
        writer = csv.DictWriter(file, fieldnames=COLUMNS)
        if reader.fieldnames is None:
            writer.writeheader()
        for match in matches:
            p, d = match.post, match.result
            if (cell(p.source), cell(p.source_id)) in existing:
                continue
            fields = {
                **asdict(p),
                **d.model_dump(),
                "company": p.company or d.company,
                "location": p.location or d.location,
            }
            writer.writerow({k: cell(fields[k]) for k in COLUMNS})
        file.flush()
        os.fsync(file.fileno())
