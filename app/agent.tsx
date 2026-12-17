import { useState } from "react";
import {
  Bot,
  Pause,
  Play,
  RotateCw,
  FileCheck2,
  ShieldCheck,
} from "lucide-react";
import { State, Match, ago, salary, verified } from "../lib/engine";
import { Api } from "./personal";

export function ReviewAgent({
  state,
  jobs,
  api,
  load,
  notify,
  open,
  prepare,
  dismiss,
  go,
}: {
  state: State;
  jobs: Match[];
  api: Api;
  load: (s: State) => void;
  notify: (t: string) => void;
  open: (j: Match) => void;
  prepare: (job: Match, draft: string) => void;
  dismiss: (j: Match) => void;
  go: (i: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const a = state.agent,
    last = a?.history?.[0],
    p = state.profile;
  const queue = (a?.items || []).flatMap((x) => {
    const j = jobs.find(
      (j) => j.id === x.id && j.stage < 2 && j.vote >= 0 && !j.versions?.length,
    );
    return j
      ? [
          {
            j,
            draft:
              x.draft && verified(x.draft, p) && !j.review && !j.partial
                ? x.draft
                : "",
          },
        ]
      : [];
  });
  async function command(action: string) {
    setBusy(true);
    try {
      const next = await api("agent", { action });
      load(next);
      notify(next.events[0]?.text || "Agent updated");
    } catch (e) {
      notify(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel block agentBox">
      <div className="between">
        <div className="row">
          <Bot size={23} />
          <h2>Job search agent</h2>
        </div>
        <button
          disabled={busy}
          className="btn"
          onClick={() => command(a?.enabled ? "pause" : "start")}
        >
          {a?.enabled ? <Pause /> : <Play />}
          {a?.enabled ? "Pause agent" : "Start agent"}
        </button>
      </div>
      <div className="row">
        <ShieldCheck size={17} />
        Review only · sending locked
      </div>
      <p>
        {!a?.enabled
          ? "Ranking paused. Existing drafts stay here."
          : a.pending || busy
            ? "Ranking jobs and checking drafts…"
            : a.dirty
              ? "Updating within a minute…"
              : last
                ? "Last ranked " +
                  ago(last.time) +
                  " · " +
                  last.checked +
                  " listings checked"
                : "Waiting for first run."}{" "}
        {state.schedule
          ? "Scans run every six hours while Pursuit is running."
          : "Scheduled scans are off."}{" "}
        Pausing the agent leaves collection settings unchanged.
      </p>
      {a?.enabled && (
        <div className="actions">
          <button
            className="btn"
            disabled={busy || a.pending || !!state.scan?.label}
            onClick={() => command("rank")}
          >
            <RotateCw size={15} />
            Rank current jobs
          </button>
          <button className="link" onClick={() => go(11)}>
            Profile & sources
          </button>
        </div>
      )}
      {!p.resume.trim() || !p.role.trim() ? (
        <button className="btn" onClick={() => go(11)}>
          Add a résumé and target roles
        </button>
      ) : (
        <>
          <div className="agentCounts">
            {[
              [queue.length, "For review"],
              [queue.filter((x) => x.draft).length, "Drafts ready"],
              [last?.failed ?? 0, "Source errors"],
            ].map(([n, l]) => (
              <div key={l}>
                <strong>{n}</strong>
                <small>{l}</small>
              </div>
            ))}
          </div>
          <p>
            Up to 15 matches. Missing details need your review. Preparing a
            draft saves a version in Applications. Dismiss gives negative
            feedback.
          </p>
          {!queue.length && (
            <p>
              No pending matches. Review your target titles, location and
              minimum score.
            </p>
          )}
          {queue.map(({ j, draft }) => (
            <article key={j.id}>
              <div className="between">
                <button className="titleLink" onClick={() => open(j)}>
                  {j.title}
                </button>
                <span className="score">{j.score}%</span>
              </div>
              <p>
                {j.company} · {j.city || "Location unknown"} · {j.source}
              </p>
              <small>
                {j.pay ? salary(j) : "Salary unknown"} · {j.work}
              </small>
              <p>
                {j.need.filter((k) => !j.missing.includes(k)).length
                  ? "Résumé evidence · " +
                    j.need
                      .filter((k) => !j.missing.includes(k))
                      .slice(0, 6)
                      .join(", ")
                  : "Check the original requirements"}
              </p>
              {j.blocks.length > 0 && (
                <small>
                  {j.blocks.filter((b) => b !== "Salary unknown").join(" · ")}
                </small>
              )}
              {draft && (
                <details>
                  <summary>
                    <FileCheck2 size={15} /> Preview résumé draft
                  </summary>
                  <pre>{draft}</pre>
                </details>
              )}
              <div className="actions">
                <button className="btn" onClick={() => open(j)}>
                  Review job
                </button>
                {draft && (
                  <button className="primary" onClick={() => prepare(j, draft)}>
                    Move to Prepared
                  </button>
                )}
                <button className="link" onClick={() => dismiss(j)}>
                  Dismiss
                </button>
              </div>
            </article>
          ))}
        </>
      )}
      {!!last && (
        <details>
          <summary>Run history</summary>
          {a?.history?.map((h) => (
            <p key={h.time}>
              {new Date(h.time).toLocaleString()} · {h.source} · {h.matched}{" "}
              matched · {h.drafts} new drafts · {h.failed} source errors
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
