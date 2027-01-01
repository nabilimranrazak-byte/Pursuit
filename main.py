"""One discovery pass. Schedule repeated runs with your OS scheduler."""

import argparse
import json
import logging
import os
from collections.abc import Callable, Iterable
from contextlib import closing
from dataclasses import asdict, dataclass, replace
from hashlib import sha256
from pathlib import Path

import yaml
from dotenv import load_dotenv
from pydantic import ValidationError

from classifier import Classifier, Decision, candidate
from notifier import Discord, embed
from sources import Config
from sources.base import JobPost, JobSource, url_key
from storage import Store, append_csv

LOG = logging.getLogger("pursuit.scanner")


@dataclass
class Counts:
    fetched: int = 0
    duplicates_skipped: int = 0
    keyword_filtered: int = 0
    llm_matched: int = 0
    csv_exported: int = 0
    notified: int = 0
    imported: int = 0
    errors: int = 0

    def error(self, name: str, stage: str, exc: Exception) -> None:
        self.errors += 1
        # HTTP exceptions may contain a webhook secret, token or listing text.
        LOG.error("%s %s failed (%s)", name, stage, type(exc).__name__)


def examples(name: str) -> Iterable[JobPost]:
    """Synthetic input exercises all four decisions without contacting a provider."""
    title, city = {
        "JobStreet": ("Jurutera Perisian Junior", "Kuala Lumpur"),
        "Hiredly": ("Pembangun Web", "Cyberjaya"),
        "LinkedIn": ("Frontend Developer", "Selangor"),
        "MYFutureJobs": ("Pembangun Perisian", "Shah Alam"),
        "threads": ("Junior Software Developer", "Shah Alam"),
        "arbeitnow": ("Backend Developer", "Remote"),
    }.get(name, ("Frontend Developer", "Kuala Lumpur"))
    post = JobPost(
        name,
        "sample",
        title,
        "Example Studio",
        city,
        (
            f"Jawatan kosong di {city}. Kami sedang mencari {title}. Graduan baharu dialu-alukan."
            if name in {"JobStreet", "Hiredly", "MYFutureJobs"}
            else f"Hiring a {title} in {city}. Fresh graduates welcome."
        ),
        f"https://example.org/jobs/{name}",
        None,
    )
    yield post
    yield replace(post, source_id="repost", url=post.url + "?utm_source=demo")
    yield replace(
        post, source_id="excluded", title="Senior " + title, url=post.url + "-senior"
    )
    yield replace(
        post,
        source_id="unclear",
        raw_text="Possible vacancy",
        url=post.url + "-unclear",
    )


def simulated(post: JobPost) -> Decision:
    return Decision(
        is_relevant_job=True,
        confidence=0.4 if post.source_id == "unclear" else 0.94,
        role=post.title,
        company=post.company,
        location=post.location,
        salary=None,
        apply_method=None,
        summary=post.raw_text.split(".")[0] + ".",
    )


def collect(
    source: JobSource,
    config: Config,
    classify: Callable[[JobPost], Decision],
    store: Store | None,
    destinations: list[str],
    counts: Counts,
) -> None:
    """Classify once per identity. In preview mode both identity sets are in memory."""
    ids: set[tuple[str, str]] = set()
    urls: set[str] = set()
    items = source.fetch() if store else examples(source.name)
    for post in items:
        counts.fetched += 1
        if store:
            duplicate = store.seen(post)
        else:
            key, identity = url_key(post.url), (post.source, post.source_id)
            duplicate = identity in ids or key in urls
            ids.add(identity)
            urls.add(key)
        if duplicate:
            counts.duplicates_skipped += 1
            continue
        result = None
        if not candidate(post, config.search):
            counts.keyword_filtered += 1
        else:
            try:
                decision = classify(post)
                if decision.matches(config.search):
                    result = decision
            except Exception as exc:
                counts.error(source.name, "classification", exc)
                continue
        if store:
            if not store.record(post, result, destinations):
                counts.duplicates_skipped += 1
                continue
        elif result and "discord" in destinations:
            print(json.dumps(embed(post, result), indent=2))
        if result:
            counts.llm_matched += 1


def deliver(
    name: str,
    store: Store,
    config: Config,
    destinations: list[str],
    discord: Discord | None,
    counts: Counts,
) -> None:
    """Drain saved work even if this source is currently unavailable."""
    for destination in destinations:
        try:
            while True:
                size = 1 if destination == "discord" else 100
                with store.batch(name, destination, size) as batch:
                    if not batch:
                        break
                    if destination == "csv":
                        append_csv(Path(config.output.csv_path), batch)
                        counts.csv_exported += len(batch)
                    elif destination == "pursuit":
                        from discovery import publish

                        counts.imported += publish(batch)
                    elif discord:
                        discord(batch[0].post, batch[0].result)
                        counts.notified += 1
        except Exception as exc:
            counts.error(name, destination + " delivery (queued for retry)", exc)


def run(
    config: Config,
    sources: list[JobSource],
    classify: Callable[[JobPost], Decision],
    store: Store | None,
    discord: Discord | None,
    destinations: list[str],
) -> int:
    failed = False
    for source in sources:
        counts = Counts()
        try:
            collect(source, config, classify, store, destinations, counts)
        except Exception as exc:
            counts.error(source.name, "collection", exc)
        if store:
            deliver(source.name, store, config, destinations, discord, counts)
        LOG.info(
            "%s %s",
            source.name,
            " ".join(f"{key}={value}" for key, value in asdict(counts).items()),
        )
        failed |= counts.errors > 0
    return int(failed)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--config", type=Path, default=Path(__file__).with_name("config.yaml")
    )
    parser.add_argument(
        "--source",
        help="malaysia, jobstreet, hiredly, linkedin, myfuturejobs, threads, rss, job_board_api, career_pages or a configured name",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview fixtures offline without writing any output",
    )
    parser.add_argument(
        "--csv-only",
        action="store_true",
        help="Do not queue or send Discord notifications",
    )
    parser.add_argument(
        "--pursuit",
        action="store_true",
        help="Also import new matches into the private workspace",
    )
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    load_dotenv(args.config.with_name(".env"), override=False)
    try:
        config = Config.load(args.config)
        sources = config.sources.enabled(config.search.keywords, args.source)
    except ValidationError as exc:
        parser.error(
            "Invalid config: "
            + ", ".join(".".join(map(str, e["loc"])) for e in exc.errors())
        )
    except (OSError, yaml.YAMLError) as exc:
        parser.error(f"Cannot read config ({type(exc).__name__})")
    except ValueError as exc:
        parser.error(str(exc))
    if not sources:
        parser.error("No enabled source matches the selection")
    destinations = ["csv"]
    if not args.csv_only:
        destinations.append("discord")
    if args.pursuit:
        destinations.append("pursuit")
    if args.dry_run:
        LOG.info("Offline preview with simulated decisions. No files or notifications.")
        return run(config, sources, simulated, None, None, destinations)
    if not os.getenv("OPENAI_API_KEY"):
        parser.error("Set OPENAI_API_KEY in .env or try --dry-run")
    if any(s.name == "threads" for s in sources) and not os.getenv("APIFY_TOKEN"):
        if len(sources) == 1:
            parser.error("Set APIFY_TOKEN to search Threads")
        LOG.warning("Skipping Threads because APIFY_TOKEN is missing")
        sources = [s for s in sources if s.name != "threads"]
    try:
        discord = (
            None if args.csv_only else Discord(os.getenv("DISCORD_WEBHOOK_URL", ""))
        )
    except ValueError:
        parser.error("Set DISCORD_WEBHOOK_URL or use --csv-only")
    classify = Classifier(config.search)
    key = sha256(config.search.model_dump_json().encode()).hexdigest()
    with closing(Store(Path(config.output.sqlite_path), key)) as store:
        return run(config, sources, classify, store, discord, destinations)


if __name__ == "__main__":
    raise SystemExit(main())
