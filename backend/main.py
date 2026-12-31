import json, os, time
from .catalog import BOARDS, collect
from fastapi.middleware.gzip import GZipMiddleware
from contextlib import asynccontextmanager
import asyncio


from datetime import datetime, timezone, timedelta
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from .store import db, snapshot, event, rules, semantic, ROOT
from . import providers as provider
from . import personal
from . import agent


@asynccontextmanager
async def lifespan(app):
    async def loop():
        while True:
            await asyncio.sleep(60)
            try:
                s = await asyncio.to_thread(snapshot)
                if s.get("agent", {}).get("dirty"):
                    await asyncio.to_thread(agent.refresh, "Workspace")
                if (
                    not os.getenv("REDIS_URL")
                    and s.get("schedule")
                    and time.time() * 1000 - s.get("lastScan", 0) >= 21600000
                ):
                    await asyncio.to_thread(scan)
            except Exception:
                with db() as w:
                    event(w, "Scheduled scan failed · check sources")

    task = asyncio.create_task(loop())
    try:
        yield
    finally:
        if task:
            task.cancel()


app = FastAPI(title="Pursuit", version="1.2.0", lifespan=lifespan)
app.include_router(personal.router)
app.add_middleware(GZipMiddleware, minimum_size=2048)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
)


@app.middleware("http")
async def local_client(request: Request, call_next):
    if (
        request.url.path.startswith("/api/")
        and request.headers.get("X-Pursuit") != "local"
    ):
        return JSONResponse({"detail": "Local client required"}, 403)
    response = await call_next(request)
    if request.url.path.endswith(".mjs"):
        response.headers["Content-Type"] = "text/javascript"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Frame-Options"] = "DENY"
    return response


def require(condition, msg):
    if not condition:
        raise HTTPException(409, msg)


def find(s, id):
    j = next((j for j in s["jobs"] if j["id"] == id), None)
    require(j is not None, "Unknown job")
    return j


def validate(p, draft):
    lines = p["resume"].split("\n")
    return bool(draft.strip()) and all(
        not l.strip() or l in lines for l in draft.split("\n")
    )


def link_descriptions(s):
    """Enrich the response only. Ambiguous and withdrawn posts never supply evidence."""

    def key(j):
        return tuple(
            " ".join(j.get(k, "").casefold().split())
            for k in ("company", "title", "city")
        )

    now = time.time() * 1000
    index = {}
    for j in s["jobs"]:
        if (
            j.get("board") in BOARDS
            and j.get("url", "").startswith("https://")
            and j.get("body")
            and not j.get("partial")
            and (j.get("expires") or now + 1) > now
            and not s.get("health", {}).get(j["board"], {}).get("error")
        ):
            index.setdefault(key(j), []).append(j)
    for j in s["jobs"]:
        if (
            not j.get("partial")
            or not all(key(j))
            or j.get("company") == "Verify employer"
        ):
            continue
        matches = index.get(key(j), [])
        if len(matches) == 1:
            post = matches[0]
            j.update(
                {
                    k: post[k]
                    for k in ("body", "pay", "high", "work", "skills", "similarity")
                    if k in post
                }
            )
            j.update(evidenceUrl=post["url"], review=True, email="")


@app.get("/api/state")
def state():
    s = snapshot()
    s.pop("ledger", None)
    if "agent" in s:
        a = s["agent"]
        a["pending"] = a.pop("until", 0) > time.time() * 1000
        a.pop("taken", None)
    s.pop("gmailSeen", None)
    s["jobs"] = [
        j
        for j in s["jobs"]
        if j["stage"]
        or j.get("vote")
        or not j.get("expires")
        or j["expires"] > time.time() * 1000
    ]
    link_descriptions(s)
    s["catalog"] = BOARDS
    s["gmail"] = personal.connected()
    s["desktopClient"] = (personal.directory() / "client.json").exists()
    s["delivery"] = False
    s["locked"] = True
    s["scan"] = progress(s)
    return s


@app.post("/api/import-alert")
def import_alert(data: dict):
    import base64, email, email.policy

    require(
        isinstance(data.get("encoded"), str) and len(data["encoded"]) < 6000000,
        "Select an EML under 4 MB",
    )
    try:
        message = email.message_from_bytes(
            base64.b64decode(data["encoded"], validate=True),
            policy=email.policy.default,
        )
        part = message.get_body(preferencelist=("html", "plain"))
        content = (
            part.get_content()
            if part and provider.alert_subject(message.get("Subject", "")) == "Alert"
            else ""
        )
        rows = provider.alert_links(content)
    except Exception:
        raise HTTPException(400, "Could not read this message")
    require(rows, "No supported direct job links found. Paste the listing instead.")
    listings = rules(listings=rows)
    with db() as s:
        count = sum(provider.merge(s, j) for j in listings)
        agent.changed(s)
        event(s, f"Imported {count} new alert links · verify descriptions", 0)
    return state()


@app.post("/api/change")
def change(data: dict):
    with db() as s:
        if "schedule" in data:
            s["schedule"] = data["schedule"] is True
        if "adaptive" in data:
            require(
                isinstance(data["adaptive"], bool),
                "Expected an adaptive matching switch",
            )
            s["adaptive"] = data["adaptive"]
            agent.changed(s)
        if "profile" in data:
            p = data["profile"]
            require(
                set(p) == set(rules()["profile"])
                and len(p["weights"]) == 6
                and p["mode"] in ("Automatic", "Assisted", "Manual"),
                "Invalid profile",
            )
            require(
                0 <= p["min"] <= 100
                and isinstance(p["limit"], int)
                and 0 <= p["limit"] <= 100,
                "Check daily limit and threshold",
            )
            if (
                p["resume"] != s["profile"]["resume"]
                or p["role"] != s["profile"]["role"]
            ):
                for j in s["jobs"]:
                    j.pop("similarity", None)
            p["paused"] = True
            s["profile"] = p
        if "add" in data:
            a = data["add"]
            j = provider.vacancy(
                *(a[k] for k in ("title", "company", "city", "body", "source", "url"))
            )
            j["expires"] = a.get("expires")
            parsed = rules(listings=[j])[0]
            old = next(
                (x for x in s["jobs"] if j["url"] and x["url"] == j["url"]), None
            )
            if old and (old["company"] == "Verify employer" or old.get("partial")):
                old.update(
                    {
                        k: v
                        for k, v in parsed.items()
                        if k not in ("id", "stage", "vote", "source")
                    }
                )
                old["partial"] = False
                old.pop("similarity", None)
                old["review"] = True
            else:
                require(not old, "Already tracked")
                provider.merge(s, parsed)
        for row in data.get("rows", []):
            j = find(s, row["id"])
            if "stage" in row:
                if row["stage"] == 3:
                    j["appliedVersion"] = len(j.get("versions", []))
                require(row["stage"] in range(8), "Invalid stage")
                j["stage"] = row["stage"]
                j.setdefault("transitions", []).append(
                    dict(stage=j["stage"], time=int(time.time() * 1000))
                )
            if "vote" in row and row["vote"] in (-1, 0, 1):
                j["vote"] = row["vote"]
            if "versions" in row:
                draft = row["versions"][-1]
                require(validate(s["profile"], draft), "Unverified draft")
                j.setdefault("versions", []).append(draft)
        if "profile" in data or "add" in data or "rows" in data:
            agent.changed(s)
            if "profile" in data:
                s.get("agent", {}).pop("items", None)
        event(s, str(data.get("text", "Updated"))[:250], int(data.get("kind", 0)) % 6)
    return state()


def send_one(data, automatic=False, *, transport=None):
    require(transport is not None, "UAT build · real applications disabled")
    with db() as s:
        j = find(s, data["id"])
        p = s["profile"]
        require(not p["paused"] and p["mode"] != "Manual", "Autopilot paused or manual")
        require(not automatic or p["mode"] == "Automatic", "Automatic mode disabled")
        require(
            os.getenv("ENABLE_EMAIL") == "yes" and os.getenv("GOOGLE_REFRESH_TOKEN"),
            "Email disabled on server",
        )
        require(
            j["stage"] == 2 and not j.get("review") and not j.get("sent"),
            "Review manually or already submitted",
        )
        if j.get("board"):
            require(
                j["board"] in [k.strip() for k in p["feeds"].split(",")]
                and time.time() * 1000 - j.get("checked", 0) < 86400000,
                "Recheck the employer listing",
            )
        address = provider.recipient(j)
        require(
            address
            and address == data.get("email") == j.get("email")
            and address in os.getenv("APPROVED_EMAILS", "").split(","),
            "Recipient not approved",
        )
        require(
            j.get("versions")
            and j["versions"][-1] == data.get("draft")
            and validate(p, data["draft"]),
            "Review latest verified version",
        )
        result = rules(state={"profile": p, "jobs": [j]})[0]
        require(
            not result["blocks"] and result["score"] >= p["min"],
            "Rules require manual review",
        )
        require(
            j["source"] in ["Company", "Manual", "Greenhouse", "Lever"],
            "Use platform handoff",
        )
        today = str(datetime.now(timezone(timedelta(hours=8))).date())
        ledger = s.setdefault("ledger", {})
        require(
            j["id"] not in ledger
            and sum(r["date"] == today for r in ledger.values()) < p["limit"],
            "Duplicate or daily limit",
        )
        ledger[j["id"]] = {"date": today, "status": "pending"}
        event(s, "Reserved delivery · " + j["company"])
    try:
        confirmation = transport(j, data["draft"], p["name"])
    except Exception:
        with db() as s:
            s["ledger"][j["id"]]["status"] = "uncertain"
            event(
                s, "Delivery uncertain · inspect Sent before taking any further action"
            )
        raise HTTPException(502, "Delivery unconfirmed. Automatic retry disabled.")
    with db() as s:
        row = find(s, j["id"])
        row.update(sent=True, stage=3)
        row.setdefault("transitions", []).append(
            dict(stage=3, time=int(time.time() * 1000))
        )
        s["ledger"][j["id"]].update(status="sent", confirmation=confirmation)
        event(s, "Application sent to " + row["company"], 3)


@app.post("/api/send")
def send(data: dict):
    send_one(data)
    return state()


def automate():
    with db() as s:
        p = s["profile"]
        if p["paused"] or p["mode"] == "Manual" or not s["jobs"] or p["limit"] <= 0:
            return
        rows = rules(state=s)
        queue = []
        for result in rows:
            j = find(s, result["id"])
            if (
                j["stage"] >= 2
                or j.get("review")
                or result["blocks"]
                or result["score"] < p["min"]
            ):
                continue
            j.setdefault("versions", []).append(result["draft"])
            j["stage"] = 2
            queue.append(dict(id=j["id"], draft=result["draft"], email=j.get("email")))
            if len(queue) >= p["limit"]:
                break
        event(s, f"Prepared {len(queue)} applications", 2)
    if p["mode"] == "Automatic":
        for item in queue:
            if not item["email"]:
                continue
            try:
                send_one(item, True)
            except HTTPException as exc:
                with db() as s:
                    event(s, "Held · " + exc.detail)


def progress(s):
    status = s.get("scan", {})
    return status if status.get("until", 0) > time.time() else {}


@app.get("/api/progress")
def scan_progress():
    return progress(snapshot())


def apply_board(w, key, listings):
    added = sum(provider.merge(w, j) for j in listings)
    active = {(j.get("external") or j["url"]) for j in listings}
    for j in w["jobs"]:
        if (
            j.get("board") == key
            and (j.get("external") or j["url"]) not in active
            and not j.get("expires")
        ):
            j["expires"] = int(time.time() * 1000)
            event(w, "No longer listed · " + j["title"])
    return added


def scan_sources(s, configs):
    failures = 0
    for index, config in enumerate(configs):
        with db() as w:
            w["scan"].update(
                step=index + 1,
                label=BOARDS.get(config, config),
                until=time.time() + 1200,
            )
            event(w, "Checking " + config, 0)
        try:
            rows = provider.alerts(s) if config == "Gmail" else collect(config)
            listings = rules(listings=rows) if rows else []
            with db() as w:
                count = apply_board(w, config, listings)
                if config == "Gmail":
                    w["inbox"] = s["inbox"]
                    w["gmailSeen"] = s["gmailSeen"]
                    w["nativeSync"] = dict(s["nativeSync"], new=count)
                w.setdefault("health", {})[config] = {
                    "time": int(time.time() * 1000),
                    "count": len(rows),
                    "new": count,
                }
                event(
                    w,
                    f"{BOARDS.get(config,config)} · {len(rows)} listings · {count} new",
                    0,
                )
        except Exception as exc:
            failures += 1
            with db() as w:
                info = w.setdefault("health", {}).setdefault(config, {})
                info.update(error=type(exc).__name__, failed=int(time.time() * 1000))
                event(w, f"{config} failed · {type(exc).__name__} · run scan to retry")
    with db() as w:
        w["scan"]["label"] = "Ranking listings"
    s = snapshot()
    try:
        semantic(s)
        with db() as w:
            if w["profile"] == s["profile"]:
                scores = {j["id"]: j.get("similarity") for j in s["jobs"]}
                for j in w["jobs"]:
                    j["similarity"] = scores.get(j["id"])
    except Exception:
        with db() as w:
            event(w, "Embeddings unavailable · using keyword matching")
    # UAT collection never initiates submissions.
    with db() as w:
        w["scan"]["label"] = "Preparing review queue"
    agent.refresh("Scan", True)
    personal.notify()
    with db() as w:
        w["lastScan"] = int(time.time() * 1000)
        event(
            w,
            f"Scan finished · {len(configs)-failures}/{len(configs)} sources checked"
            + (" · automation held" if failures else ""),
            4,
        )


@app.post("/api/google/sync")
def gmail_sync():
    require(personal.connected(), "Connect read-only Gmail first.")
    s = snapshot()
    require(not progress(s), "An employer scan is in progress.")
    try:
        rows = provider.alerts(s)
        listings = rules(listings=rows) if rows else []
    except Exception:
        with db() as w:
            w.setdefault("health", {}).setdefault("Gmail", {}).update(
                error="Sync failed", failed=int(time.time() * 1000)
            )
            event(w, "Gmail sync failed · check Settings and retry")
        raise HTTPException(
            503, "Gmail sync failed. Check Google consent and Gmail API access."
        )
    with db() as w:
        count = sum(provider.merge(w, j) for j in listings)
        w["inbox"] = s["inbox"]
        w["gmailSeen"] = s["gmailSeen"]
        w["nativeSync"] = dict(s["nativeSync"], new=count)
        w.setdefault("health", {})["Gmail"] = dict(
            time=s["nativeSync"]["time"], count=len(rows), new=count
        )
        event(w, f"Native Gmail · {count} new job alerts")
        if count:
            agent.changed(w)
        return w["nativeSync"]


@app.post("/api/recheck")
def recheck(data: dict):
    j = find(snapshot(), data["id"])
    key = j.get("board")
    require(key in BOARDS, "Open the original listing to verify manually")
    try:
        rows = collect(key)
    except Exception:
        raise HTTPException(503, "Source unavailable. No job status changed.")
    match = next(
        (
            x
            for x in rows
            if x["url"] == j["url"]
            or (x.get("external") and x["external"] == j.get("external"))
        ),
        None,
    )
    with db() as s:
        old = find(s, j["id"])
        if match:
            provider.merge(s, rules(listings=[match])[0])
        else:
            old["expires"] = int(time.time() * 1000)
        agent.changed(s)
        event(
            s,
            ("Still listed · " if match else "No longer in current feed · ")
            + j["title"],
        )
    return {"open": bool(match)}


@app.post("/api/agent")
def control_agent(data: dict):
    action = data.get("action")
    require(action in ("start", "pause", "rank"), "Unknown agent action")
    with db() as s:
        a = s.setdefault("agent", {"enabled": False})
        if action == "rank":
            require(a["enabled"], "Start the agent first")
            require(
                not progress(s) and a.get("until", 0) <= time.time() * 1000,
                "Already running",
            )
        else:
            a["enabled"] = action == "start"
            a["revision"] = a.get("revision", 0) + 1
            a["dirty"] = a["enabled"]
            event(s, "Review agent started" if a["enabled"] else "Review agent paused")
    if action != "pause":
        if not agent.refresh("On demand", True) and action == "rank":
            raise HTTPException(409, "Ranking interrupted. Check activity and retry.")
    return state()


@app.post("/api/scan")
def scan():
    with db() as s:
        require(not progress(s), "Scan already running")
        configs = list(
            dict.fromkeys(
                x.strip()
                for x in s["profile"]["feeds"].split(",")
                if x.strip() and x.strip() != "Gmail"
            )
        )
        if personal.connected():
            configs.append("Gmail")
        require(configs, "Select sources in Settings first")
        s["scan"] = {
            "step": 0,
            "total": len(configs),
            "label": "Starting",
            "until": time.time() + 1200,
        }
    try:
        scan_sources(s, configs)
    finally:
        with db() as w:
            w.pop("scan", None)
    return state()


@app.post("/api/{task}")
def infer(task: str, data: dict):
    s = snapshot()
    try:
        if task == "tailor":
            j = find(s, data["id"])
            facts = s["profile"]["resume"].split("\n")
            prompt = (
                "Choose the most relevant resume statements in descending order. Only use zero-based IDs in the first list. Output only a JSON array of distinct integer IDs. "
                + json.dumps([list(enumerate(facts)), j["body"][:4500]])
            )
            require(any(f.strip() for f in facts), "Add a master résumé first")
            schema = {
                "type": "array",
                "minItems": 1,
                "maxItems": min(len(facts), 15),
                "items": {"type": "integer", "enum": list(range(len(facts)))},
            }
            order = json.loads(provider.generate(prompt, schema))
            if not isinstance(order, list) or any(
                type(i) != int or not 0 <= i < len(facts) for i in order
            ):
                raise ValueError()
            return {
                "lines": "\n".join(
                    facts[i] for i in dict.fromkeys(order + list(range(len(facts))))
                )
            }
        if task == "panel":
            job = find(s, data["id"])
            profile = s["profile"]
            facts = [
                l
                for l in profile["resume"].splitlines()
                if "@" not in l and not any(n in l for n in ("+60", "http"))
            ]
            require(facts, "Add verified experience first")
            names = [
                "Recruiter",
                "Hiring manager",
                "Technical interviewer",
                "Career coach",
            ]
            schema = {
                "type": "object",
                "properties": {
                    name: {"type": "string", "maxLength": 250} for name in names
                },
                "required": names,
            }
            answer = json.loads(
                provider.generate(
                    "Use 20 words or fewer per field. Give four different, candid perspectives. Each must name one concrete gap or strength and one next step. No invented credentials. JSON keys: "
                    + json.dumps(names)
                    + ". Role, description and candidate facts: "
                    + json.dumps([job["title"], job["body"][:3400], facts[:20]]),
                    schema,
                )
            )
            return {k: str(answer[k])[:800] for k in names}
        if task == "rewrite":
            job = find(s, data["id"])
            original = data["original"]
            require(
                original in s["profile"]["resume"].splitlines() and original.strip(),
                "Unknown statement",
            )
            schema = {
                "type": "object",
                "properties": {"revision": {"type": "string", "maxLength": 500}},
                "required": ["revision"],
            }
            text = json.loads(
                provider.generate(
                    "Return a single revised résumé bullet as revision. Start with a past-tense action verb. Retain digits exactly, never spell numbers out. No new numbers or technologies. Do not include any commentary. Original: "
                    + original,
                    schema,
                )
            )["revision"].strip()
            import re

            require(
                bool(text)
                and "\n" not in text
                and sorted(re.findall(r"\d+(?:\.\d+)?%?", original))
                == sorted(re.findall(r"\d+(?:\.\d+)?%?", text)),
                "Edit changed quantitative evidence. Try another statement.",
            )
            return {"suggestion": text}
        if task == "coach":
            return {
                "text": provider.generate(
                    "Give concise STAR interview feedback. " + json.dumps(data)[:5000]
                )
            }
        if task == "ask":
            context = [find(s, i)["body"][:1500] for i in data["ids"][:5]]
            return {"text": provider.generate(json.dumps([data["question"], context]))}
        raise HTTPException(404, "Unknown operation")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(503, "Model unavailable or invalid output")


frontend = ROOT / os.getenv("PURSUIT_FRONTEND", "private/build/out")
if frontend.exists():
    app.mount("/", StaticFiles(directory=frontend, html=True))
