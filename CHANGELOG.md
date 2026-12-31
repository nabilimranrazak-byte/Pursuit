# Changelog

## 1.2.0 · Malaysia discovery and adaptive matching

- Scan saved JobStreet, Hiredly, LinkedIn and MYFutureJobs alerts alongside Threads, RSS, Arbeitnow and configured career pages. Read-only Gmail is optional.
- Recognize Malay and English role names, mixed-language hiring phrases, graduate opportunities and closed ads. Keep listing text for verification.
- Export new matches to CSV and Discord with SQLite deduplication and delivery retries. Send leads to private review with `--pursuit`.
- Learn from saved roles, fit votes and application stages locally. Inspect score adjustments in Job Explorer or turn them off in Settings.
- Preserve existing profiles and the application submission lock.

## 1.1.0 · Personal UAT

- Expanded Malaysia discovery to 53 employers across Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee, Breezy HR, Personio and Teamtailor.
- Added saved filters, source switching, freshness checks, daily briefing, richer Malay and English parsing and feedback from application outcomes.
- Added optional read-only Google OAuth, count-only phone briefings, company headlines, career simulations, application analysis, interview panel feedback and reviewed résumé edits.
- Locked submission on the server. Added Windows setup scripts, release tests and dependency audits.

## 1.0.0 · Local UAT

- Added a selectable 18-employer Malaysia catalogue, published dates, employer and recency filters, scan progress and per-source health.
- Added SmartRecruiters pagination, Ashby, HTML email import, offline alert completion and local six-hour scheduling.
- Excluded stale dated feeds and duplicate application URLs. Added checks for misleading company financial figures and annual compensation.
- Restricted local model tailoring to verified master-line IDs and tested Ollama with synthetic history.
- Added local acceptance instructions and a Windows launcher with delivery disabled.

## 0.9.0 · Preview

Initial portfolio demo and private single-user workspace. Includes a shared ranking engine, employer feeds, Gmail alert integration, local AI adapters, versioned résumé editing, submission controls, pipeline tracking, skill simulation, interview practice and automated browser and service tests.
