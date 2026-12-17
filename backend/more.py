"""Employer-published job sources. No candidate data is sent to the source."""

import re, time
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit
from xml.etree import ElementTree
import requests
from bs4 import BeautifulSoup
from .catalog import MY, entry, stamp
from .providers import get, plain


def fetch(key, kind, slug):
    out = []
    if kind == "workable":
        for j in get(f"https://www.workable.com/api/accounts/{slug}?details=true")[
            "jobs"
        ]:
            if j.get("country") != "Malaysia":
                continue
            out.append(
                entry(
                    key,
                    j["title"],
                    j.get("city") or "Malaysia",
                    plain(j["description"]),
                    f"https://apply.workable.com/{slug}/j/{j['shortcode']}/",
                    j["shortcode"],
                    j.get("published_on"),
                    "",
                    j.get("employment_type") or "",
                )
            )
    elif kind == "recruitee":
        for j in get(f"https://{slug}.recruitee.com/api/offers/")["offers"]:
            if (
                j.get("country_code") != "MY"
                or j.get("close_at")
                and 0 < stamp(j["close_at"]) < time.time() * 1000
            ):
                continue
            out.append(
                entry(
                    key,
                    j["title"],
                    j.get("city") or j["location"],
                    plain(j["description"]) + "\n" + plain(j.get("requirements")),
                    j["careers_url"],
                    j["id"],
                    j["published_at"],
                    (
                        "Hybrid"
                        if j.get("hybrid")
                        else (
                            "Remote"
                            if j.get("remote")
                            else "On-site" if j.get("on_site") else ""
                        )
                    ),
                )
            )
    elif kind == "breezy":
        host = slug + ".breezy.hr"
        for j in get("https://" + host + "/json"):
            loc = j.get("location") or {}
            if (loc.get("country") or {}).get("id") != "MY" or stamp(
                j["published_date"]
            ) < time.time() * 1000 - 90 * 86400000:
                continue
            url = urlsplit(j["url"])
            if url.netloc != host or not url.path.startswith("/p/"):
                raise ValueError("Unexpected employer URL")
            time.sleep(0.25)
            r = requests.get(
                "https://" + host + url.path, timeout=15, allow_redirects=False
            )
            if r.status_code in (404, 410):
                continue
            r.raise_for_status()
            text = BeautifulSoup(r.content, "html.parser").select_one(
                ".position-description .description, .position-description"
            )
            if not text:
                raise ValueError("Missing role description")
            out.append(
                entry(
                    key,
                    j["name"],
                    loc.get("city") or "Malaysia",
                    text.get_text("\n", strip=True),
                    j["url"],
                    j["id"],
                    j["published_date"],
                    "Remote" if loc.get("is_remote") else "",
                )
            )
    else:
        url = (
            f"https://{slug}.teamtailor.com/jobs.rss"
            if kind == "teamtailor"
            else f"https://{slug}.jobs.personio.com/xml?language=en"
        )
        r = requests.get(url, timeout=20)
        r.raise_for_status()
        if len(r.content) > 15000000 or b"<!ENTITY" in r.content.upper():
            raise ValueError("Invalid feed")
        root = ElementTree.fromstring(r.content)
        if kind == "teamtailor":
            for j in root.findall("./channel/item"):
                place = " ".join(j.findtext(".//{*}locations", default="").split())
                loc = j.find(".//{*}locations")
                if loc is not None:
                    place = ", ".join(
                        dict.fromkeys(v.strip() for v in loc.itertext() if v.strip())
                    )
                if not MY.search(place):
                    continue
                out.append(
                    entry(
                        key,
                        j.findtext("title"),
                        place,
                        plain(j.findtext("description")),
                        j.findtext("link"),
                        j.findtext("guid"),
                        int(
                            parsedate_to_datetime(j.findtext("pubDate")).timestamp()
                            * 1000
                        ),
                        (j.findtext("remoteStatus") or "").title(),
                    )
                )
        else:
            for j in root.findall("position"):
                place = j.findtext("office") or ""
                if not MY.search(place):
                    continue
                uid = j.findtext("id")
                body = "\n".join(
                    plain(n.text)
                    for n in j.findall("jobDescriptions/jobDescription/value")
                )
                out.append(
                    entry(
                        key,
                        j.findtext("name"),
                        place,
                        body,
                        f"https://{slug}.jobs.personio.com/job/{uid}?language=en",
                        uid,
                        j.findtext("createdAt"),
                        "",
                        j.findtext("employmentType") or "",
                    )
                )
    return out
