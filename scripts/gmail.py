"""Authorize a local Gmail client without printing or committing a refresh token."""

from pathlib import Path
from google_auth_oauthlib.flow import InstalledAppFlow

scopes = ["https://www.googleapis.com/auth/gmail.readonly"]
client = InstalledAppFlow.from_client_secrets_file("private/client.json", scopes)
credentials = client.run_local_server(
    port=0, host="127.0.0.1", prompt="consent", access_type="offline"
)
if not credentials.refresh_token:
    raise RuntimeError("No offline access granted")
env = Path(".env")
original = env.read_text() if env.exists() else Path(".env.example").read_text()
values = dict(
    GOOGLE_CLIENT_ID=credentials.client_id,
    GOOGLE_CLIENT_SECRET=credentials.client_secret,
    GOOGLE_REFRESH_TOKEN=credentials.refresh_token,
    ENABLE_EMAIL="no",
)
lines = [x for x in original.splitlines() if x.split("=", 1)[0] not in values]
env.write_text("\n".join(lines + [f"{k}={v}" for k, v in values.items()]) + "\n")
print("Saved local credentials. Delivery remains disabled.")
