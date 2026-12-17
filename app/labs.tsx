import { useState } from "react";
import { ReactFlow, Background, Controls } from "@xyflow/react";
import {
  BarChart,
  Bar,
  Tooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import {
  Match,
  Profile,
  verified,
  tailor,
  has,
  match,
  money,
} from "../lib/engine";
import { Download, Send, Sparkles } from "lucide-react";
type Infer = { infer?: (path: string, body: unknown) => Promise<any> };
export function ImportFile({
  update,
  alert,
}: {
  update: (s: string) => void;
  alert: (s: string) => void;
}) {
  return (
    <label>
      Import master document
      <input
        type="file"
        accept=".txt,.pdf,.docx"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          if (f.size > 10000000) return alert("Choose a document under 10 MB");
          try {
            let result = "";
            if (/docx$/i.test(f.name)) {
              let mammoth = await import("mammoth");
              result = (
                await mammoth.extractRawText({
                  arrayBuffer: await f.arrayBuffer(),
                })
              ).value;
            } else if (/pdf$/i.test(f.name)) {
              let pdf = await import("pdfjs-dist");
              pdf.GlobalWorkerOptions.workerSrc = new URL(
                "pdfjs-dist/build/pdf.worker.min.mjs",
                import.meta.url,
              ).toString();
              let doc = await pdf.getDocument({ data: await f.arrayBuffer() })
                .promise;
              for (let n = 1; n <= doc.numPages; n++) {
                let page = await doc.getPage(n);
                result +=
                  (await page.getTextContent()).items
                    .map((item) =>
                      "str" in item
                        ? item.str + (item.hasEOL ? "\n" : " ")
                        : "",
                    )
                    .join("") + "\n";
              }
            } else result = await f.text();
            if (!result.trim()) throw Error();
            update(result.trim());
            alert("Review imported facts before saving.");
          } catch {
            alert("Could not read document. Paste the text manually.");
          }
        }}
      />
    </label>
  );
}
export function Studio({
  j,
  p,
  save,
  apply,
  approveLine,
  alert,
  infer,
}: Infer & {
  j: Match;
  p: Profile;
  save: (s: string) => void;
  apply: () => void;
  approveLine: (old: string, next: string) => Promise<void>;
  alert: (s: string) => void;
}) {
  const [draft, set] = useState(j.versions?.at(-1) ?? tailor(j, p)),
    [classic, style] = useState(false),
    [cover, letter] = useState(false);
  const [original, choose] = useState(""),
    [suggestion, revise] = useState(""),
    [writing, wait] = useState(false);
  const ok = verified(draft, p),
    lines = draft.split("\n"),
    coverage = j.need.filter((x) => has(draft, x));
  const body = cover
    ? "Dear " +
      j.company +
      " hiring team,\n\nI am applying for the " +
      j.title +
      " position. My relevant experience includes the following.\n\n" +
      lines
        .filter((x) => j.need.some((k) => has(x, k)))
        .slice(0, 3)
        .join("\n") +
      "\n\nI would welcome a conversation about how I could contribute to your team.\n\nKind regards,\n" +
      p.name
    : draft;
  async function download() {
    const { Document, Paragraph, Packer, TextRun } = await import("docx");
    let doc = new Document({
      sections: [
        {
          children: [p.name, ...body.split("\n")].map(
            (t, i) =>
              new Paragraph({
                spacing: { after: 150 },
                children: [
                  new TextRun({
                    text: t,
                    bold: !i,
                    font: classic ? "Georgia" : "Calibri",
                    size: i ? 23 : 38,
                    color: i ? "182039" : "354DA0",
                  }),
                ],
              }),
          ),
        },
      ],
    });
    let link = document.createElement("a");
    link.href = URL.createObjectURL(await Packer.toBlob(doc));
    link.download = j.company + (cover ? " letter" : " resume") + ".docx";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }
  return (
    <div className="split">
      <section className="panel block">
        <h2>Resume editor</h2>
        <p>Reorder or remove whole facts. Change facts in Settings first.</p>
        <details>
          <summary>Original master</summary>
          <p className="pre">{p.resume}</p>
        </details>
        <textarea
          rows={10}
          value={draft}
          onChange={(e) => set(e.target.value)}
        />
        <p>
          {ok
            ? "All lines verified against master"
            : "Unsupported or empty text · export blocked"}{" "}
          · {coverage.length}/{j.need.length} job keywords present
        </p>
        <div className="actions">
          <button className="btn" onClick={() => set(tailor(j, p))}>
            Rank by relevance
          </button>
          {infer && (
            <button
              className="btn"
              onClick={async () => {
                try {
                  let { lines } = await infer("tailor", { id: j.id });
                  if (verified(lines, p)) set(lines);
                  else throw Error();
                } catch {
                  alert(
                    "Model unavailable or invalid response. Use relevance ranking.",
                  );
                }
              }}
            >
              AI reorder
            </button>
          )}
          <button
            className="primary"
            disabled={!ok}
            onClick={() => save(draft)}
          >
            Save version
          </button>
        </div>
        {infer && p.resume && (
          <details>
            <summary>Rewrite a statement with AI</summary>
            <div className="assistBox">
              <p>
                Select one verified statement. Check the proposed edit before
                adding it to the master résumé. This replaces matching lines and
                keeps saved drafts intact.
              </p>
              <select
                aria-label="Statement to rewrite"
                value={original}
                disabled={writing}
                onChange={(e) => {
                  choose(e.target.value);
                  revise("");
                }}
              >
                <option value="">Choose a statement</option>
                {p.resume
                  .split("\n")
                  .filter((x) => x.trim())
                  .map((l, i) => (
                    <option key={i} value={l}>
                      {l.slice(0, 94)}
                    </option>
                  ))}
              </select>
              <p>{original}</p>
              <button
                className="btn"
                disabled={!original || writing}
                onClick={async () => {
                  wait(true);
                  try {
                    revise(
                      (await infer("rewrite", { original, id: j.id }))
                        .suggestion,
                    );
                  } catch (e) {
                    alert(String(e));
                  } finally {
                    wait(false);
                  }
                }}
              >
                {writing ? "Rewriting…" : "Suggest an edit"}
              </button>
              {suggestion && (
                <>
                  <p>{suggestion}</p>
                  <button
                    className="primary"
                    onClick={async () => {
                      try {
                        await approveLine(original, suggestion);
                        set(
                          draft
                            .split("\n")
                            .map((l) => (l === original ? suggestion : l))
                            .join("\n"),
                        );
                        choose("");
                        revise("");
                        alert("Updated master and editor");
                      } catch (e) {
                        alert(String(e));
                      }
                    }}
                  >
                    I verified this edit · update master
                  </button>
                  <button className="link" onClick={() => revise("")}>
                    Discard
                  </button>
                </>
              )}
            </div>
          </details>
        )}
        {j.versions?.map((s, i) => (
          <button key={i} className="link" onClick={() => set(s)}>
            Restore version {i + 1}
          </button>
        ))}
        <button
          disabled={!ok || draft !== j.versions?.at(-1) || j.stage >= 3}
          className="btn"
          onClick={apply}
        >
          Review submission
        </button>
        <h2>Prepare screening answers</h2>
        {j.need.slice(0, 3).map((s) => (
          <p key={s}>
            How have you used {s}? ·{" "}
            {lines.find((l) => has(l, s)) ||
              "Describe your actual level of familiarity."}
          </p>
        ))}
      </section>
      <section className="panel block">
        <div className="actions">
          <select
            aria-label="Template"
            onChange={(e) => style(e.target.value === "Classic")}
          >
            <option>Modern</option>
            <option>Classic</option>
          </select>
          <button className="btn" onClick={() => letter(!cover)}>
            {cover ? "Resume" : "Cover letter"}
          </button>
          <button className="btn" disabled={!ok} onClick={() => window.print()}>
            Print / PDF
          </button>
          <button className="btn" disabled={!ok} onClick={download}>
            <Download /> DOCX
          </button>
        </div>
        <div
          className="paper"
          style={{ fontFamily: classic ? "Georgia" : "inherit" }}
        >
          <h2>{p.name}</h2>
          {body}
        </div>
      </section>
    </div>
  );
}
export function Intelligence({
  jobs,
  p,
  graph,
  open,
}: {
  jobs: Match[];
  p: Profile;
  graph: boolean;
  open: (j: Match) => void;
}) {
  let gaps = [...new Set(jobs.flatMap((j) => j.missing))]
    .map((s) => ({
      s,
      n: jobs.filter((j) => j.missing.includes(s)).length,
      more: jobs.filter(
        (j) =>
          j.missing[0] === s &&
          j.missing.length === 1 &&
          j.blocks.every((x) => x === "Check qualifications"),
      ).length,
    }))
    .sort((a, b) => b.n - a.n);
  const [skill, pick] = useState(""),
    [city, locate] = useState(p.city),
    [min, floor] = useState(p.salary),
    [remote, toggle] = useState(p.remote),
    [group, groupBy] = useState("Role");
  let cities = [...new Set(jobs.map((j) => j.city))].filter(Boolean);
  let possible = jobs.filter(
    (j) =>
      (!j.pay || j.pay >= min) &&
      (!remote || j.work === "Remote") &&
      (j.work === "Remote" || !city || city === j.city) &&
      j.missing.every((x) => x === skill) &&
      j.blocks.every((x) =>
        [
          "Check qualifications",
          "Below salary floor",
          "Remote required",
          "Check employment type",
          "Work mode unknown",
          "Commute unknown",
          "Salary unknown",
          "Outside preferred city",
        ].includes(x),
      ),
  );
  let buckets: Record<string, number[]> = Object.create(null);
  for (let j of jobs)
    if (j.pay) {
      for (let key of group === "Skill"
        ? j.need
        : [
            group === "City"
              ? j.city
              : group === "Experience"
                ? j.body.match(/\d+\+? years?/i)?.[0] || "Unknown"
                : group === "Week"
                  ? new Date(Math.floor(j.time / 604800000) * 604800000)
                      .toISOString()
                      .slice(0, 10)
                  : j.title.split(" · ")[0],
          ])
        (buckets[key] ??= []).push(j.pay);
    }
  let data = Object.entries(buckets)
    .map(([name, nums]) => ({
      name,
      RM: Math.round(nums.reduce((a, b) => a + b, 0) / nums.length),
      n: nums.length,
      range: money(Math.min(...nums)) + " – " + money(Math.max(...nums)),
    }))
    .sort((a, b) =>
      group === "Week" ? a.name.localeCompare(b.name) : b.n - a.n,
    )
    .slice(0, 10);
  let nodes = [
    {
      id: "root",
      data: { label: p.role || "Target" },
      position: { x: 0, y: 0 },
    },
    ...[
      ...gaps.slice(0, 5).map((x) => x.s),
      ...Array.from(
        new Set(
          jobs.flatMap((j) => j.need.filter((s) => !j.missing.includes(s))),
        ),
      ).slice(0, 4),
    ].map((s, i) => ({
      id: s,
      position: { x: Math.cos(i * 0.7) * 280, y: Math.sin(i * 0.7) * 245 },
      data: {
        label:
          s +
          (has(p.resume, s) ? " ✓" : " +" + gaps.find((x) => x.s === s)?.more),
      },
      style: { background: has(p.resume, s) ? "#8be4c5" : "#bba7ff" },
    })),
  ];

  return (
    <div className="split">
      <section className="panel block">
        {graph ? (
          <>
            <h2>Skill connections</h2>
            <p>
              Green skills are documented. Select a purple skill to simulate
              filling that gap.
            </p>
            <div style={{ height: 360 }}>
              <ReactFlow
                fitView
                nodes={nodes}
                edges={nodes
                  .slice(1)
                  .map((n) => ({ id: n.id, source: "root", target: n.id }))}
                onNodeClick={(_, n) =>
                  pick(gaps.find((x) => x.s === n.id)?.s || "")
                }
              >
                <Background />
                <Controls />
              </ReactFlow>
            </div>
            <h2>Learning roadmap</h2>
            {gaps.slice(0, 6).map((g, i) => (
              <button className="titleLink" key={i} onClick={() => pick(g.s)}>
                {i + 1}. {g.s} · {g.n} openings · {g.more} with only this skill
                missing
              </button>
            ))}
            <p>
              Start with a small project for the selected skill. Publish the
              result, document your contribution and add verified experience to
              your master profile.
            </p>
          </>
        ) : (
          <>
            <h2>Advertised salary floors</h2>
            <select value={group} onChange={(e) => groupBy(e.target.value)}>
              {["Role", "City", "Experience", "Skill", "Week"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <p>
              Mean monthly minimum in RM · {jobs.filter((j) => j.pay).length}{" "}
              listings disclosing pay
            </p>
            <div style={{ height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={data}>
                  <XAxis dataKey="name" hide />
                  <YAxis fontSize={11} />
                  <Tooltip contentStyle={{ background: "var(--surface)" }} />
                  <Bar dataKey="RM" fill="#9474ff" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            {data.map((d) => (
              <div key={d.name} className="between">
                <span>
                  {d.name} ({d.n})
                </span>
                <p>{d.range}</p>
              </div>
            ))}
          </>
        )}
      </section>
      <section className="panel block">
        <h2>Career simulator</h2>
        <p>Includes undisclosed pay and commute. Verify before applying.</p>
        <label>
          Learn a skill
          <select value={skill} onChange={(e) => pick(e.target.value)}>
            <option value="">Current skills</option>
            {gaps.map((g) => (
              <option key={g.s}>{g.s}</option>
            ))}
          </select>
        </label>
        <label>
          City
          <select value={city} onChange={(e) => locate(e.target.value)}>
            <option value="">Any city</option>
            {cities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Minimum monthly pay · {money(min)}
          <input
            type="range"
            min={0}
            max={20000}
            step={500}
            value={min}
            onChange={(e) => floor(+e.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={remote}
            onChange={() => toggle(!remote)}
          />{" "}
          Remote only
        </label>
        <h2>
          {possible.length} potential roles · +
          {possible.filter((j) => j.missing.length).length} from learning
        </h2>
        {possible.slice(0, 4).map((j) => (
          <button key={j.id} className="titleLink" onClick={() => open(j)}>
            {j.company} · {j.title}
          </button>
        ))}
        <h2>Malaysia · location map</h2>
        <svg viewBox="0 0 360 278" aria-label="Peninsular Malaysia">
          <path
            d="M67 12 90 35 122 24 160 56 186 100 193 154 207 170 240 213 257 258 214 240 168 213 143 189 121 164 109 124 85 89 75 69Z"
            stroke="#8c72ff"
            fill="#9474ff1a"
          />
          {Object.entries({
            Penang: [78, 74],
            "Petaling Jaya": [130, 164],
            "Kuala Lumpur": [140, 157],
            Cyberjaya: [141, 176],
            "Johor Bahru": [237, 242],
          }).map(([k, [x, y]], i) => (
            <g key={k} style={{ cursor: "pointer" }} onClick={() => locate(k)}>
              <circle
                cx={x}
                cy={y}
                r={city === k ? 7 : 4}
                fill={city === k ? "#38d5a6" : "#a38aff"}
              />
              <text
                x={i === 1 ? x - 9 : x + 10}
                y={y + 4}
                textAnchor={i === 1 ? "end" : "start"}
                fontSize={11}
                fill="currentColor"
              >
                {k} · {jobs.filter((j) => j.city === k).length}
              </text>
            </g>
          ))}
        </svg>
        <p>Schematic · select a city to filter the simulator.</p>
      </section>
    </div>
  );
}
export function Interview({ j, infer }: Infer & { j: Match }) {
  let questions = [
    "Describe a challenge relevant to " + j.title + ".",
    ...j.need.map(
      (s) => "How would you debug a production problem involving " + s + "?",
    ),
    "How would you negotiate your offer at " + j.company + "?",
  ];
  let [i, next] = useState(0),
    [answer, set] = useState(""),
    [result, show] = useState("");
  return (
    <section className="panel block">
      <h2>{questions[i]}</h2>
      <textarea
        rows={6}
        placeholder="Situation, task, action and result…"
        value={answer}
        onChange={(e) => set(e.target.value)}
      />
      <div className="actions">
        <button
          className="primary"
          disabled={!answer}
          onClick={async () => {
            let suggestions = [
              !/\d/.test(answer) && "Quantify the result.",
              !/\bI\b/i.test(answer) && "Clarify your personal contribution.",
              answer.split(" ").length < 40 &&
                "Include the context, task and specific action.",
            ].filter(Boolean);
            show(
              suggestions.join(" ") ||
                "Now explain a trade-off and what you learned.",
            );
            if (infer)
              try {
                show(
                  (await infer("coach", { question: questions[i], answer }))
                    .text,
                );
              } catch {}
          }}
        >
          Get feedback
        </button>
        <button
          className="btn"
          onClick={() => {
            next((i + 1) % questions.length);
            set("");
            show("");
          }}
        >
          Next question
        </button>
      </div>
      <p>{result}</p>
      <h2>Employer brief · {j.company}</h2>
      <p>{j.body.slice(0, 550)}</p>
      {j.url.startsWith("https://") ? (
        <a className="link" href={j.url}>
          Listing source
        </a>
      ) : (
        <p>Source · {j.source} listing</p>
      )}
      <p>
        {j.pay
          ? "Use the advertised " +
            money(j.pay) +
            " minimum to ask about the full range and total benefits."
          : "Ask about the budget before anchoring a salary."}
      </p>
    </section>
  );
}
export function Assistant({
  jobs,
  open,
  prepare,
  compare,
  infer,
}: Infer & {
  jobs: Match[];
  open: (j: Match) => void;
  prepare: (rows: Match[]) => void;
  compare: (rows: Match[]) => void;
}) {
  let [q, set] = useState(""),
    [a, reply] = useState(""),
    [rows, list] = useState<Match[]>([]),
    [action, act] = useState("");
  async function ask(s: string) {
    set(s);
    let count = Number(s.match(/\d\b/)?.[0] || (/three/i.test(s) ? 3 : 5)),
      pay = Number(s.replaceAll(",", "").match(/\d{4,}/)?.[0] || 0),
      minutes = Number(s.match(/(\d+) min/i)?.[1] || 0);
    let kind = /compare/i.test(s)
      ? "Compare"
      : /prepare|apply/i.test(s)
        ? "Prepare"
        : "";
    let filtered = jobs.filter(
      (j) =>
        j.pay >= pay &&
        (!minutes ||
          j.work === "Remote" ||
          (j.minutes && j.minutes <= minutes)) &&
        (!/remote/i.test(s) || j.work === "Remote") &&
        (kind !== "Prepare" || j.stage < 2),
    );
    let words = s
      .toLowerCase()
      .replace(/engineering/g, "engineer")
      .replace(
        /\b(and|above|remote|for|from|top|job|jobs|bad|might|the|find|me|why|compare|five|three|two|show|best|matches|within|minutes|applications|prepare|company|explain|pay)\b/g,
        "",
      )
      .split(/\W+/)
      .filter(
        (w) =>
          w.length > 2 &&
          jobs.some((j) =>
            (j.title + " " + j.company + " " + j.city)
              .toLowerCase()
              .includes(w),
          ),
      );
    let selected = filtered
      .filter((j) =>
        words.every((w) =>
          (j.title + " " + j.company + " " + j.city).toLowerCase().includes(w),
        ),
      )
      .slice(0, Math.min(5, count));
    list(selected);
    act(kind);
    let gaps = Array.from(
      new Set(jobs.slice(0, 100).flatMap((j) => j.missing)),
    );
    reply(
      /skills|holding/i.test(s)
        ? "Gaps among your top matches · " + (gaps.join(", ") || "None found")
        : /bad|risk/i.test(s)
          ? selected[0]?.blocks.join(" · ") || "Inspect the job evidence below."
          : selected.length
            ? "Here are your strongest matches. Open a role to see the evidence."
            : "No results. Try fewer constraints.",
    );
    if (infer && selected.length && !kind)
      try {
        reply(
          (await infer("ask", { question: s, ids: selected.map((j) => j.id) }))
            .text,
        );
      } catch {}
  }
  return (
    <section className="panel block">
      <div className="actions">
        {[
          "Compare my top five",
          "Which skills are holding me back?",
          "Prepare my top three",
          "Remote jobs above RM6,000",
        ].map((s) => (
          <button key={s} className="btn" onClick={() => ask(s)}>
            {s}
          </button>
        ))}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <input
          className="grow min-w-0"
          placeholder="Ask Pursuit…"
          value={q}
          onChange={(e) => set(e.target.value)}
          required
        />
        <button className="primary">
          <Send /> Ask
        </button>
      </form>
      <p>{a}</p>
      {rows.map((j) => (
        <button className="between" key={j.id} onClick={() => open(j)}>
          {j.company} · {j.title}
          <span className="score">{j.score}%</span>
        </button>
      ))}
      {action && !!rows.length && (
        <button
          className="primary"
          onClick={() => {
            action === "Prepare" ? prepare(rows) : compare(rows);
            act("");
          }}
        >
          {action} {rows.length} roles
        </button>
      )}
    </section>
  );
}
