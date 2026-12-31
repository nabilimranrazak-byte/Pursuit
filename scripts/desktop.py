"""Open the user-facing Windows app without exposing the server to the network."""

import os, sys, time, subprocess, json
from pathlib import Path
from urllib.request import urlopen

base = "http://127.0.0.1:8000"
root = Path(__file__).resolve().parents[1]


def ready():
    try:
        with urlopen(base + "/openapi.json", timeout=2) as r:
            info = json.load(r)["info"]
            if info["title"] != "Pursuit" or info["version"] != "1.2.0":
                raise SystemExit(
                    "A different version is running on port 8000. Stop it and start again."
                )
        return True
    except (OSError, ValueError, KeyError):
        return False


if not ready():
    service = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "backend.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            "8000",
            "--no-access-log",
        ],
        cwd=root,
        creationflags=subprocess.CREATE_NO_WINDOW,
        env={**os.environ, "ENABLE_EMAIL": "no"},
    )
    for _ in range(60):
        if ready():
            break
        if service.poll() is not None:
            raise SystemExit(
                "Could not start Pursuit. Check port 8000 and your installation."
            )
        time.sleep(0.25)
    else:
        raise SystemExit("Server did not become ready.")
browsers = [
    Path(os.environ.get(env, "")) / rel
    for env in ("ProgramFiles(x86)", "ProgramFiles")
    for rel in (
        r"Microsoft\Edge\Application\msedge.exe",
        r"Google\Chrome\Application\chrome.exe",
    )
]
for exe in browsers:
    if exe.is_file():
        subprocess.Popen([str(exe), "--app=" + base])
        break
else:
    import webbrowser

    webbrowser.open(base)
