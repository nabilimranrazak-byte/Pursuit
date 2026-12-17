import json, os, sqlite3, subprocess, time
from contextlib import contextmanager
from pathlib import Path

PG = os.getenv("DATABASE_URL")
ROOT = Path(__file__).resolve().parents[1]


def rules(**payload):
    command = (
        ["node", "backend/rules.cjs"]
        if (ROOT / "backend/rules.cjs").exists()
        else ["node", "--import", "tsx", "lib/worker.ts"]
    )
    return json.loads(
        subprocess.check_output(
            command, input=json.dumps(payload).encode(), cwd=ROOT, timeout=60
        )
    )


def event(s, text, kind=4):
    s["events"] = [dict(text=text, time=int(time.time() * 1000), kind=kind)] + s[
        "events"
    ][:199]


@contextmanager
def db():
    if PG:
        import psycopg

        c = psycopg.connect(PG)
    else:
        path = Path(os.getenv("PURSUIT_HOME", ROOT / "private"))
        path.mkdir(exist_ok=True, parents=True)
        c = sqlite3.connect(path / "workspace.sqlite", timeout=45)
    try:
        with c:
            if PG:
                c.execute("SELECT pg_advisory_xact_lock(87543)")
            else:
                c.execute("BEGIN IMMEDIATE")
            c.execute(
                "CREATE TABLE IF NOT EXISTS workspace (id integer primary key, value text)"
            )
            row = c.execute("SELECT value FROM workspace WHERE id=1").fetchone()
            state = json.loads(row[0]) if row else rules()
            yield state
            value = json.dumps(state)
            if not row or row[0] != value:
                mark = "%s" if PG else "?"
                c.execute(
                    f"INSERT INTO workspace VALUES(1,{mark}) ON CONFLICT(id) DO UPDATE SET value=excluded.value",
                    (value,),
                )
    finally:
        c.close()


def snapshot():
    with db() as s:
        return s


def semantic(s):
    import requests

    base = os.getenv("OLLAMA_URL", "http://localhost:11434")
    profile = s["profile"]
    if not profile["resume"] or not s["jobs"]:
        return

    def embed(texts):
        r = requests.post(
            base + "/api/embed",
            json={"model": os.getenv("EMBED_MODEL", "all-minilm"), "input": texts},
            timeout=40,
        )
        r.raise_for_status()
        return r.json()["embeddings"]

    query = embed([profile["role"] + " " + profile["resume"][:1600]])[0]
    rows = [
        j for j in s["jobs"] if not j.get("expires") and j.get("similarity") is None
    ]
    for i in range(0, len(rows), 32):
        batch = rows[i : i + 32]
        vectors = embed([j["title"] + " " + j["body"][:1600] for j in batch])
        if PG:
            import psycopg

            with psycopg.connect(PG) as conn:
                conn.execute("CREATE EXTENSION IF NOT EXISTS vector")
                conn.execute(
                    "CREATE TABLE IF NOT EXISTS embeddings (id text primary key, v vector)"
                )
                for j, v in zip(batch, vectors):
                    conn.execute(
                        "INSERT INTO embeddings VALUES (%s,%s::vector) ON CONFLICT(id) DO UPDATE SET v=excluded.v",
                        (j["id"], json.dumps(v)),
                    )
                scores = dict(
                    conn.execute(
                        "SELECT id,1-(v <=> %s::vector) FROM embeddings WHERE id=ANY(%s) ORDER BY 2 DESC",
                        (json.dumps(query), [j["id"] for j in batch]),
                    )
                )
                for j in batch:
                    j["similarity"] = scores.get(j["id"])
        else:
            for j, v in zip(batch, vectors):
                j["similarity"] = sum(x * y for x, y in zip(query, v))
