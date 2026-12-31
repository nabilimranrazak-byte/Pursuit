"""Discord payload formatting and bounded, rate-aware delivery."""

import math
import re
import time
from zlib import crc32

import requests

from classifier import Decision
from sources.base import TIMEOUT, JobPost

COLORS = {"threads": 0x8258ED, "we_work_remotely": 0x178466, "arbeitnow": 0x2563EB}


def embed(post: JobPost, result: Decision) -> dict:
    """Build the same mention-free payload for real delivery and offline previews."""

    def clean(text: str) -> str:
        text = re.sub(r"https?://\S+", "[see original]", text, flags=re.I)
        return re.sub(r"([\\*_~`|<>\[\]])", r"\\\1", " ".join(text.split()))[:400]

    fields = [
        ("Company", post.company or result.company),
        ("Location", post.location or result.location),
        ("Salary", result.salary),
        ("Apply", result.apply_method),
        ("Confidence", f"{result.confidence:.0%}"),
    ]
    item = {
        "title": clean(post.title or result.role or "Job opportunity")[:250],
        "url": post.url,
        "color": COLORS.get(post.source, crc32(post.source.encode()) & 0xFFFFFF),
        "description": clean(result.summary),
        "fields": [
            {"name": k, "value": clean(v), "inline": k != "Apply"}
            for k, v in fields
            if v and v.strip()
        ],
        "footer": {"text": f"Pursuit · {post.source}"[:200]},
    }
    return {"embeds": [item], "allowed_mentions": {"parse": []}}


class Discord:
    def __init__(self, url: str):
        if not re.fullmatch(
            r"https://(?:(?:canary|ptb)\.)?discord(?:app)?\.com/api/(?:v\d+/)?webhooks/\d+/[\w.-]+(?:\?[^#\s]*)?",
            url,
        ):
            raise ValueError("Invalid Discord webhook URL")
        self.url = url
        self.next_call = 0.0

    def __call__(self, post: JobPost, result: Decision) -> None:
        """Respect Discord's retry_after in seconds. Defer prolonged outages."""
        for attempt in range(4):
            wait = self.next_call - time.monotonic()
            if wait > 60:
                raise RuntimeError("Webhook cooling down")
            if wait > 0:
                time.sleep(wait)
            try:
                response = requests.post(
                    self.url,
                    json=embed(post, result),
                    params={"wait": "true"},
                    timeout=TIMEOUT,
                    allow_redirects=False,
                )
            finally:
                self.next_call = time.monotonic() + 0.5
            if 200 <= response.status_code < 300:
                return
            if response.status_code != 429:
                response.raise_for_status()
                raise RuntimeError("Unexpected webhook response")
            try:
                delay = float(response.json()["retry_after"])
            except (ValueError, KeyError, TypeError):
                delay = float(response.headers.get("Retry-After", 2**attempt))
            if not math.isfinite(delay):
                raise ValueError("Invalid retry delay")
            self.next_call = time.monotonic() + max(0.5, delay)
        raise RuntimeError("Discord rate limit")
