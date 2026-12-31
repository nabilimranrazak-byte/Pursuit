"""Private review agent. No access to a submission transport."""

import time
from datetime import datetime, timezone, timedelta
from .store import db, event, rules


def changed(s):
    a = s.get("agent")
    if a and a.get("enabled"):
        a["dirty"] = True
        a["revision"] = a.get("revision", 0) + 1


def run(source, force=False):
    now = int(time.time() * 1000)
    day = datetime.now(timezone(timedelta(hours=8))).date().isoformat()
    with db() as s:
        a = s.get("agent", {})
        if (
            not a.get("enabled")
            or a.get("until", 0) > now
            or (not force and not a.get("dirty"))
        ):
            return False
        if s.get("scan", {}).get("until", 0) > time.time() and source != "Scan":
            changed(s)
            return False
        revision = a.get("revision", 0)
        a.update(until=now + 180000, dirty=False)
        p = s["profile"]
        event(s, "Agent · ranking opportunities", 0)
    try:
        jobs = [
            j
            for j in s["jobs"]
            if j.get("stage")
            or j.get("vote")
            or not j.get("expires")
            or j["expires"] > now
        ]
        matches = (
            rules(
                agent=True,
                state=dict(
                    jobs=jobs,
                    profile=p,
                    health=s.get("health", {}),
                    adaptive=s.get("adaptive", True),
                ),
            )
            if p["resume"].strip() and p["role"].strip()
            else []
        )
        with db() as w:
            a = w["agent"]
            if (
                a.get("until") != now + 180000
                or not a["enabled"]
                or a.get("revision", 0) != revision
                or w["profile"] != p
            ):
                return False
            taken = set(a.get("taken", [])) if a.get("day") == day else set()
            items = []
            added = 0
            for m in matches[:15]:
                item = {"id": m["id"]}
                draft = m.get("draft", "")
                if (
                    draft.strip()
                    and all(l in p["resume"].splitlines() for l in draft.splitlines())
                    and (m["id"] in taken or len(taken) < p["limit"])
                ):
                    item["draft"] = draft
                    added += int(m["id"] not in taken)
                    taken.add(m["id"])
                items.append(item)
            failed = sum(bool(v.get("error")) for v in w.get("health", {}).values())
            record = dict(
                time=now,
                source=source,
                checked=len(jobs),
                matched=len(matches),
                queued=len(items),
                drafts=added,
                failed=failed,
            )
            a.update(
                day=day,
                taken=sorted(taken),
                items=items,
                history=[record] + a.get("history", [])[:19],
            )
            event(
                w,
                f"Agent · {len(items)} for review · {added} new drafts · {failed} source errors",
                2,
            )
        return True
    except Exception:
        with db() as w:
            event(
                w,
                "Agent ranking failed · previous queue retained. Retry from Autopilot.",
            )
        raise
    finally:
        with db() as w:
            if w["agent"].get("until") == now + 180000:
                w["agent"].pop("until", None)


def refresh(source, force=False):
    try:
        return run(source, force)
    except Exception:
        return False
