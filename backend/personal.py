"""Private, opt-in connections for the single-user Windows build."""

from pathlib import Path
from urllib.parse import urlencode, urlsplit
from xml.etree import ElementTree
from datetime import date
import os, json, secrets, hashlib, base64, re, time
import requests
from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse
from starlette.background import BackgroundTask
from .store import db, snapshot, ROOT, event

router = APIRouter()
SCOPE = "https://www.googleapis.com/auth/gmail.readonly"
REDIRECT = "http://127.0.0.1:8000/oauth/callback"
pending = {}


def directory():
    return Path(os.getenv("PURSUIT_HOME", ROOT / "private"))


def credentials():
    p = directory() / "client.json"
    if not p.is_file():
        raise HTTPException(
            409, "Add a Google desktop client at private/client.json first."
        )
    try:
        c = json.loads(p.read_text(encoding="utf8"))["installed"]
        return {"client_id": c["client_id"], "client_secret": c["client_secret"]}
    except Exception:
        raise HTTPException(400, "Provide a desktop OAuth client file.")


def connected():
    return (directory() / "gmail.token").is_file() or bool(
        os.getenv("GOOGLE_REFRESH_TOKEN")
    )


def token_data():
    p = directory() / "gmail.token"
    if p.exists():
        return dict(**credentials(), refresh_token=p.read_text(encoding="utf8"))
    return dict(
        client_id=os.environ["GOOGLE_CLIENT_ID"],
        client_secret=os.environ["GOOGLE_CLIENT_SECRET"],
        refresh_token=os.environ["GOOGLE_REFRESH_TOKEN"],
    )


@router.post("/api/google/client")
def install_client(data: dict):
    cid, secret = data.get("client_id"), data.get("client_secret")
    if (
        not isinstance(cid, str)
        or not re.fullmatch(r"[\w-]{6,180}\.apps\.googleusercontent\.com", cid)
        or not isinstance(secret, str)
        or not re.fullmatch(r"[\w-]{10,256}", secret)
    ):
        raise HTTPException(400, "Invalid desktop credentials")
    directory().mkdir(parents=True, exist_ok=True)
    try:
        with (directory() / "client.json").open("x", encoding="utf8") as f:
            json.dump({"installed": {"client_id": cid, "client_secret": secret}}, f)
    except FileExistsError:
        raise HTTPException(409, "A desktop client already exists.")
    return {"installed": True}


@router.post("/api/google/connect")
def begin():
    c = credentials()
    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(64)
    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
        .decode()
        .rstrip("=")
    )
    pending.clear()
    pending[state] = (time.monotonic(), verifier)
    return {
        "url": "https://accounts.google.com/o/oauth2/v2/auth?"
        + urlencode(
            dict(
                client_id=c["client_id"],
                response_type="code",
                redirect_uri=REDIRECT,
                scope=SCOPE,
                access_type="offline",
                prompt="consent",
                state=state,
                code_challenge=challenge,
                code_challenge_method="S256",
            )
        )
    }


def first_sync():
    from .main import gmail_sync

    try:
        gmail_sync()
    except Exception:
        with db() as s:
            event(
                s,
                "Gmail connected but initial sync did not finish · retry Sync Gmail now in Settings",
            )


@router.get("/oauth/callback")
def callback(state: str = "", code: str = ""):
    data = pending.pop(state, None)
    if not data or not code or time.monotonic() - data[0] > 600:
        raise HTTPException(400, "Expired or cancelled sign-in. Retry from Settings.")
    try:
        r = requests.post(
            "https://oauth2.googleapis.com/token",
            data={
                **credentials(),
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": REDIRECT,
                "code_verifier": data[1],
            },
            timeout=20,
        )
        r.raise_for_status()
        token = r.json()
        if set(token.get("scope", "").split()) != {SCOPE}:
            raise ValueError()
        path = directory() / "gmail.token"
        path.write_text(token["refresh_token"], encoding="utf8")
        path.chmod(0o600)
    except Exception:
        raise HTTPException(400, "Google did not return a read-only refresh token.")
    return HTMLResponse(
        "<p>Read-only Gmail connected. The first sync is starting. "
        "Check the activity feed in <a href='/'>Pursuit</a> for the result.</p>",
        background=BackgroundTask(first_sync),
        headers={"Referrer-Policy": "no-referrer"},
    )


@router.post("/api/google/disconnect")
def disconnect():
    (directory() / "gmail.token").unlink(missing_ok=True)
    pending.clear()
    return {"connected": connected()}


@router.post("/api/phone")
def phone(settings: dict):
    with db() as s:
        if settings.get("enabled"):
            s.setdefault("phoneTopic", "pursuit-" + secrets.token_hex(22))
        else:
            s.pop("phoneTopic", None)
        return {"topic": s.get("phoneTopic")}


def notify():
    s = snapshot()
    today = date.today().isoformat()
    if not s.get("phoneTopic") or s.get("notified") == today:
        return
    n = sum(
        1
        for j in s["jobs"]
        if not j.get("expires") and j["time"] > time.time() * 1000 - 86400000
    )
    try:
        r = requests.post(
            "https://ntfy.sh/" + s["phoneTopic"],
            data=f"Pursuit found {n} new openings in the last 24 hours. Open your private dashboard.",
            timeout=8,
            allow_redirects=False,
        )
        if r.status_code != 200:
            raise ValueError()
        with db() as w:
            w["notified"] = today
    except Exception:
        with db() as w:
            event(w, "Mobile briefing failed. Check your connection.")


@router.post("/api/research")
def research(data: dict):
    s = snapshot()
    job = next(
        (x for x in s["jobs"] if x["id"] == data.get("id") and x.get("board")), None
    )
    if not job:
        raise HTTPException(400, "Research requires a verified employer feed.")
    name = job["company"]
    params = dict(
        q='"' + name + '" Malaysia when:180d', hl="en-MY", gl="MY", ceid="MY:en"
    )
    results = []
    try:
        r = requests.get(
            "https://news.google.com/rss/search", params=params, timeout=12
        )
        r.raise_for_status()
        if len(r.content) > 3000000 or b"<!ENTITY" in r.content.upper():
            raise ValueError()
        for item in ElementTree.fromstring(r.content).findall("./channel/item"):
            url = item.findtext("link", "")
            if urlsplit(url).netloc != "news.google.com" or not url.startswith(
                "https://"
            ):
                continue
            title = item.findtext("title", "")
            results.append(
                dict(
                    title=title,
                    url=url,
                    date=item.findtext("pubDate", "")[:16],
                    publisher=item.findtext("source", ""),
                    risk=bool(
                        re.search(
                            "layoff|redundan|job cuts|retrench|downsizing|restructur",
                            title,
                            re.I,
                        )
                    ),
                )
            )
    except Exception:
        raise HTTPException(
            503, "No news feed available. Use the research links below."
        )
    return {"news": results[:5], "risks": [x for x in results if x["risk"]][:3]}
