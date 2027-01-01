# Multi-source discovery

Run one pass from the repository root. The scanner has a separate schedule and search configuration so the dashboard's **Run scan** button cannot unexpectedly spend inference or Apify credits.

## First run

On Windows with Python 3.11, use PowerShell. Reuse your virtual environment if it already exists.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe main.py --dry-run
```

On macOS or Linux use `python3 -m venv .venv` and substitute `.venv/bin/python` for the Windows executable. The remaining examples assume the environment is active.

With the supplied config, each of seven sources returns four fixtures. One duplicate, one excluded senior role and one low-confidence item leave one example embed per source. No requests, CSV, database, workspace edits or credentials are involved. Edited search rules may change these numbers.

## Malaysian job alerts

Set up alerts on [JobStreet](https://help.my.jobstreet.com/article/What-are-Jobstreet-Job-Alerts-JS), [Hiredly](https://my.hiredly.com/Software-Developer-jobs), [LinkedIn](https://www.linkedin.com/help/linkedin/answer/a511279/job-alerts-on-linkedin?lang=en) and [MYFutureJobs](https://www.myfuturejobs.gov.my/). Select a Malaysian search location where available. Pursuit reads job links in alerts you receive. It has no direct job-board credentials or access to private listings.

1. Put exported HTML or plain-text `.eml` messages in `private/alerts/` beside the default config's project root. Use a dedicated folder. The scanner reads at most the newest 50 files, each at most 4 MB. It ignores messages older than 30 days, obvious account messages and application receipts. A missing Date header falls back to file modification time.
2. For automatic email collection, install the backend requirements, connect read-only Gmail in Pursuit Settings, and set `sources.malaysia.gmail: true` in YAML. Leave it false for files only. The scanner checks the last 30 days with a separate sender query and a maximum of 50 messages per board. Choose boards with `providers` and adjust `max_messages` between 1 and 100.
3. Use `python main.py --dry-run --source malaysia` for fixtures. After configuring live classification, run `python main.py --source malaysia --csv-only --pursuit` for all four boards or replace `malaysia` with `jobstreet`, `hiredly`, `linkedin` or `myfuturejobs`. Repeat using the schedule below.

Only the short link label, recognized location, platform and canonical HTTPS job URL with its derived ID enter the classification pipeline. Treat even a job label as potentially sensitive and use a local model for private alerts. Links are parsed locally. Pursuit never follows mail redirects. It recognizes some same-platform wrappers and strips tracking parameters. Unrecognized templates and links without job labels may need manual import. Alert dates are not publication dates. The workspace keeps these entries for 30 days from discovery unless tracked.

### Bilingual matching

The [shared vocabulary](../lib/roles.json) maps titles such as “pembangun perisian” and “jurutera perisian”. The title and body must still indicate a targeted role. Employer phrases such as “kami sedang mencari”, “jawatan kosong” and “graduan baharu” provide context to the model. The prefilter rejects common job-seeker statements and closed ads. A model reviews geographic restrictions and eligibility. Verify any ambiguous translation, especially the salary period.

Adaptive matching runs locally in the review workspace after import. It never sends your choices to a classifier. A similar title earns one point for Saved, two for Prepared, three for Applied or Screening and four for Interview or Offer. Rejected subtracts one point for the same role. A fit vote overrides that role's stage with +4 or −4. Shared skills or a known employer contribute smaller adjustments. One listing contributes once, and never to itself. Undoing a choice updates the next ranking. The dashboard displays the strongest three signals and limits the combined adjustment to ±9.

## Configure live classification

Keep an existing `.env` intact. Copy just the relevant entries from [the template](../.env.example) into the file next to your YAML. Environment variables already set in your shell take precedence.

| Variable | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Credential for the selected Chat Completions server |
| `OPENAI_BASE_URL` | Server API root including `/v1`. The SDK appends `/chat/completions` |
| `LLM_MODEL` | Model identifier, default `gpt-4o-mini` |
| `LLM_JSON_MODE` | Default `schema`. Set `object` for JSON-only compatible servers. Both modes validate all eight fields locally |
| `APIFY_TOKEN` | Enables paid public Threads searches when the source is enabled |
| `DISCORD_WEBHOOK_URL` | Private incoming Discord webhook. Omit with `--csv-only` |

For a local OpenAI-compatible server, use a model installed on that server. For example, if your local Ollama instance supports JSON mode, use the following settings. The placeholder key is only for a local server that ignores credentials.

```dotenv
OPENAI_BASE_URL=http://127.0.0.1:11434/v1
OPENAI_API_KEY=local
LLM_MODEL=llama3.2
LLM_JSON_MODE=object
```

The scanner uses its own environment variables independently of the dashboard's `CLOUD_*` settings. Model input includes the search criteria, listing metadata and up to 12,000 characters of posting text. The classifier has no tools or access to the workspace, résumé or email. A cloud service can charge for each classification.

## Choose the outputs

| Command | Effect |
| --- | --- |
| `python main.py --dry-run --source threads` | Preview one simulated stream |
| `python main.py --source rss --csv-only` | Check all enabled feeds, use the configured model and export new CSV rows |
| `python main.py --source arbeitnow` | Check one board and deliver to CSV and Discord |
| `python main.py --csv-only --pursuit` | Write CSV and send new leads to the private review workspace, keeping Discord off |
| `python main.py --pursuit` | Run all enabled sources with CSV, Discord and private review |
| `python main.py --config private/search.yaml` | Use another config and its adjacent .env. Relative output paths start in that directory |

Choose your destinations **before the first live run**. Adding a destination later only affects newly accepted jobs. Without a Threads token, a combined run warns and skips Threads. A Threads-only live run requires the token. Select a group with `--source rss`, `threads`, `job_board_api` or `career_pages`, or use a single enabled source name.

### Review in Pursuit

For the optional `--pursuit` handoff, install Node 22 and the private service dependencies in the same checkout.

```sh
npm ci
python -m pip install -r backend/requirements.txt -r requirements.txt
npm run build:private
python main.py --source rss --csv-only --pursuit
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --env-file .env
```

Open [the private dashboard](http://127.0.0.1:8000) or refresh an existing session. Select **Scanner leads** in Job Explorer. The filter appears when there are active leads. The CLI writes through the same workspace store as the server. Use the same `PURSUIT_HOME` (default `private/`) or the same reachable `DATABASE_URL` for both. The standalone CLI runs on the host. It is not bundled in the Compose image.

The handoff accepts HTTPS links published within 30 days, with a five-minute clock tolerance. Undated leads use discovery time. Untracked leads expire after 30 days from publication or discovery. CSV and Discord have no age cutoff. The workspace keeps existing jobs, stages and votes. If a full employer listing later arrives for the same URL, it can fill in the incomplete posting. The scanner's confidence describes the listing's relevance to the search. Pursuit scores your own profile separately, using the original listing text for pay and skills. Check the source and use **Complete listing** before relying on it. The scanner cannot apply for you.

## Tune and extend sources

Edit [config.yaml](../config.yaml). Each source has an `enabled` switch. The case-insensitive filter checks the title and body for whole excluded terms first, then requires a keyword or target role. Broad exclusions such as `lead` can discard junior ads that mention a team lead. The model checks target roles, preferred locations and remote restrictions. Keep only positive results at or above `min_confidence`. Independently check eligibility and salary.

- **Threads** uses the [Scraping Solutions actor](https://apify.com/scraping_solutions/threads-search-scraper) through [Apify runs](https://docs.apify.com/api/v2/actors-runs-post). It sends all keywords in a single request and reads public post IDs, URLs, text and dates. Set cost controls in Apify. The six keywords plus four Malay terms in `threads.extra_keywords` request up to 20 results each. Local deduplication happens after the actor runs.
- **RSS or Atom** uses feed IDs or a hashed listing link. The [We Work Remotely programming feed](https://weworkremotely.com/remote-job-rss-feed) is enabled. Keep its attribution and original links. Add this entry under `sources.rss_feeds` to enable another public category.

  ```yaml
  - name: wwr_frontend
    url: https://weworkremotely.com/categories/remote-front-end-programming-jobs.rss
    enabled: true
  ```

- **Job API** reads up to `max_results` from the first page of [Arbeitnow](https://www.arbeitnow.com/blog/job-board-api), using its slug. This feed includes many European positions. For JSearch or approved LinkedIn, JobStreet or Indeed APIs or Apify actors, implement another `JobSource.fetch()` in [job_board_api_source.py](../sources/job_board_api_source.py). Read credentials from environment variables, map each response to [JobPost](../sources/base.py), preserve the original job link and register the provider in [Sources.enabled](../sources/__init__.py). Add a success fixture and a failure test before switching the provider. These extra providers are extension points.
- **Career pages** use the disabled example as a template. Choose a permitted page whose HTML contains each vacancy without JavaScript. Set the repeated item selector, then title and anchor selectors relative to that item. Links resolve against the final page URL and supply a hashed ID. Only configure trusted sources and respect their access terms and polling limits.

## Schedule and recover

In Windows Task Scheduler, create a daily task that repeats every six hours indefinitely. Set **Program/script** to the absolute path of `.venv\Scripts\python.exe`, **Add arguments** to `"C:\path to\Pursuit\main.py" --csv-only --pursuit`, and **Start in** to the repository folder. Ensure Node is available to the task. Choose **Do not start a new instance** if a prior run is still active.

For cron, replace both paths with your installation paths. Remove `--csv-only` to enable configured Discord alerts.

```cron
0 */6 * * * cd /opt/Pursuit && /opt/Pursuit/.venv/bin/python main.py --csv-only --pursuit >> private/scanner.log 2>&1
```

Create the log directory first. Keep one scheduler per scanner database. Exit code 0 means the selected pass finished, 1 indicates a provider, classification or output failure, and 2 indicates a usage or configuration problem. Check the per-source counts. A delivery retry can increase output counts even when there are no new matches.

SQLite enforces both source plus ID and normalized URL uniqueness. Normalization removes common tracking keys and keeps job-identifying queries and hash routes. Unrelated aggregator links to the same vacancy may survive. Changing the search settings makes rejected items eligible again. Model errors are retried if the listing reappears. Failed deliveries stay queued for the next run with that source and destination, even if the listing disappears. Close a locked CSV and rerun. Discord calls are spaced at least half a second apart and respect [rate-limit responses](https://docs.discord.com/developers/topics/rate-limits). A timeout after remote acceptance can still cause a duplicate notification. Protect the CSV, database and any custom output paths as private data.
