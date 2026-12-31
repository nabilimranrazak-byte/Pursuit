"""Optional CLI handoff into Pursuit's private review workflow."""

import time
from datetime import datetime

from backend import agent, providers, store
from sources.base import url_key
from storage import Match

WINDOW = 30 * 86400000


def publish(matches: list[Match]) -> int:
    """Import recent HTTPS leads as incomplete evidence, preserving tracked jobs."""
    now = int(time.time() * 1000)
    rows = []
    for match in matches:
        post, result = match.post, match.result
        if not post.url.startswith("https://"):
            continue
        posted = (
            int(datetime.fromisoformat(post.posted_at).timestamp() * 1000)
            if post.posted_at
            else None
        )
        if posted and not now - WINDOW < posted <= now + 300000:
            continue
        title = post.title or result.role or "Verify role"
        job = providers.vacancy(
            title,
            post.company or result.company or "Verify employer",
            post.location or result.location or "",
            post.raw_text or title,
            post.source,
            post.url,
        )
        job.update(
            origin="Scanner",
            review=True,
            partial=True,
            email="",
            received=now,
            expires=(posted or now) + WINDOW,
            discovery={"confidence": result.confidence, "summary": result.summary},
        )
        if posted:
            job["posted"] = posted
        rows.append(job)
    if not rows:
        return 0
    # The shared parser sees listing text, never a generated salary or summary.
    parsed = store.rules(listings=rows)
    added = 0
    with store.db() as state:
        known = set()
        for job in state["jobs"]:
            if job.get("url"):
                try:
                    known.add(url_key(job["url"]))
                except ValueError:
                    continue
        for job in parsed:
            key = url_key(job["url"])
            if key in known:
                continue
            known.add(key)
            state["jobs"].insert(0, job)
            added += 1
        if added:
            agent.changed(state)
            store.event(state, f"Scanner · {added} new leads for manual review", 0)
    return added
