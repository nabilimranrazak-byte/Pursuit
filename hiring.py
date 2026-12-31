"""Local BM/English hiring cues. Only the LLM makes the final positive decision."""

import json
import re
from pathlib import Path

ALIASES: dict[str, str] = json.loads(
    (Path(__file__).parent / "lib/roles.json").read_text(encoding="utf-8")
)
PATTERN = re.compile(r"\b(?:" + "|".join(map(re.escape, ALIASES)) + r")\b")

SEEKER = re.compile(
    r"\b(?:saya|aku|sy|sya)\b.{0,70}?\b(?:cari|mencari|memerlukan|nak|perlukan)\s+"
    r"(?:peluang\s+)?(?:kerja|pekerjaan|jawatan|internship|latihan industri)\b"
    r"|\b(?:sedang mencari pekerjaan|mencari peluang pekerjaan|open to work|opentowork|"
    r"looking for (?:a )?(?:new )?(?:job|role|opportunity)|job hunting)\b",
    re.I,
)
CLOSED = re.compile(
    r"\b(?:jawatan (?:kosong )?(?:ini )?(?:telah |sudah )?(?:diisi|ditutup)|"
    r"permohonan (?:telah |sudah )?ditutup|position (?:has been |is )?filled|"
    r"applications (?:are )?closed|no longer hiring|tidak lagi mengambil pekerja)\b",
    re.I,
)
HIRING = re.compile(
    r"\b(?:jawatan kosong|kerja kosong|peluang kerjaya|pengambilan pekerja|"
    r"kami (?:sedang )?(?:mencari|cari|memerlukan|mengambil)|mohon sekarang|"
    r"sertai (?:pasukan )?kami|hiring|vacancy|join our team|we(?:'re| are) looking for)\b",
    re.I,
)
GRADUATE = re.compile(
    r"\b(?:graduan (?:baharu|baru)|lepasan universiti|tanpa pengalaman|"
    r"tiada pengalaman|fresh grad(?:uate)?s?|entry.level|junior)\b",
    re.I,
)


def role_text(text: str) -> str:
    """Normalize common role phrases without changing original listing evidence."""
    cleaned = re.sub(r"[\s-]+", " ", text.casefold())
    return PATTERN.sub(lambda m: ALIASES[m[0]], cleaned)


def signals(text: str) -> list[str]:
    result = []
    if HIRING.search(text):
        result.append("hiring language")
    if GRADUATE.search(text):
        result.append("entry-level language")
    if re.search(r"\b(?:kerja dari rumah|bekerja dari rumah|wfh)\b", text, re.I):
        result.append("work from home")
    if re.search(r"\bhibrid\b", text, re.I):
        result.append("hybrid")
    return result
