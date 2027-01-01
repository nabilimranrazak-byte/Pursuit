# Pursuit 1.2 · UAT

## Discovery and feedback

1. Run `python main.py --source malaysia --dry-run`. Expect one preview for each of four boards and zero writes or notifications.
2. Import a synthetic alert for “Jurutera Perisian Junior” and look it up as “Software Engineer”. Verify the original link and partial listing warning.
3. Save a different role with the same title. Check the score adjustment and its explanation. Unsaving removes that signal. Marking a role as a poor fit should lower the score for similar roles.
4. Turn off adaptive matching, reload, and check that scores revert while application history and the submission lock remain intact.

Open [the private workspace](http://127.0.0.1:8000). Port 4173 is the fictional demo. Follow the [installation guide](../README.md#run-privately) first. On Windows, double-click **Start Pursuit.cmd** after installation. The launcher uses the existing build, keeps delivery disabled and listens only on this computer.

## Suggested acceptance checks

Open **Autopilot** in the private build. Start the job search agent with a saved résumé and comma-separated target titles and locations. The dashboard status opens the review queue. The agent ranks stored jobs immediately, after employer scans, and within a minute of workspace changes such as email imports. Keep the local service running. Pause agent stops ranking. To also stop automatic collection, uncheck the schedule in Settings and pause any separate Codex automation.

Review the salary and qualification warnings, open the original listing, then expand **Preview résumé draft**. **Move to Prepared** stores the version locally. Dismiss records negative feedback. The queue holds up to 15 matches and the daily draft budget counts unique vacancies by Malaysia date. Re-ranking the same job uses no extra slot. A role can appear without a draft if the listing is partial, needs verification, has no shared skills or the budget has been used. No step submits applications.

| Check | Expected result |
|---|---|
| Open the employer feeds indicator | Each configured board shows its latest status and count. A failed check preserves the previous snapshot. |
| Filter Workable, then try Klang Valley and Graduate & junior roles | Save a search, clear filters and restore it in the same browser. Check that its criteria return. |
| Open an employer posting and recheck | Compare with the original. An unavailable provider should leave the record intact. |
| Check Career Intelligence and Skill Graph | Try another skill and compare opportunity counts. Check sample sizes for advertised pay. |
| Check company research and interview feedback | Inspect headline links and distinguish the simulated panel from real employer feedback. |
| Review an AI rewrite | Verify details before approving a new master statement. Reject exaggerated claims. |
| Run scan | Progress names the current source. A second scan keeps the same job IDs unless the employer changes the feed. |
| Search Job Explorer for a role and filter by employer and date | Results respect all selected filters. Opening a record shows posting date, evidence, salary if known and the original link. |
| Select two jobs and compare | Both show responsibilities, conditions, gaps and source information. |
| Save a job, move it to Prepared and reload | The stage persists. Moving a card does not submit an application. |
| Fill Settings with a target role, experience, city and a master résumé | Keyword matching updates after saving. Run another scan for local semantic matching. The first full embedding pass can take several minutes. |
| Open Resume Studio from a vacancy | Review the draft, use AI reorder, save a version and export DOCX or Print / PDF. An unsupported extra line blocks saving and export. |
| Try Interview Lab | Submit a sample response and review the coaching. |
| Set an Autopilot threshold and preview rules | Unknown pay, commute or other incomplete information may leave no eligible automatic submissions. Delivery stays locked even when previewing automatic rules. |
| Test an alert | Job Explorer → Import job → Import job alert email accepts HTML .eml files. Use Complete listing to add a verified company and description. Redirect-only alerts may need manual pasting. |

For each problem, record the screen, vacancy, steps, expected result and actual result. Remove personal details from screenshots.

## Gmail during UAT

The optional native integration uses read-only Google OAuth. Connect in Settings, then use **Sync Gmail now**. Scheduled scans include Gmail when connected. External automation schedules and account credentials are not bundled.

Use **Gmail alerts** to see imported jobs, and **Source health** to check the last import and source counts. Only alerts with recognizable direct job links are imported. The native connector stores imported mail excerpts locally. Listings expire from discovery after 30 days. When one active employer feed entry matches the company, title and city, the app shows its description for review while preserving the alert. Open the original post, then choose **Complete listing** to fill in missing information. Automated sending is disabled on this installation.

To stop native imports, disconnect in Settings and revoke the Google grant. Remove any separately configured environment credentials.

## Coverage and limits

- The Malaysia catalogue includes 53 employers across Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee, Breezy HR, Personio and Teamtailor. Dated listings older than 90 days are excluded from active discovery. A published posting can still be filled or withdrawn. Open the employer link before applying.
- LinkedIn, Indeed, MYFutureJobs, JobStreet, Hiredly and Glassdoor require imported alert emails, connected Gmail alerts or manually pasted listings. No automated sign-ins or platform form submissions are performed.
- A scan runs approximately every six hours when scheduling is enabled and the local service is running. Discovery is independent of the application pause control.
- Skills, eligibility and monthly salary are extracted heuristically. Few employers publish salaries. Review the original evidence. The map covers selected Malaysian cities and does not calculate travel times.
- The assistant can suggest and prepare drafts. Drafts use approved master statements. AI edits require your review. Explicit votes affect related roles by three points. Same-title screening adds one, interview or offer adds two and rejection subtracts one from other matches. Combined adjustment is capped at nine points in either direction. Review their original context, especially job titles and dates.
- This build is designed for local single-user testing. Do not expose it to a network.
