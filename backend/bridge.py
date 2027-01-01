"""Read-only Gmail connector handoff. Accept job fields, never MIME or credentials."""

import json
import re
import time
from collections import Counter
from urllib.parse import urlsplit, parse_qs
from pathlib import Path

from .store import ROOT, db, event, rules
from .providers import vacancy

SOURCES = ("LinkedIn", "Indeed", "JobStreet", "MYFutureJobs", "Hiredly")
BATCH = ROOT / "private" / "gmail-batch.json"


def canonical(raw):
    if not isinstance(raw, str) or re.search(r"[\x00-\x20\\]", raw):
        raise ValueError("Malformed listing link")
    u = urlsplit(raw)
    if (
        u.scheme != "https"
        or not u.hostname
        or u.username is not None
        or u.port not in (None, 443)
    ):
        raise ValueError("Not a job URL")
    host = u.hostname
    path = u.path
    if host in ("hiredly.com", "www.hiredly.com", "my.hiredly.com"):
        m = re.fullmatch(r"/jobs/([a-zA-Z0-9_-]{3,220})/?", path)
        if m and m[1].lower() not in {"search", "login", "unsubscribe"}:
            return "Hiredly", "https://my.hiredly.com/jobs/" + m[1]
    if host in ("linkedin.com", "www.linkedin.com", "my.linkedin.com"):
        m = re.fullmatch(r"/(?:comm/)?jobs/view/(?:[\w-]+-)?(\d{6,18})/?", path)
        if m:
            return "LinkedIn", "https://www.linkedin.com/jobs/view/" + m[1] + "/"
    if host in ("indeed.com", "www.indeed.com", "my.indeed.com", "malaysia.indeed.com"):
        key = parse_qs(u.query).get("jk", [""])[0]
        if re.fullmatch("[0-9a-fA-F]{16}", key):
            return "Indeed", "https://malaysia.indeed.com/viewjob?jk=" + key.lower()
    if host in ("my.jobstreet.com", "www.jobstreet.com.my", "jobstreet.com.my"):
        m = re.fullmatch(r"/job/(\d{5,16})/?", path)
        if m:
            return "JobStreet", "https://my.jobstreet.com/job/" + m[1]
    if host == "myfuturejobs.gov.my" or host.endswith(".myfuturejobs.gov.my"):
        if host == "candidates.myfuturejobs.gov.my" and path.rstrip("/") in (
            "/match-jobs/description",
            "/search-jobs/description",
        ):
            ids = parse_qs(u.query, keep_blank_values=True).get("jobId", [])
            if len(ids) != 1 or not re.fullmatch(r"[a-fA-F0-9]{32}", ids[0]):
                raise ValueError("Invalid candidate portal job ID")
            return "MYFutureJobs", f"https://{host}{path.rstrip('/')}?jobId={ids[0]}"
        target = (
            path if not u.fragment else "/#/" + u.fragment.lstrip("/").split("?")[0]
        )
        if re.fullmatch(
            r"/(?:#/)?(?:[\w-]+/)*(?:job[s]?|job-?details?|vacanc(?:y|ies)|job-?seeker/job)/[\w-]{4,}/?",
            target,
            re.I,
        ):
            return "MYFutureJobs", "https://" + host + target
    raise ValueError("Unsupported link")


def normalize(row, now):
    source, url = canonical(row["url"])
    received = int(row["received"])
    if not now - 30 * 86400000 <= received <= now + 300000:
        raise ValueError("Outside import window")
    fields = [
        str(row.get(k) or "").strip() for k in ("title", "company", "city", "body")
    ]
    if not fields[0] or any(
        re.search(r"https?:|@|unsubscribe|otpToken|[\x00-\x08]", v, re.I)
        for v in fields
    ):
        raise ValueError("Unexpected content")
    title, company, city, body = fields
    j = vacancy(
        title, company or "Verify employer", city, body[:800] or title, source, url
    )
    j.update(
        review=True,
        partial=True,
        origin="Gmail",
        time=received,
        received=received,
        expires=received + 30 * 86400000,
    )
    return j


def ingest(rows):
    now = int(time.time() * 1000)
    clean = {}
    skipped = 0
    for row in rows:
        try:
            j = normalize(row, now)
        except (KeyError, TypeError, ValueError):
            skipped += 1
            continue
        if j["url"] not in clean or j["time"] > clean[j["url"]]["time"]:
            clean[j["url"]] = j
    parsed = rules(listings=list(clean.values())) if clean else []
    added = Counter()
    with db() as s:
        indexed = {j["url"]: j for j in s["jobs"] if j.get("url")}
        for j in parsed:
            old = indexed.get(j["url"])
            if old:
                if old.get("origin") == "Gmail" and j["time"] > old.get("received", 0):
                    old["received"] = j["received"]
                    if old.get("partial"):
                        old["expires"] = j["expires"]
                continue
            added[j["source"]] += 1
            s["jobs"].append(j)
        totals = Counter(
            j["source"]
            for j in s["jobs"]
            if j.get("origin") == "Gmail" and (j.get("expires") or now + 1) > now
        )
        result = dict(
            time=now,
            new=sum(added.values()),
            counts={k: totals[k] for k in SOURCES},
            skipped=skipped,
        )
        s["gmailSync"] = result
        if result["new"]:
            from .agent import changed

            changed(s)
        event(
            s, f"Gmail · {result['new']} new alerts · {sum(totals.values())} tracked", 0
        )
    return result


if __name__ == "__main__":
    if BATCH.is_symlink() or BATCH.stat().st_size > 4000000:
        raise ValueError("Invalid batch")
    batch = json.loads(BATCH.read_text(encoding="utf8"))
    if not isinstance(batch, list):
        raise ValueError("Expected a list")
    print(json.dumps(ingest(batch)))
    BATCH.write_text("[]", encoding="utf8")
