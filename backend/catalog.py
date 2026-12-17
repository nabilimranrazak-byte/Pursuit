"""Public employer feeds. Only complete snapshots may close missing postings."""

import re, time, os, json, hashlib, threading
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor
from html import unescape
from pathlib import Path
import requests
from .providers import get, plain, vacancy
from .store import ROOT

BOARDS = {
    "ashby:sitecore": "Sitecore",
    "ashby:beyondsoft": "Beyondsoft",
    "ashby:gen-digital": "Gen Digital",
    "ashby:pavebank": "Pave Bank",
    "ashby:bjakcareer": "Bjak",
    "workable:policystreet": "PolicyStreet",
    "workable:teleport-careers": "Teleport",
    "workable:ipid": "iPiD",
    "recruitee:cbsapac": "cbs APAC",
    "recruitee:nextventures": "NEXT Ventures",
    "breezy:respond-io": "respond.io",
    "breezy:beex": "BeeX",
    "breezy:incubeta-global": "Incubeta",
    "breezy:uvation": "Uvation",
    "personio:nomupay": "Nomupay",
    "personio:sammedia": "Sam Media",
    "personio:bglobaltech": "B Global Tech",
    "teamtailor:keypatheducation": "Keypath Education",
    "teamtailor:cartrackasiacareerpage": "Cartrack",
    "teamtailor:toppansecurity": "TOPPAN Security",
    "smart:AccorHotel": "Accor",
    "smart:HMGroup": "H&M Group",
    "smart:IkanoRetail": "Ikano Retail",
    "smart:InformaGroupPlc": "Informa",
    "smart:NielsenIQ": "NielsenIQ",
    "smart:Eurofins": "Eurofins",
    "smart:Endava": "Endava",
    "smart:CarousellGroup": "Carousell Group",
    "greenhouse:stripe": "Stripe",
    "greenhouse:bybit": "Bybit",
    "greenhouse:straitsx": "StraitsX",
    "greenhouse:wirelesslogic": "Wireless Logic",
    "lever:xsolla": "Xsolla",
    "lever:cfgi": "CFGI",
    "lever:ajax": "Ajax Systems",
    "greenhouse:agoda": "Agoda",
    "greenhouse:xendit": "Xendit",
    "lever:lalamove": "Lalamove",
    "smart:Continental": "Continental",
    "smart:SGS": "SGS",
    "smart:RenesasElectronics": "Renesas",
    "smart:TurnerTownsend": "Turner & Townsend",
    "lever:coingecko": "CoinGecko",
    "lever:ninjavan": "Ninja Van",
    "greenhouse:okx": "OKX",
    "greenhouse:capco": "Capco",
    "ashby:airwallex": "Airwallex",
    "smart:Grab": "Grab",
    "smart:Experian": "Experian",
    "smart:SEEK": "SEEK",
    "smart:DeliveryHero": "Delivery Hero",
    "smart:WesternDigital": "Western Digital",
    "smart:BoschGroup": "Bosch",
}
MY = re.compile(
    r"\b(malaysia|kuala lumpur|shah alam|selangor|petaling jaya|penang|cyberjaya|putrajaya|johor|sabah|sarawak|bayan lepas|melaka|ipoh|pahang|perak|kelantan|kedah|malacca|seberang perai|perlis|terengganu|negeri sembilan|labuan)\b",
    re.I,
)
local = threading.local()


def stamp(v):
    if not v:
        return 0
    if isinstance(v, (int, float)):
        return int(v)
    try:
        return int(
            datetime.fromisoformat(
                v.replace(" UTC", "+00:00").replace("Z", "+00:00")
            ).timestamp()
            * 1000
        )
    except ValueError:
        return 0


def entry(
    key, name, city, text, link, uid, date=None, work="", employment="", updated=None
):
    source, company = key.split(":")
    source = {
        "workable": "Workable",
        "breezy": "Breezy HR",
        "recruitee": "Recruitee",
        "personio": "Personio",
        "teamtailor": "Teamtailor",
        "lever": "Lever",
        "greenhouse": "Greenhouse",
        "ashby": "Ashby",
        "smart": "SmartRecruiters",
    }[source]
    cleaned = "\n".join(line.strip() for line in text.splitlines() if line.strip())
    if not link.startswith("https://") or not uid or not cleaned:
        raise ValueError("Invalid listing")
    city = city.strip()
    if "Kuala Lumpur" in city:
        city = "Kuala Lumpur"
    elif city.endswith(", Malaysia"):
        city = city.split(",")[0].strip()
    row = vacancy(
        name,
        BOARDS.get(key, company),
        city,
        "\n".join(filter(None, [employment, work, cleaned])),
        source,
        link,
    )
    row.update(
        board=key,
        external=str(uid),
        posted=stamp(date),
        updated=stamp(updated),
        checked=int(time.time() * 1000),
    )
    if work:
        row["work"] = work
    return row


def smart_detail(args):
    key, j = args
    company = key.split(":")[1]
    uid = str(j["id"])
    if not uid.isdigit():
        raise ValueError("Invalid posting id")
    folder = Path(os.getenv("PURSUIT_HOME", ROOT / "private")) / "postings"
    folder.mkdir(exist_ok=True, parents=True)
    cache = folder / (
        hashlib.sha256((key + uid + j["releasedDate"]).encode()).hexdigest() + ".json"
    )
    if cache.exists() and time.time() - cache.stat().st_mtime < 86400:
        data = json.loads(cache.read_text(encoding="utf8"))
    else:
        if not hasattr(local, "session"):
            local.session = requests.Session()
        for attempt in range(3):
            time.sleep(0.45)
            r = local.session.get(
                f"https://api.smartrecruiters.com/v1/companies/{company}/postings/{uid}",
                timeout=20,
            )
            if r.status_code == 404:
                return None
            if r.status_code == 429:
                raise RuntimeError("Rate limited")
            if r.status_code < 500:
                break
            time.sleep(2**attempt)
        r.raise_for_status()
        data = r.json()
        cache.write_text(json.dumps(data), encoding="utf8")
    sections = data["jobAd"]["sections"]
    text = "\n".join(
        plain(sections.get(k, {}).get("text", ""))
        for k in (
            "jobDescription",
            "qualifications",
            "additionalInformation",
            "companyDescription",
        )
    )
    l = j["location"]
    return entry(
        key,
        j["name"],
        l.get("fullLocation") or l.get("city") or "Malaysia",
        text,
        data["postingUrl"],
        uid,
        j["releasedDate"],
        "Hybrid" if l.get("hybrid") else "Remote" if l.get("remote") else "",
        j.get("typeOfEmployment", {}).get("label", ""),
    )


def smart(key, slug):
    rows = {}
    while True:
        page = get(
            f"https://api.smartrecruiters.com/v1/companies/{slug}/postings?country=my&limit=100&offset={len(rows)}"
        )
        before = len(rows)
        for x in page["content"]:
            if x["location"]["country"].lower() != "my":
                raise ValueError("Unexpected country")
            rows[x["id"]] = x
        if len(rows) >= page["totalFound"]:
            break
        if before == len(rows) or len(rows) > 3000:
            raise ValueError("Incomplete board")
    results = []
    with ThreadPoolExecutor(max_workers=3) as pool:
        pending = [
            pool.submit(smart_detail, (key, j))
            for j in rows.values()
            if stamp(j["releasedDate"]) > time.time() * 1000 - 90 * 86400000
        ]
        try:
            for future in pending:
                j = future.result()
                if j:
                    results.append(j)
        except Exception:
            for task in pending:
                task.cancel()
            raise
    return results


def collect(key):
    unique = {}
    for j in _collect(key):
        if j.get("posted") and j["posted"] < time.time() * 1000 - 90 * 86400000:
            continue
        if j["url"] not in unique or j.get("posted", 0) > unique[j["url"]].get(
            "posted", 0
        ):
            unique[j["url"]] = j
    return list(unique.values())


def _collect(key):
    provider, slug = key.split(":", 1)
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", slug):
        raise ValueError("Invalid board")
    if provider in ("workable", "recruitee", "breezy", "teamtailor", "personio"):
        from .more import fetch

        return fetch(key, provider, slug)
    if provider == "smart":
        return smart(key, slug)
    if key not in BOARDS and provider in ("lever", "greenhouse"):
        from .providers import board

        return [
            {**j, "board": key, "checked": int(time.time() * 1000)} for j in board(key)
        ]
    out = []
    if provider == "lever":
        for j in get(f"https://api.lever.co/v0/postings/{slug}?mode=json"):
            loc = j["categories"].get("location", "")
            if not MY.search(loc + " " + str(j["categories"].get("team", ""))):
                continue
            text = "\n".join(
                [j.get("descriptionPlain", "")]
                + [plain(x["content"]) for x in j.get("lists", [])]
                + [j.get("additionalPlain") or ""]
            )
            if not text.strip():
                text = plain(j.get("description"))
            if not text.strip():
                continue
            out.append(
                entry(
                    key,
                    j["text"],
                    loc,
                    text,
                    j["hostedUrl"],
                    j["id"],
                    j.get("createdAt"),
                    {"remote": "Remote", "hybrid": "Hybrid", "on-site": "On-site"}.get(
                        j.get("workplaceType"), ""
                    ),
                    j["categories"].get("commitment", ""),
                )
            )
    elif provider == "greenhouse":
        for j in get(
            f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true"
        )["jobs"]:
            loc = j["location"]["name"]
            if not MY.search(loc):
                continue
            out.append(
                entry(
                    key,
                    j["title"],
                    loc,
                    plain(unescape(j["content"])),
                    j["absolute_url"],
                    j["id"],
                    j.get("first_published"),
                    updated=j.get("updated_at"),
                )
            )
    elif provider == "ashby":
        for j in get(f"https://api.ashbyhq.com/posting-api/job-board/{slug}")["jobs"]:
            loc = j["location"]
            if not j.get("isListed", True) or key in BOARDS and not MY.search(loc):
                continue
            out.append(
                entry(
                    key,
                    j["title"],
                    loc,
                    j["descriptionPlain"],
                    j["jobUrl"],
                    j["jobUrl"].split("/")[-1],
                    j.get("publishedAt"),
                    {"Remote": "Remote", "Hybrid": "Hybrid", "OnSite": "On-site"}.get(
                        j.get("workplaceType"), ""
                    ),
                    {"FullTime": "Full-time", "PartTime": "Part-time"}.get(
                        j.get("employmentType"), ""
                    ),
                )
            )
    else:
        raise ValueError("Unsupported provider")
    return out
