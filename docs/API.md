# Private API

Single-user FastAPI service at [localhost](http://127.0.0.1:8000/docs). Use JSON and the header `X-Pursuit: local` on all API calls. Configuration belongs in the server environment. The browser never needs provider credentials.

```mermaid
flowchart LR
  Browser -->|private build| API[FastAPI]
  Browser -->|demo build| Local[Local storage]
  Beat[Celery beat] --> Redis --> Worker[Worker]
  Worker --> Scan
  API --> Scan
  Scan --> Boards[Nine employer platforms and optional Gmail]
  Scan --> Rules[Shared TypeScript rules]
  Scan --> Embeddings[Ollama]
  Embeddings --> DB[(PostgreSQL + pgvector / SQLite)]
  Rules --> DB
  API --> DB
  API --> Model[Ollama / optional cloud]
  Rules --> Gate[Eligibility and recipient checks]
  API --> Gate
  Gate --> Ledger[(Reservation)]
  Ledger --> Mock[Test transport only]
```

| Method | Path | Payload and response |
|---|---|---|
| GET | /api/state | Returns profile, jobs, inbox and activity. No OAuth tokens or delivery ledger. |
| GET | /api/progress | Returns the current scan step, total and source. |
| POST | /api/import-alert | Supply a base64 HTML or plain-text email in an `encoded` field. Only recognized HTTPS job links are retained. |
| POST | /api/change | Send a complete profile, add a job or update rows by id. Allowed row changes are stage index, feedback vote and version append. Set the top-level boolean `adaptive` to enable or disable history-based ranking. Existing workspaces default to enabled. Returns state. |
| POST | /api/scan | Empty object triggers configured providers, semantic matching and saved automation rules. Inspect events for partial failures. |
| POST | /api/tailor | Job id selects a listing. Returns reordered master lines. |
| POST | /api/coach | Question and answer yield feedback text. |
| POST | /api/ask | Question and up to five job ids yield model text. No tool execution. |
| POST | /api/send | UAT lock always returns 409. |
| POST | /api/agent | Set action to start, pause or rank. Returns the workspace with the agent queue and last 20 run summaries. |
| POST | /api/recheck | Job id, returns current board membership. |
| POST | /api/google/connect | Starts read-only PKCE sign-in with a desktop client. |
| POST | /api/google/disconnect | Removes the local refresh token. |
| POST | /api/research | Employer job id, returns news links. |
| POST | /api/phone | Boolean enabled, returns optional private topic. |

Example for local import after starting the private server

```python
import requests
r = requests.post("http://127.0.0.1:8000/api/change",
    headers={"X-Pursuit":"local"},
    json={"text":"Imported role","add":{
        "title":"Frontend Engineer","company":"Example","city":"Kuala Lumpur",
        "source":"Manual","url":"","body":"Remote full-time React. RM5000 per month."
    }},timeout=20)
r.raise_for_status()
```

The UI and scheduled worker use the same rules in lib/engine.ts. A PostgreSQL advisory transaction lock or SQLite immediate transaction protects state mutations. Reservation logic runs with a mock transport in tests. Scans never submit.

Imports deduplicate by URL or normalized title, company and city. Changed records are held for review. Successful employer board refreshes mark disappeared listings expired. Recheck source details before applying. Periodic collection uses the local API timer or the Compose worker. The browser refreshes workspace state every 30 seconds. SmartRecruiters rechecks posting IDs each scan and caches individual descriptions for up to 24 hours.
