"""Shared listing identity rules for the scanner and private workspace."""

import re
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit


def url_key(url: str) -> str:
    """Strip common tracking keys while keeping job IDs and hash-routed vacancies."""
    if re.search(r"[\x00-\x20\\]", url):
        raise ValueError("Unsafe URL")
    parts = urlsplit(url)
    if (
        parts.scheme == "https"
        and parts.hostname
        and (
            parts.hostname.endswith(
                (
                    ".jobstreet.com",
                    ".jobstreet.com.my",
                    ".linkedin.com",
                    ".myfuturejobs.gov.my",
                    ".hiredly.com",
                )
            )
            or parts.hostname
            in {
                "jobstreet.com.my",
                "linkedin.com",
                "myfuturejobs.gov.my",
                "hiredly.com",
            }
        )
    ):
        from .bridge import canonical

        try:
            parts = urlsplit(canonical(url)[1])
        except ValueError:
            pass
    if (
        parts.scheme not in ("http", "https")
        or not parts.hostname
        or parts.username is not None
    ):
        raise ValueError("Expected a public listing URL")
    host = parts.hostname
    if ":" in host:
        host = f"[{host}]"
    if parts.port and parts.port != (443 if parts.scheme == "https" else 80):
        host += f":{parts.port}"
    query = sorted(
        (k, v)
        for k, v in parse_qsl(parts.query, keep_blank_values=True)
        if not k.lower().startswith("utm_")
        and k.lower()
        not in {
            "fbclid",
            "gclid",
            "msclkid",
            "mc_cid",
            "mc_eid",
            "ref",
            "ref_src",
            "trk",
        }
    )
    fragment = parts.fragment if parts.fragment.startswith(("/", "!/")) else ""
    return urlunsplit(
        ("https", host, parts.path.rstrip("/"), urlencode(query), fragment)
    )
