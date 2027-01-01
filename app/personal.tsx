import { useState } from "react";
import {
  ArrowUpRight,
  Bell,
  Mail,
  ArrowRight,
  Newspaper,
  CheckCircle2,
  Sparkles,
  Search,
  RefreshCw,
} from "lucide-react";
import { State, Profile, Match, ago, has, money } from "../lib/engine";
export type Api = (path: string, body?: unknown) => Promise<any>;
export const tracks: Record<string, [RegExp, string[], string]> = {
  "Software Engineer": [
    /software|front.?end|full.?stack|backend|developer|web engineer/i,
    ["JavaScript", "React", "Git", "SQL", "Python", "Java", "Testing"],
    "Ship a small tested web application with a public demo and a deployment guide.",
  ],
  "IT Support": [
    /help.?desk|service desk|it support|desktop support|technical support|it executive/i,
    [
      "Windows",
      "Troubleshooting",
      "Active Directory",
      "Networking",
      "Microsoft 365",
      "PowerShell",
    ],
    "Build a support lab and document three incidents. Consider CompTIA A+ if target listings request it.",
  ],
  "Data Analyst": [
    /analytics|data analyst|business intelligence|data scien/i,
    ["SQL", "Power BI", "Excel", "Python", "Tableau"],
    "Publish a SQL analysis and a dashboard. Consider PL-300 for Power BI roles.",
  ],
  "Cybersecurity Analyst": [
    /security|soc analyst|incident response/i,
    ["SIEM", "Linux", "Cybersecurity", "Networking", "Firewall"],
    "Build a log monitoring lab and document a detection. Check Security+ requirements.",
  ],
  "Cloud Engineer": [
    /devops|cloud|infrastructure|site reliability/i,
    ["AWS", "Azure", "Docker", "Linux", "Kubernetes", "Terraform"],
    "Deploy a sample service with infrastructure as code and a cost budget.",
  ],
  "Business Analyst": [
    /business analyst|product analyst|project coordinator|project manager/i,
    ["Communication", "Excel", "Jira", "SQL", "Analytics"],
    "Write a requirements brief and acceptance criteria for a real workflow.",
  ],
  Finance: [
    /accountant|audit|financ|payroll/i,
    ["Excel", "Accounting", "SAP", "Audit", "Finance"],
    "Create a reconciliation report with an audit trail.",
  ],
  Marketing: [
    /market|social media|sales|account executive/i,
    ["SEO", "Marketing", "Sales", "Analytics", "Communication"],
    "Test a campaign with a small budget and report conversion metrics.",
  ],
};
export function paths(jobs: Match[], resume: string) {
  return Object.entries(tracks)
    .map(([name, [test, keys, project]]) => {
      const rows = jobs.filter((j) => test.test(j.title) && !j.partial);
      const demand = keys
        .map((k) => ({ k, n: rows.filter((j) => j.need.includes(k)).length }))
        .filter((x) => x.n)
        .sort((a, b) => b.n - a.n);
      const total = demand.reduce((n, x) => n + x.n, 0);
      const covered = demand
        .filter((x) => has(resume, x.k))
        .reduce((n, x) => n + x.n, 0);
      const gaps = demand.filter((x) => !has(resume, x.k));
      return {
        name,
        rows,
        project,
        gaps,
        total,
        covered,
        pct: Math.round((100 * covered) / Math.max(1, total)),
      };
    })
    .filter((t) => t.rows.length)
    .sort((a, b) => b.pct - a.pct || b.rows.length - a.rows.length);
}
export function Onboard({
  profile,
  jobs,
  set,
}: {
  profile: Profile;
  jobs: Match[];
  set: (p: Profile) => void;
}) {
  const rec = paths(jobs, profile.resume);
  return (
    <div className="assistBox">
      <h2>Find your starting point</h2>
      <p>
        {profile.resume
          ? "Suggested paths from your résumé and skills mentioned in current listings. Select one and save your profile."
          : "Import your résumé below to find career paths. You can also choose a target now and refine it later."}
      </p>
      <div className="actions">
        {rec.slice(0, 4).map((r) => (
          <button
            key={r.name}
            className={"btn " + (profile.role === r.name ? "active" : "")}
            onClick={() => set({ ...profile, role: r.name })}
          >
            {r.name} · {r.rows.length}
          </button>
        ))}
      </div>
      {!profile.city && (
        <button
          className="link"
          onClick={() => set({ ...profile, city: "Kuala Lumpur" })}
        >
          Use Kuala Lumpur <ArrowRight size={14} />
        </button>
      )}
    </div>
  );
}
export function CareerPaths({
  jobs,
  p,
  open,
}: {
  jobs: Match[];
  p: Profile;
  open: (j: Match) => void;
}) {
  const [role, pick] = useState(""),
    [learn, set] = useState<string[]>([]);
  const rows = paths(jobs, p.resume),
    r = rows.find((x) => x.name === role) || rows[0];
  if (!r) return null;
  return (
    <section className="panel block">
      <div className="between">
        <h2>Career paths</h2>
        <select
          aria-label="Career path"
          value={r.name}
          onChange={(e) => {
            pick(e.target.value);
            set([]);
          }}
        >
          {rows.map((x) => (
            <option key={x.name}>{x.name}</option>
          ))}
        </select>
      </div>
      <p>
        {r.rows.length} role titles · share of selected skill mentions covered
        by your résumé · no hiring probability
      </p>
      <div className="pathGrid">
        {rows.slice(0, 8).map((x) => (
          <button
            key={x.name}
            className={"pathCard " + (x === r ? "picked" : "")}
            onClick={() => {
              pick(x.name);
              set([]);
            }}
          >
            {x.name}
            <strong>
              {p.resume && x.total ? x.pct + "%" : x.rows.length + " roles"}
            </strong>
          </button>
        ))}
      </div>
      <div className="actions">
        {r.gaps.map((x) => (
          <label key={x.k}>
            <input
              type="checkbox"
              checked={learn.includes(x.k)}
              onChange={() =>
                set(
                  learn.includes(x.k)
                    ? learn.filter((s) => s !== x.k)
                    : [...learn, x.k],
                )
              }
            />{" "}
            {x.k} · {x.n} roles
          </label>
        ))}
      </div>
      {r.total > 0 && (
        <b>
          Current {r.pct}% → with selected skills{" "}
          {Math.round(
            (100 *
              (r.covered +
                r.gaps
                  .filter((x) => learn.includes(x.k))
                  .reduce((n, x) => n + x.n, 0))) /
              r.total,
          )}
          %
        </b>
      )}
      <p>{r.project}</p>
      {r.rows
        .filter((j) => !learn.length || learn.some((x) => j.need.includes(x)))
        .slice(0, 3)
        .map((j) => (
          <button className="titleLink" key={j.id} onClick={() => open(j)}>
            {j.title} · {j.company}
          </button>
        ))}
    </section>
  );
}
export function Briefing({
  jobs,
  open,
  explore,
}: {
  jobs: Match[];
  open: (j: Match) => void;
  explore: (q: string) => void;
}) {
  const [q, set] = useState("");
  const now = Date.now(),
    fresh = jobs.filter(
      (j) =>
        now - (j.received || j.posted || j.time) < 86400000 && j.stage === 0,
    );
  const due = jobs.filter(
    (j) =>
      !j.partial && j.stage < 3 && j.expires && j.expires - now < 3 * 86400000,
  );
  const next =
    due[0] ||
    fresh.find((j) => !j.partial) ||
    jobs.find((j) => !j.stage && !j.partial);
  return (
    <section className="panel brief">
      <div className="briefText">
        <h2>
          <Sparkles size={17} />
          Daily briefing
        </h2>
        <p>
          {fresh.length} new in 24h · {jobs.filter((j) => j.stage === 2).length}{" "}
          prepared · {due.length} closing within 3 days
        </p>
        {next && (
          <button className="titleLink" onClick={() => open(next)}>
            {due.length
              ? "Closing soon"
              : next.personalized
                ? "Suggested"
                : "Recent"}{" "}
            · {next.title} at {next.company} ↗
          </button>
        )}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          explore(q);
        }}
      >
        <Search size={16} />
        <input
          aria-label="Find jobs across all sites"
          placeholder="Role, skill or employer"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        <button className="primary">Find jobs</button>
      </form>
    </section>
  );
}
export function Outcomes({ jobs }: { jobs: Match[] }) {
  const applied = jobs.filter(
    (j) => j.stage >= 3 || j.transitions?.some((t) => t.stage >= 3),
  );
  const [dim, set] = useState("Source");
  const table = new Map<
    string,
    { n: number; reply: number; interview: number; days: number[] }
  >();
  for (const j of applied) {
    const key =
      dim === "Source"
        ? j.source
        : dim === "Employer"
          ? j.company
          : dim === "Industry / role"
            ? Object.entries(tracks).find(([, v]) => v[0].test(j.title))?.[0] ||
              "Other"
            : dim === "Skill"
              ? j.need[0] || "Unknown"
              : j.appliedVersion
                ? j.company + " · " + j.title + " · v" + j.appliedVersion
                : "Unrecorded";
    for (const k of dim === "Skill" && j.need.length ? j.need : [key]) {
      const row = table.get(k) || { n: 0, reply: 0, interview: 0, days: [] };
      row.n++;
      const history = j.transitions || [],
        start = history.find((x) => x.stage === 3),
        response = history.find(
          (x) => x.stage >= 4 && x.time > (start?.time || 0),
        );
      if (response || j.stage >= 4) row.reply++;
      if (
        [5, 6].includes(j.stage) ||
        history.some((x) => [5, 6].includes(x.stage))
      )
        row.interview++;
      if (start && response)
        row.days.push((response.time - start.time) / 86400000);
      table.set(k, row);
    }
  }
  return (
    <section className="panel block">
      <div className="between">
        <h2>Application outcomes</h2>
        <select
          aria-label="Outcome dimension"
          value={dim}
          onChange={(e) => set(e.target.value)}
        >
          {[
            "Source",
            "Employer",
            "Industry / role",
            "Skill",
            "Resume version",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <p>
        Based on tracked stage changes. A rejection counts as a response. Days
        measure the time from Applied to the first recorded response.
      </p>
      {table.size === 0 ? (
        <p>
          No applications recorded. Move a job to Applied after submitting
          manually to begin tracking.
        </p>
      ) : (
        <div className="tableWrap">
          <table>
            <thead>
              <tr>
                {[
                  dim,
                  "Applied",
                  "Reply rate",
                  "Interview rate",
                  "Avg days",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...table]
                .sort((a, b) => b[1].n - a[1].n)
                .map(([k, x]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{x.n}</td>
                    <td>{Math.round((x.reply * 100) / x.n)}%</td>
                    <td>{Math.round((x.interview * 100) / x.n)}%</td>
                    <td>
                      {x.days.length
                        ? (
                            x.days.reduce((a, b) => a + b, 0) / x.days.length
                          ).toFixed(1)
                        : "—"}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
type Headline = { title: string; url: string; date: string; publisher: string };
export function Research({
  j,
  jobs,
  api,
  check,
  profile,
}: {
  j: Match;
  jobs: Match[];
  api?: Api;
  check: () => Promise<void>;
  profile: Profile;
}) {
  const [busy, wait] = useState(""),
    [err, error] = useState(""),
    [news, show] = useState<{ news: Headline[]; risks: Headline[] }>(),
    [panel, feedback] = useState<Record<string, string>>();
  const peers = jobs.filter((x) => x.company === j.company),
    sample = peers
      .filter((x) => x.pay)
      .map((x) => x.pay)
      .sort((a, b) => a - b);
  const query = encodeURIComponent('"' + j.company + '" Malaysia ');
  async function request(task: string) {
    wait(task);
    error("");
    try {
      if (task === "recheck") await check();
      else if (api) {
        let r = await api(task, { id: j.id });
        if (task === "panel") feedback(r);
        else show(r);
      }
    } catch (e) {
      error(String(e));
    } finally {
      wait("");
    }
  }
  return (
    <div className="assistBox">
      <div className="between">
        <h2>Employer research</h2>
        {j.board && api && (
          <button
            disabled={!!busy}
            className="btn"
            onClick={() => request("recheck")}
          >
            <RefreshCw size={15} />
            {busy === "recheck" ? "Checking…" : "Check listing"}
          </button>
        )}
      </div>
      <p>
        {peers.length} current listings ·{" "}
        {sample.length
          ? "Published monthly floors " +
            money(sample[0]) +
            " to " +
            money(sample.at(-1)!) +
            " · n=" +
            sample.length
          : "No published salary sample"}
      </p>
      <p>
        {j.body
          .split(/\n|(?<=[.!?])\s+/)
          .find((x) => x.includes(j.company) && x.length > 50)
          ?.slice(0, 320) ||
          "See the original job description for employer context."}
      </p>
      <div className="actions">
        {j.board && api && (
          <button
            disabled={!!busy}
            className="btn"
            onClick={() => request("research")}
          >
            <Newspaper size={15} />
            {busy === "research" ? "Checking…" : "News & layoffs"}
          </button>
        )}
        {[
          "company overview",
          "employee reviews culture",
          "interview experiences",
          "salary benchmarks",
        ].map((t) => (
          <a
            className="link"
            href={
              "https://www.google.com/search?q=" + query + encodeURIComponent(t)
            }
            target="_blank"
            rel="noreferrer"
            key={t}
          >
            {t} ↗
          </a>
        ))}
      </div>
      {news && (
        <>
          <p>
            Recent headlines · {news.risks.length} possible workforce-related
            headlines. Check the publisher before drawing conclusions.
          </p>
          {[
            ...new Map(
              [...news.risks, ...news.news].map((x) => [x.url, x]),
            ).values(),
          ].map((x) => (
            <a
              key={x.url}
              className="titleLink"
              rel="noreferrer"
              target="_blank"
              href={x.url}
            >
              {x.title}
              <small>
                {x.date} · {x.publisher}
              </small>
            </a>
          ))}
        </>
      )}
      {api && profile.resume && (
        <button
          className="btn"
          disabled={!!busy}
          onClick={() => request("panel")}
        >
          {busy === "panel"
            ? "Reviewing your experience…"
            : "Simulate four recruiter perspectives"}
        </button>
      )}
      {panel &&
        Object.entries(panel).map(([k, v]) => (
          <div key={k}>
            <b>{k}</b>
            <p>{v}</p>
          </div>
        ))}
      {err && <p role="status">{err}</p>}
    </div>
  );
}
export function Connections({
  refresh,
  state,
  api,
  notify,
}: {
  refresh: (s: State) => void;
  state: State;
  api: Api;
  notify: (t: string) => void;
}) {
  const [topic, set] = useState(state.phoneTopic),
    enabled = state.gmail,
    [client, installed] = useState(state.desktopClient),
    [syncing, busy] = useState(false);
  return (
    <div className="assistBox">
      <h2>Connections & alerts</h2>
      <p>
        Gmail ·{" "}
        {enabled
          ? "Native read-only connection"
          : state.gmailSync
            ? "Codex imports active · native sign-in pending"
            : "Not connected"}
        . Sending is locked in this build.
      </p>
      {client && !enabled && (
        <p>
          Google sign-in is pending. Start a fresh connection here if the
          previous tab expired. The first read-only sync runs after consent.
        </p>
      )}
      {enabled && state.health?.Gmail?.error && (
        <div className="warn">
          Gmail sync failed. Retry the sync or reconnect your account. Existing
          jobs are preserved.
        </div>
      )}
      {state.nativeSync?.mail && (
        <section aria-label="Native Gmail import diagnostics">
          <b>
            Last native check · {ago(state.nativeSync.time)} ·{" "}
            {state.nativeSync.new} new jobs
          </b>
          <p>
            Up to 100 messages per source search over 30 days. Only unseen mail
            is processed.
          </p>
          {Object.entries(state.nativeSync.mail).map(([name, m]) => (
            <div key={name} className="between">
              <strong>{name}</strong>
              <small>
                {!m.messages
                  ? "No messages"
                  : !m.checked
                    ? "No unseen mail"
                    : m.checked +
                      " checked · " +
                      m.links +
                      " job links · " +
                      m.skipped +
                      " skipped · " +
                      m.unparsed +
                      " without usable links"}
              </small>
            </div>
          ))}
        </section>
      )}
      {!client && !enabled && (
        <div>
          <p>
            In your own Google Cloud project,{" "}
            <a
              href="https://console.cloud.google.com/apis/library/gmail.googleapis.com"
              target="_blank"
              rel="noreferrer"
            >
              enable Gmail API
            </a>
            , configure Google Auth Platform and add yourself under Audience →
            Test users.{" "}
            <a
              href="https://console.cloud.google.com/auth/clients"
              target="_blank"
              rel="noreferrer"
            >
              Create a Desktop app client
            </a>{" "}
            and download its JSON.
          </p>
          <label>
            Choose Google desktop JSON (stored privately on this PC)
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  if (f.size > 16384)
                    throw Error(
                      "Choose the small Google Desktop app JSON file.",
                    );
                  const c = JSON.parse(await f.text()).installed;
                  if (!c) throw Error("Choose Desktop app credentials.");
                  await api("google/client", {
                    client_id: c.client_id,
                    client_secret: c.client_secret,
                  });
                  installed(true);
                } catch {
                  notify(
                    "Could not install client. Check the Desktop app JSON and refresh Settings.",
                  );
                }
              }}
            />
          </label>
        </div>
      )}
      <p>
        Google grants mailbox-wide read access. Pursuit searches recent alert
        senders and Job-Alerts labeled mail. Save a search on{" "}
        <a href="https://my.jobstreet.com/" target="_blank" rel="noreferrer">
          JobStreet
        </a>
        ,{" "}
        <a href="https://my.hiredly.com/" target="_blank" rel="noreferrer">
          Hiredly
        </a>{" "}
        or{" "}
        <a
          href="https://www.linkedin.com/jobs/"
          target="_blank"
          rel="noreferrer"
        >
          LinkedIn
        </a>{" "}
        and check matching notifications in{" "}
        <a
          href="https://www.myfuturejobs.gov.my/"
          target="_blank"
          rel="noreferrer"
        >
          MYFutureJobs
        </a>
        . Only recognizable vacancy links are imported.
      </p>
      {enabled && (
        <button
          className="btn"
          disabled={syncing}
          onClick={async () => {
            busy(true);
            try {
              const r = await api("google/sync", {});
              refresh(await api("state"));
              notify(r.new + " new jobs imported.");
            } catch (e) {
              notify(String(e));
              await api("state")
                .then(refresh)
                .catch(() => {});
            } finally {
              busy(false);
            }
          }}
        >
          {syncing ? "Checking alerts…" : "Sync Gmail now"}
        </button>
      )}
      {client && (
        <button
          className="btn"
          onClick={async () => {
            try {
              if (enabled) {
                await api("google/disconnect", {});
                refresh(await api("state"));
              } else {
                const r = await api("google/connect", {});
                window.location.assign(r.url);
              }
            } catch (e) {
              notify(String(e));
            }
          }}
        >
          <Mail size={15} />
          {enabled ? "Disconnect native token" : "Connect read-only Gmail"}
        </button>
      )}
      <p>
        Mobile briefing via ntfy.sh · optional. Only the daily count leaves this
        computer. Anyone with the private topic can read that count. Subscribe
        in the ntfy mobile app.
      </p>
      <button
        className="btn"
        onClick={async () => {
          try {
            let r = await api("phone", { enabled: !topic });
            set(r.topic);
          } catch (e) {
            notify(String(e));
          }
        }}
      >
        <Bell size={15} />
        {topic ? "Disable mobile alerts" : "Enable mobile briefing"}
      </button>
      {topic && <code style={{ overflowWrap: "anywhere" }}>{topic}</code>}
    </div>
  );
}
