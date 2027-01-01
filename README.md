# Pursuit

![Version](https://img.shields.io/badge/version-1.2.0-8258ed) [![CI](https://img.shields.io/badge/CI-GitHub_Actions-2563eb)](.github/workflows/ci.yml) ![Local first](https://img.shields.io/badge/inference-Ollama-17a283)

[Try the demo](#try-the-demo) · [Run the agent locally](#run-privately) · [Scan for leads](#scan-for-leads) · [Test the workflow](docs/UAT.md)

**Find a role, inspect the match and prepare an application with evidence from your own résumé.** Pursuit is a single-user career dashboard for Malaysia. It ships with a browser-only portfolio demo and a private FastAPI service.

[Watch the 24-second tour](docs/tour.mp4) · [Mobile preview](docs/mobile.png) · [API and data flow](docs/API.md) · [Security](SECURITY.md)

![Pursuit dashboard with synthetic job matches](docs/dashboard.png)

## How the review agent works

1. A scheduled scan collects vacancies from employer feeds and optional Gmail alerts. The source catalogue includes 53 employers across nine recruitment platforms. An optional scanner adds social posts, job boards and saved Malaysian alerts.
2. Shared TypeScript rules rank opportunities and flag missing information. A failed feed keeps its last snapshot and stays out of the next shortlist.
3. The agent queues up to 15 roles and prepares résumé drafts from existing statements within a daily budget. Review the evidence, dismiss a role or move a draft to **Prepared**. Submissions are disabled.

The interface uses Next.js and TypeScript. FastAPI runs the private workspace with SQLite or PostgreSQL. Ollama adds optional local embeddings and interview feedback. The static demo runs entirely in the browser.

## Try the demo

Install Node 22 and run the following commands.

```sh
git clone https://github.com/nabilimranrazak-byte/Pursuit.git
cd Pursuit
npm ci
npm run dev
```

Open [localhost](http://localhost:3000). Press **Ctrl K** to search. Open a top match, inspect the supporting passages, choose **Tailor resume**, save a version and simulate submission. Compare roles in Job Explorer or pick a skill in Skill Graph to recalculate opportunities.

The public demo uses fictional vacancies and a synthetic profile. Familiar company names illustrate the interface. No affiliation, vacancy, application or offer is implied. The demo makes no calls to the private API. Edits persist in local storage. Use **Settings → Reset demo data** to start again. Keep personal data out of public demos.

For GitHub Pages, choose GitHub Actions as the Pages source, then manually run **Publish demo**. Only the static `out/` directory is uploaded. The workflow sets the repository base path and forces demo mode.

## Run privately

### Docker Compose

```sh
cp .env.example .env
docker compose up --build
```

On Windows use `Copy-Item .env.example .env` for the first command. Keep an existing .env intact. Open [the private workspace](http://127.0.0.1:8000). Compose includes PostgreSQL with pgvector, Redis and a Celery worker with a six-hour schedule. Keep the machine awake. The first scheduled run occurs after the interval. **Run scan** starts one immediately.

### Without Docker

Use Node 22, Python 3.11 and a Python virtual environment.

```sh
npm ci
npm run build:private
python -m pip install -r backend/requirements.txt python-dotenv
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --env-file .env
```

Copy the environment template first. This uses SQLite under `private/`. Enable collection every six hours in Settings. Rebuild after frontend edits. Docker uses Celery for the schedule. Keep the service on loopback. The server has no multi-user authentication.

### Configure your search

1. In **Settings**, import a text-based PDF, DOCX or TXT. Verify each fact and place complete statements on separate lines. Set role, city, experience and weights.
2. Select the Malaysia feeds in Settings and save, or enter comma-separated public board identifiers such as `greenhouse:your_board, lever:your_company`. Use employer board slugs. The built-in Malaysia catalogue covers 53 employers across Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee, Breezy HR, Personio and Teamtailor. The private workspace displays source health and publication dates. Listings with feed dates older than 90 days leave discovery, while tracked jobs keep their stage. Other employer listings can be pasted under **Import job** with their source URL. For salary detection, include the actual published monthly RM amounts. Do not infer undisclosed pay.
3. To use local AI, run Ollama with `llama3.2` and `all-minilm` installed. The server defaults to localhost port 11434. With Docker, the host service must be reachable from the container. Check the activity log after a scan. Missing models leave deterministic matching, keyword ranking and interview prompts available.
4. Open **Autopilot** and choose **Start agent** to rank existing jobs. Use comma-separated target titles and locations. This UAT build locks delivery at the server and keeps discovery running independently.
5. Use the application board to track manual submissions. Changing a stage records your action and never sends a message.

### Personal Windows workspace

With Python 3.11 and Node 22 installed, run **Install or Update Pursuit.cmd** to build locally, then use **Start Pursuit.cmd**. Stop an older server before upgrading. Back up the private folder first. See the [UAT checklist](docs/UAT.md).

### Optional Gmail

For optional native sync, enable Gmail API, add your Google account as a test user and create Desktop app credentials. In Settings → Connections & alerts, choose the downloaded JSON, connect and grant read-only access. Return to Pursuit, refresh and select Sync Gmail now. The scope covers your mailbox. Pursuit queries up to 100 messages per search from the last 30 days, with separate searches for JobStreet, MYFutureJobs and other known alert senders or the **Job-Alerts** label. Disconnect removes the local token. Revoke consent with Google separately. Environment credentials, if configured, remain independent.

Job Explorer also accepts HTML and plain-text .eml alerts under 4 MB without Gmail access. Job alert extraction recognizes direct links from LinkedIn, Indeed, MYFutureJobs, JobStreet, Hiredly and Glassdoor. Redirects and unfamiliar templates can leave messages in Inbox without creating a vacancy. Paste the full listing for accurate scoring. Alert snippets require manual review. Restricted platforms use the original listing link.

**Application delivery is disabled throughout v1.2 UAT.** Use the original listing to apply yourself.

## Scan for leads

The optional Python scanner brings Threads, RSS/Atom, Arbeitnow and permitted career pages into **Job Explorer → Scanner leads**. Run it separately from the dashboard's employer and Gmail scan. Use Python 3.11 from the repository root.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe main.py --dry-run
```

The offline preview prints seven sample Discord embeds using synthetic jobs and decisions. It needs no keys, database or running dashboard. For a live scan, copy the scanner settings from [.env.example](.env.example) into a private `.env` and edit [config.yaml](config.yaml). Set `OPENAI_API_KEY` for classification, `APIFY_TOKEN` for Threads and `DISCORD_WEBHOOK_URL` for alerts. Review potential provider costs first.

For **Malaysian discovery**, save alert emails from JobStreet, Hiredly, LinkedIn and MYFutureJobs as `.eml` files under `private/alerts/`. Run `python main.py --source malaysia --dry-run` for examples and `python main.py --source malaysia --csv-only --pursuit` for real alerts. [Read-only Gmail polling](docs/SCANNER.md#malaysian-job-alerts) is off by default. Pursuit uses alerts you receive and never signs in to job boards.

```sh
# With the virtual environment active
python main.py --source rss --csv-only
python main.py --pursuit
```

The first command writes new matches to `jobs_found.csv`. The second adds Discord and the private workspace for **new** matches. Use `--pursuit` on your first live run if you want those leads in Job Explorer. That option requires the private workspace dependencies and Node 22. The scanner never submits applications.

To add a feed, append a unique name, public URL and `enabled: true` to `sources.rss_feeds`. To scan every six hours, schedule the virtual environment's Python executable with the full path to `main.py` and your chosen flags. See the [scanner guide](docs/SCANNER.md) for local model settings, new providers, Task Scheduler, cron and delivery retries.

## What is measured

- Matching combines skills, reported experience, education, salary, location and career alignment. Unknown factors contribute a neutral 50. Malay and English role names share a [dictionary](lib/roles.json). Try searching for “Software Engineer” to find “Jurutera Perisian”.
- **Adaptive matching** uses other roles you saved, prepared or applied for, their outcomes and your fit votes. The same rules run in Job Explorer and Autopilot. A similar title gets the strongest weight. Two shared skills or a known employer get less. A poor-fit vote outweighs an employer rejection. Job details show the base score and up to three reasons for an adjustment of at most nine points. Switch adaptive matching off in Settings to use base scores without deleting history. Explicit dismissals still suppress recommendations. Eligibility and review checks stay in force.
- Salary views use advertised minimums and observed ranges. The map is a schematic of selected Malaysian cities. Commute matching requires an explicit duration. The skill simulator checks remaining known gaps and constraints.
- Tailoring selects and reorders existing lines. Verification checks membership in the master document. It cannot independently establish truth or preserve context across arbitrary line breaks. Preview before use. PDF export uses the browser print dialog.
- Application statistics reflect tracked stages. Employer briefs come from listing text. Interview feedback and assistant answers may be inaccurate. Assistant actions are limited to explicit controls.
- Local AI is optional. Setting CLOUD_KEY, CLOUD_ENDPOINT and CLOUD_MODEL sends text to an OpenAI-compatible chat completions service. Review [data handling](SECURITY.md) first.

## Development

```sh
npm run check
node --import tsx tests/eval.ts
python -m pip install -r backend/requirements.txt -r requirements.txt httpx
python main.py --dry-run
python -m unittest discover -s tests -v
npm run build
npm test
npm run build:private
node tests/private.mjs
```

Local browser tests use installed Chrome. CI installs Playwright Chromium. Run `node tests/tour.mjs` with Chrome, Python and FFmpeg to regenerate the tour.

The regression fixture checks seven labeled postings for salary extraction, eligibility, unsupported lines and precision at two on the clean ranking subset. It reports elapsed time and uses zero paid inference calls. Backend tests use temporary databases and mocked providers. These small fixtures cannot establish production accuracy or live model cost.

## Roadmap

The [1.2 UAT release](CHANGELOG.md) focuses on local single-user workflows. Further work includes broader multilingual extraction benchmarks, work-history grouping, consent-based live Gmail verification and a hosted deployment security review. See [contributing](CONTRIBUTING.md).
