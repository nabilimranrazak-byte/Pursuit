"use client";
import { ReviewAgent } from "./agent";
import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  Compass,
  Sparkles,
  Bot,
  FileText,
  Columns3,
  ChartNoAxesCombined,
  Network,
  Mic,
  Mail,
  Settings,
  PanelLeft,
  Search,
  Bell,
  Moon,
  Sun,
  ChevronRight,
  ChevronDown,
  ScanLine,
  Plus,
  X,
  Menu,
  ArrowRight,
  ArrowUpRight,
  MapPin,
  ThumbsUp,
  ThumbsDown,
  Play,
  Pause,
  Check,
  RefreshCw,
  Send,
  MessageCircle,
  SlidersHorizontal,
  ShieldCheck,
  Bookmark,
  Zap,
  Radio,
  BriefcaseBusiness,
} from "lucide-react";
import { Button } from "./ui/button";
import { motion } from "motion/react";
import {
  demo,
  initial,
  Job,
  Match,
  Profile,
  State,
  match,
  learnPreferences,
  roleText,
  stages,
  ago,
  salary,
  evidence,
  parse,
  tailor,
  expired,
  sources,
  factors,
  modes,
  money,
} from "../lib/engine";
import {
  Briefing,
  Connections,
  Onboard,
  CareerPaths,
  Research,
  Outcomes,
  tracks,
} from "./personal";
import { Dashboard, Feed, Listing, Brand } from "./dashboard";
import { Studio, Intelligence, Interview, Assistant, ImportFile } from "./labs";
const nav = [
  "Command Center",
  "Job Explorer",
  "AI Matches",
  "Autopilot",
  "Resume Studio",
  "Applications",
  "Career Intelligence",
  "Skill Graph",
  "Interview Lab",
  "Inbox",
  "AI Assistant",
  "Settings",
];
const icons = [
  LayoutDashboard,
  Compass,
  Sparkles,
  Bot,
  FileText,
  Columns3,
  ChartNoAxesCombined,
  Network,
  Mic,
  Mail,
  MessageCircle,
  Settings,
];
const live = process.env.NEXT_PUBLIC_PRIVATE === "1";
const key = "pursuit.v1";
async function api(path: string, body?: unknown) {
  if (!live) throw Error("Simulation only");
  let r = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Pursuit": "local" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw Error((await r.json()).detail || "Service unavailable");
  return r.json();
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="overlay"
      onMouseDown={(e) => e.target === e.currentTarget && close()}
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        role="dialog"
        aria-label={title}
        className="modal panel"
      >
        <div className="between">
          <h2>{title}</h2>
          <button aria-label="Close" className="icon" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}
export default function App() {
  const [state, setState] = useState(initial),
    [ready, setReady] = useState(false),
    [page, setPage] = useState(0),
    [light, theme] = useState(false),
    [compact, collapse] = useState(false),
    [mobile, menu] = useState(false),
    [modal, show] = useState(""),
    [id, select] = useState(""),
    [q, query] = useState(""),
    [filter, source] = useState(""),
    [company, employer] = useState(""),
    [focus, setFocus] = useState(""),
    [area, region] = useState(""),
    [entry, junior] = useState(false),
    [order, sortby] = useState("Newest"),
    [stored, storeSearch] = useState(false),
    [recent, period] = useState(0),
    [progress, report] = useState(""),
    [work, location] = useState(""),
    [minimum, floor] = useState(0),
    [take, more] = useState(25),
    [ids, compare] = useState<string[]>([]),
    [toast, msg] = useState(""),
    [busy, run] = useState(false),
    [pendingAdaptive, setPendingAdaptive] = useState<boolean | null>(null),
    [cmd, command] = useState(""),
    [column, col] = useState(-1),
    [profile, edit] = useState<Profile>(state.profile);
  const ref = useRef(state),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function alert(t: string) {
    msg(t);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => msg(""), 4000);
  }
  function load(s: State) {
    ref.current = s;
    setState(s);
  }
  function init(s: State) {
    load(s);
    edit(s.profile);
    setReady(true);
  }
  useEffect(() => {
    if (live)
      api("state")
        .then(init)
        .catch((e) => alert(e.message));
    else {
      let raw = localStorage.getItem(key);
      init(raw ? JSON.parse(raw) : demo());
    }
    storeSearch(!!localStorage.getItem("search-" + key));
    theme(localStorage.theme === "light");
    function keyboard(e: KeyboardEvent) {
      if (e.key === "Escape") {
        show("");
        menu(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        command("");
        show("Search");
      }
    }
    window.addEventListener("keydown", keyboard);
    let interval = setInterval(() => {
      if (live)
        api("state")
          .then(load)
          .catch(() => alert("Reconnect to the local API"));
      else setState({ ...ref.current });
    }, 30000);
    return () => {
      window.removeEventListener("keydown", keyboard);
      clearInterval(interval);
    };
  }, []);
  const { profile: p, jobs, events, inbox } = state;
  const ranked = useMemo(() => {
    const preferences = learnPreferences(jobs, p, state.adaptive !== false);
    return jobs
      .map((j) => match(j, p, preferences))
      .sort(
        (a, b) =>
          (a.personalized ? b.score - a.score : 0) ||
          (b.posted || b.time) - (a.posted || a.time),
      );
  }, [jobs, p, state.adaptive]);
  const active = ranked.filter((j) => !expired(j)),
    current = ranked.find((j) => j.id === id) || active[0] || ranked[0];
  const scannerCount = active.filter((j) => j.origin === "Scanner").length;
  const availableSources = Array.from(
    new Set([...sources, ...jobs.map((j) => j.source)]),
  );
  function go(i: number) {
    setPage(i);
    show("");
    menu(false);
    query("");
    location("");
    employer("");
    period(0);
    setFocus("");
    region("");
    junior(false);
    sortby(i === 2 ? "Best fit" : "Newest");
    source("");
    floor(0);
    more(25);
    col(-1);
    window.scrollTo(0, 0);
    if (i === 11 || i === 3) edit(ref.current.profile);
  }
  function open(j: Job) {
    select(j.id);
    show("Job details");
  }
  async function change(
    data: {
      schedule?: boolean;
      adaptive?: boolean;
      profile?: Profile;
      rows?: Partial<Job>[];
      add?: Job;
    },
    text: string,
    kind = 0,
  ) {
    if (live) {
      try {
        let next = await api("change", { ...data, text, kind });
        load(next);
        alert(text);
      } catch (e) {
        alert(String(e));
      }
      return;
    }
    const s = ref.current;
    let next = {
      ...s,
      adaptive: data.adaptive ?? s.adaptive,
      profile: data.profile || s.profile,
      jobs: data.add
        ? [data.add, ...s.jobs]
        : data.rows
          ? s.jobs.map((j) => ({
              ...j,
              ...data.rows!.find((r) => r.id === j.id),
              ...(data.rows!.some((r) => r.id === j.id && r.stage != null)
                ? {
                    transitions: [
                      ...(j.transitions || []),
                      {
                        stage: data.rows!.find((r) => r.id === j.id)!.stage!,
                        time: Date.now(),
                      },
                    ],
                  }
                : {}),
            }))
          : s.jobs,
      events: [{ text, time: Date.now(), kind }, ...s.events].slice(0, 150),
    };
    try {
      localStorage.setItem(key, JSON.stringify(next));
      load(next);
      alert(text);
    } catch {
      alert("Browser storage full. Reset demo data in Settings.");
    }
  }
  function move(j: Match, stage: number) {
    change(
      {
        rows: [
          {
            id: j.id,
            stage,
            ...(stage === 2
              ? { versions: [...(j.versions || []), tailor(j, p)] }
              : {}),
          },
        ],
      },
      j.company + " · " + stages[stage],
      stage === 2 ? 2 : 3,
    );
  }
  function save(j: Match) {
    move(j, j.stage === 1 ? 0 : 1);
  }
  function prepare(rows: Match[]) {
    if (!p.resume.trim()) return alert("Add a master résumé in Settings");
    change(
      {
        rows: rows.map((j) => ({
          id: j.id,
          stage: 2,
          versions: [...(j.versions || []), tailor(j, p)],
        })),
      },
      "Prepared " + rows.length + " application(s)",
      2,
    );
  }
  async function scan() {
    if (busy) return;
    run(true);
    try {
      if (live) {
        let poll = setInterval(async () => {
          try {
            let status = await api("progress");
            if (status.label)
              report(status.step + "/" + status.total + " · " + status.label);
          } catch {}
        }, 2200);
        try {
          let next = await api("scan", {});
          load(next);
          alert(next.events[0]?.text || "Scan completed");
        } finally {
          clearInterval(poll);
          report("");
        }
      } else {
        await new Promise((r) => setTimeout(r, 1250));
        const base = ref.current.jobs.find((j) => j.id === "1")!;
        await change(
          {
            add: {
              ...base,
              time: Date.now(),
              id: crypto.randomUUID(),
              stage: 0,
              vote: 0,
              versions: [],
              company: "Orbit " + (jobs.length - 1205),
              title: "Frontend Engineer",
              source: sources[jobs.length % 8],
            },
          },
          "Demo scan found 1 new vacancy",
          0,
        );
      }
    } catch (e) {
      alert(String(e));
    } finally {
      run(false);
    }
  }
  function settings(k: keyof Profile, label: string, list?: string[]) {
    let v = profile[k],
      onChange = (e: any) =>
        edit({
          ...profile,
          [k]:
            typeof v === "number"
              ? Math.max(0, +e.target.value)
              : e.target.value,
        });
    return (
      <label>
        {label}
        {list ? (
          <select value={String(v)} onChange={onChange}>
            {list.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        ) : (
          <input
            type={typeof v === "number" ? "number" : "text"}
            value={String(v)}
            onChange={onChange}
          />
        )}
      </label>
    );
  }
  function details(j: Match) {
    return (
      <>
        <div className="row">
          <Brand name={j.company} />
          <div>
            <h2>{j.title}</h2>
            <p>
              {j.company} · {j.city} · {j.work}
            </p>
          </div>
        </div>
        <div className="between">
          <b>{j.pay ? salary(j) : "Salary undisclosed"}</b>
          {personalized && <span className="score">{j.score}% match</span>}
        </div>
        <p>
          {j.source} ·{" "}
          {j.origin === "Public listing" ? "Public listing · " : ""}{" "}
          {j.posted
            ? "Published " + new Date(j.posted).toLocaleDateString("en-GB")
            : "Discovered " + ago(j.time)}{" "}
          {j.checked ? " · Checked " + ago(j.checked) : ""} · {stages[j.stage]}{" "}
          {j.minutes > 0 ? " · " + j.minutes + " min commute" : ""}
        </p>
        {j.evidenceUrl && (
          <p>
            Possible match by title, employer and city. Review the{" "}
            <a href={j.evidenceUrl} target="_blank" rel="noopener noreferrer">
              employer description
            </a>{" "}
            against the alert before using it.
          </p>
        )}
        {j.partial && j.discovery && (
          <div className="warn">
            <b>
              Scanner lead · {Math.round(j.discovery.confidence * 100)}%
              confidence
            </b>
            <p>{j.discovery.summary}</p>
            This estimates whether the post fits your search. Verify the
            employer and location in the original listing before completing it.
          </div>
        )}
        {j.partial && !j.discovery && !j.evidenceUrl && (
          <div className="warn">
            Gmail alert · partial listing. Check the original post and add its
            full description before relying on the match. Automatic applications
            are blocked.
          </div>
        )}
        <div className="actions">
          {(j.company === "Verify employer" || j.partial) && (
            <button className="btn" onClick={() => show("Complete listing")}>
              Complete listing
            </button>
          )}
          <button className="primary" onClick={() => go(4)}>
            Tailor resume
          </button>
          <button className="btn" onClick={() => go(8)}>
            Practice
          </button>
          {j.stage < 2 && (
            <button className="btn" onClick={() => save(j)}>
              {j.stage ? "Unsave" : "Save"}
            </button>
          )}
          <button className="btn" onClick={() => toggle(j)}>
            {ids.includes(j.id) ? "Remove" : "Compare"}
          </button>
          {[1, -1].map((v, i) => (
            <button
              key={i}
              aria-label={i ? "Poor fit" : "Good fit"}
              className={"btn " + (j.vote === v ? "active" : "")}
              onClick={() =>
                change(
                  { rows: [{ id: j.id, vote: j.vote === v ? 0 : v }] },
                  "Feedback updated",
                  1,
                )
              }
            >
              {i ? <ThumbsDown /> : <ThumbsUp />}
            </button>
          ))}
        </div>
        {j.url.startsWith("https://") && (
          <a className="link" target="_blank" rel="noreferrer" href={j.url}>
            Open original listing <ArrowUpRight size={15} />
          </a>
        )}
        {live && (
          <Research
            key={j.id}
            j={j}
            jobs={active}
            profile={p}
            api={api}
            check={async () => {
              const result = await api("recheck", { id: j.id });
              load(await api("state"));
              if (!result.open) show("");
              alert(
                result.open
                  ? "Confirmed on employer feed"
                  : "No longer in the current feed",
              );
            }}
          />
        )}
        {personalized ? (
          <>
            {j.blocks.length > 0 && (
              <div className="warn">{j.blocks.join(" · ")}</div>
            )}
            <div className="fields">
              {j.parts.map((v, i) => (
                <div key={i}>
                  {factors[i]}{" "}
                  <b>{v === null ? "Unknown" : Math.round(v) + "%"}</b>
                </div>
              ))}
            </div>
            <p>
              Target · {p.role || "Set in Settings"} · Unknown factors receive
              50%. Base score {j.baseScore}%.{" "}
              {state.adaptive === false
                ? "Adaptive matching is off."
                : "Feedback adjustment " +
                  (j.preference > 0 ? "+" : "") +
                  j.preference +
                  " points."}
            </p>
            {!!j.reasons.length && (
              <details>
                <summary>What influenced this score?</summary>
                <p>
                  Up to three signals from other listings. The combined
                  adjustment is capped at nine points in either direction.
                </p>
                {j.reasons.map((r, i) => (
                  <p key={i}>
                    {r.reason} · {r.points > 0 ? "+" : ""}
                    {r.points}
                  </p>
                ))}
              </details>
            )}
            {j.need.map((k) => (
              <p key={k}>
                <b>{k}</b> ·{" "}
                {j.missing.includes(k)
                  ? "No supporting evidence"
                  : p.resume
                      .split("\n")
                      .find((l) => l.toLowerCase().includes(k.toLowerCase())) ||
                    "Listed in master"}
              </p>
            ))}
          </>
        ) : (
          <button className="link" onClick={() => go(11)}>
            Add a résumé and target role for match analysis
          </button>
        )}
        {!!j.transitions?.length && (
          <details>
            <summary>Stage history</summary>
            {j.transitions.map((t, i) => (
              <p key={i}>
                {stages[t.stage]} · {new Date(t.time).toLocaleString()}
              </p>
            ))}
          </details>
        )}
        <h2>Listing evidence</h2>
        {Object.entries(evidence(j)).map(([k, lines]) => (
          <div key={k}>
            <b>{k}</b>
            <p>{lines.join(" ") || "Undisclosed"}</p>
          </div>
        ))}
        <details>
          <summary>Full description</summary>
          <p className="pre">{j.body}</p>
          {j.history?.map((x) => (
            <p key={x}>{x}</p>
          ))}
        </details>
      </>
    );
  }
  function toggle(j: Job) {
    if (ids.length === 5 && !ids.includes(j.id))
      return alert("Compare up to five jobs");
    compare(
      ids.includes(j.id) ? ids.filter((x) => x !== j.id) : [...ids, j.id],
    );
  }
  const personalized = !!p.resume.trim() && !!p.role.trim();
  const feeds = p.feeds
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const healthy = feeds.filter(
    (k) => state.health?.[k]?.time && !state.health?.[k]?.error,
  ).length;
  let list = active.filter(
    (j) =>
      (page !== 2 || (personalized && j.vote >= 0 && j.score >= p.min)) &&
      (!focus || tracks[focus]?.[0].test(roleText(j.title))) &&
      (!entry ||
        ((/intern|trainee|graduate|fresh|associate|junior|entry.level|pelatih|graduan/i.test(
          j.title,
        ) ||
          /fresh graduates? (are )?(welcome|encouraged)|graduan (baharu|baru)|tanpa pengalaman|lepasan universiti/i.test(
            j.body,
          )) &&
          !/\b(senior|manager|director|lead|principal|kanan|ketua|pengurus|pengarah)\b/i.test(
            j.title,
          ))) &&
      (!area ||
        (area === "Klang Valley"
          ? /kuala lumpur|petaling|selangor|cyberjaya|puchong|subang|shah alam|putrajaya|damansara|bangsar|klang|cheras|kajang/i.test(
              j.city,
            )
          : area === j.city)) &&
      (!company || j.company === company) &&
      (!recent ||
        (!!(j.posted || j.received) &&
          Date.now() - (j.posted || j.received || 0) < recent * 86400000)) &&
      (!filter || j.source === filter || j.origin === filter) &&
      (!work || work === j.work) &&
      j.pay >= minimum &&
      roleText(q)
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .every((term) =>
          [j.title, roleText(j.title), j.company, j.city, j.body]
            .join(" ")
            .toLowerCase()
            .includes(term),
        ),
  );
  if (order === "Newest")
    list.sort(
      (a, b) =>
        (b.posted || b.received || b.time) - (a.posted || a.received || a.time),
    );
  if (order === "Salary") list.sort((a, b) => b.pay - a.pay);
  const savedKey = "search-" + key;
  function remember() {
    localStorage.setItem(
      savedKey,
      JSON.stringify({
        q,
        company,
        filter,
        work,
        minimum,
        area,
        entry,
        recent,
        focus,
        order,
      }),
    );
    storeSearch(true);
    alert("Search saved on this device");
  }
  function restore() {
    let x = JSON.parse(localStorage.getItem(savedKey) || "null");
    if (!x) return;
    go(1);
    query(x.q);
    employer(x.company);
    source(x.filter);
    location(x.work);
    floor(x.minimum);
    region(x.area);
    junior(x.entry);
    period(x.recent);
    setFocus(x.focus);
    sortby(x.order);
  }
  let eligible = active
    .filter((j) => j.stage < 2 && !j.blocks.length && j.score >= p.min)
    .slice(0, p.limit);
  const choose = current && (
    <select
      aria-label="Choose job"
      value={current.id}
      onChange={(e) => select(e.target.value)}
    >
      {ranked.map((j) => (
        <option key={j.id} value={j.id}>
          {j.company} · {j.title}
        </option>
      ))}
    </select>
  );
  let hour = new Date().getHours();
  return (
    <div
      className={
        "shell " +
        (compact ? "compact " : "") +
        (light ? "light " : "") +
        (mobile ? "mobile" : "")
      }
    >
      {mobile && <div className="scrim" onClick={() => menu(false)} />}
      <aside>
        <button className="logo" onClick={() => go(0)}>
          <svg width="36" height="36" viewBox="0 0 40 40">
            <defs>
              <linearGradient id="logo" x2="1" y2="1">
                <stop stopColor="#bb9aff" />
                <stop offset="1" stopColor="#6844ff" />
              </linearGradient>
            </defs>
            <path
              fill="url(#logo)"
              d="M1 34 17 5h21l-4 7H21L9 34zm13 0 10-18h8L22 34Z"
            />
          </svg>
          <span>Pursuit</span>
        </button>
        <nav>
          {nav.map((n, i) => {
            const Icon = icons[i];
            return (
              <React.Fragment key={n}>
                {[0, 4, 6, 9].includes(i) && (
                  <small>
                    {
                      (
                        {
                          0: "Workspace",
                          4: "Manage",
                          6: "Intelligence",
                          9: "Personal",
                        } as any
                      )[i]
                    }
                  </small>
                )}
                <button
                  aria-label={n}
                  title={n}
                  className={page === i ? "active" : ""}
                  onClick={() => go(i)}
                >
                  <Icon size={18} />
                  <span>{n}</span>
                  {i === 9 && !!inbox.length && <em>{inbox.length}</em>}
                  {i === 3 && (
                    <i
                      className={
                        (live ? !state.agent?.enabled : p.paused) ? "off" : ""
                      }
                    />
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </nav>
        <div className="spacer" />
        <button className="assistant" onClick={() => go(10)}>
          <Sparkles size={18} />
          <span>Ask Pursuit</span>
          <ArrowUpRight size={15} />
        </button>
        <button className="user" onClick={() => go(11)}>
          <div className="avatar">
            {p.name
              .split(" ")
              .map((x) => x[0])
              .join("")
              .slice(0, 2) || "P"}
          </div>
          <div>
            <b>{p.name || "Your profile"}</b>
            <small>{live ? "Local workspace" : "Demo workspace"}</small>
          </div>
          <ChevronDown size={15} />
        </button>
      </aside>
      <div className="main">
        <header>
          <button
            className="icon"
            aria-label="Toggle navigation"
            onClick={() =>
              innerWidth <= 900 ? menu(!mobile) : collapse(!compact)
            }
          >
            <PanelLeft size={19} />
          </button>
          <span className="divider" />
          <b>{nav[page]}</b>
          <div className="grow" />
          <button
            className="search"
            aria-label="Search"
            onClick={() => {
              command("");
              show("Search");
            }}
          >
            <Search size={16} />
            <span>Search anything...</span>
            <kbd>Ctrl K</kbd>
          </button>
          <button
            className="icon"
            aria-label="Switch theme"
            onClick={() => {
              theme(!light);
              localStorage.theme = light ? "dark" : "light";
            }}
          >
            {light ? <Moon size={19} /> : <Sun size={19} />}
          </button>
          <button
            className="icon bell"
            aria-label="Notifications"
            onClick={() => go(9)}
          >
            <Bell size={19} />
            {!!inbox.length && <i />}
          </button>
        </header>
        <main>
          <div className="between heading">
            <div>
              <h1>
                {page
                  ? nav[page]
                  : "Good " +
                    (hour < 12
                      ? "morning"
                      : hour < 18
                        ? "afternoon"
                        : "evening") +
                    (p.name ? ", " + p.name.split(" ")[0] : "")}
                <span>.</span>
              </h1>
              <p>
                {page
                  ? [
                      "",
                      "Search across all connected sources",
                      personalized
                        ? "Opportunities with a match score of " +
                          p.min +
                          "% or higher"
                        : "Add your résumé and target role in Settings to see personal matches.",
                      "Set boundaries for every scan and application",
                      "Build a verified application package",
                      "Manage every step of your search",
                      "Explore advertised monthly compensation",
                      "See what to learn next",
                      "Rehearse for your next conversation",
                      "Recruitment messages and next steps",
                      "Explore your workspace in plain English",
                      "Manage your profile and preferences",
                    ][page]
                  : "Here's what's happening with your job search today."}
              </p>
            </div>
            {page < 4 && (
              <div className="actions">
                {page === 0 ? (
                  <button className="status" onClick={() => go(3)}>
                    <i className={p.paused ? "off" : ""} />
                    {live
                      ? state.agent?.enabled
                        ? "Agent · " +
                          (state.agent.items || []).filter((i) =>
                            active.some(
                              (j) =>
                                j.id === i.id &&
                                j.stage < 2 &&
                                j.vote >= 0 &&
                                !j.versions?.length,
                            ),
                          ).length +
                          " to review"
                        : "Start agent"
                      : p.paused
                        ? "Autopilot paused"
                        : "Demo active"}
                  </button>
                ) : (
                  <button className="btn" onClick={() => show("Import job")}>
                    <Plus /> Import job
                  </button>
                )}
                <Button
                  className="primary"
                  disabled={busy || !ready || !!state.scan?.label}
                  onClick={scan}
                >
                  <ScanLine className={busy ? "spin" : ""} />
                  {busy ? "Scanning…" : "Run scan"}
                </Button>
              </div>
            )}
          </div>
          {live && ready && page < 4 && (
            <section className="panel sourcebar">
              <button className="row" onClick={() => show("Source health")}>
                <Radio size={17} />
                {healthy}/{feeds.length} employer feeds{" "}
                <ChevronRight size={14} />
              </button>
              {stored && (
                <button className="link" onClick={restore}>
                  My saved search
                </button>
              )}
              {(state.gmailSync || state.nativeSync) && (
                <button
                  className="link"
                  title={
                    "Last Gmail import " +
                    ago(
                      Math.max(
                        state.gmailSync?.time || 0,
                        state.nativeSync?.time || 0,
                      ),
                    )
                  }
                  onClick={() => {
                    go(1);
                    source("Gmail");
                  }}
                >
                  <Mail size={15} />
                  Gmail alerts ·{" "}
                  {active.filter((j) => j.origin === "Gmail").length}
                </button>
              )}
              {scannerCount > 0 && (
                <button
                  className="link"
                  onClick={() => {
                    go(1);
                    source("Scanner");
                  }}
                >
                  Scanner leads · {scannerCount}
                </button>
              )}
              <span>
                {busy
                  ? progress || "Checking sources…"
                  : state.scan?.label ||
                    (state.lastScan
                      ? "Last scan " + ago(state.lastScan)
                      : "Select sources and run a scan")}
              </span>
              <span>{state.schedule ? "Every 6 hours" : "Manual scans"}</span>
              {!personalized && (
                <button className="link" onClick={() => go(11)}>
                  Set up matching <ArrowRight size={14} />
                </button>
              )}
            </section>
          )}
          {!ready ? (
            <p>Loading workspace…</p>
          ) : page === 0 ? (
            <>
              {live && (
                <Briefing
                  jobs={active}
                  open={open}
                  explore={(x) => {
                    go(1);
                    query(x);
                  }}
                />
              )}
              <Dashboard
                jobs={active}
                go={go}
                events={events}
                open={open}
                save={save}
                review={(i) => {
                  go(5);
                  col(i);
                }}
              />
            </>
          ) : page === 1 || page === 2 ? (
            <section className="panel block">
              <div className="between">
                <h2>Browse by source</h2>
                <button className="link" onClick={() => show("Source health")}>
                  {new Set(active.filter((j) => j.board).map((j) => j.company))
                    .size || new Set(active.map((j) => j.company)).size}{" "}
                  employers ↗
                </button>
              </div>
              <div className="providers">
                {[
                  "",
                  ...Array.from(new Set(active.map((j) => j.source))).sort(),
                ].map((k) => (
                  <button
                    key={k}
                    aria-pressed={filter === k}
                    onClick={() => {
                      source(k);
                      employer("");
                      more(25);
                    }}
                  >
                    {k || "All sites"}{" "}
                    <b>
                      {k
                        ? active.filter((j) => j.source === k).length
                        : active.length}
                    </b>
                  </button>
                ))}
              </div>
              <div className="actions findControls">
                <input
                  aria-label="Search jobs"
                  placeholder="Role, company, skill or city"
                  value={q}
                  onChange={(e) => query(e.target.value)}
                />
                <select
                  aria-label="Source"
                  onChange={(e) => source(e.target.value)}
                  value={filter}
                >
                  <option value="">All sources</option>
                  {(state.gmailSync || state.nativeSync) && (
                    <option value="Gmail">Gmail alerts</option>
                  )}
                  {scannerCount > 0 && (
                    <option value="Scanner">Scanner leads</option>
                  )}
                  {availableSources.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <select
                  aria-label="Employer"
                  value={company}
                  onChange={(e) => employer(e.target.value)}
                >
                  <option value="">All employers</option>
                  {Array.from(new Set(active.map((j) => j.company)))
                    .sort()
                    .map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                </select>
                {live && (
                  <select
                    aria-label="Published within"
                    value={recent}
                    onChange={(e) => period(+e.target.value)}
                  >
                    <option value={0}>Any date</option>
                    {[1, 7, 14, 30].map((d) => (
                      <option key={d} value={d}>
                        Last {d} days
                      </option>
                    ))}
                  </select>
                )}
                <select
                  aria-label="Work mode"
                  value={work}
                  onChange={(e) => location(e.target.value)}
                >
                  <option value="">All work modes</option>
                  <option>Remote</option>
                  <option>Hybrid</option>
                  <option>On-site</option>
                  <option>Unknown</option>
                </select>
                <select
                  aria-label="Location"
                  value={area}
                  onChange={(e) => region(e.target.value)}
                >
                  <option value="">All cities</option>
                  <option>Klang Valley</option>
                  {[...new Set(active.map((j) => j.city))]
                    .filter(Boolean)
                    .sort()
                    .map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                </select>
                <select
                  aria-label="Career field"
                  value={focus}
                  onChange={(e) => setFocus(e.target.value)}
                >
                  <option value="">All fields</option>
                  {Object.keys(tracks).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder="Min RM"
                  aria-label="Minimum salary"
                  value={minimum || ""}
                  onChange={(e) => floor(+e.target.value)}
                />
              </div>
              <div className="actions">
                <label>
                  <input
                    type="checkbox"
                    checked={entry}
                    onChange={() => junior(!entry)}
                  />{" "}
                  Graduate & junior roles
                </label>
                <select
                  aria-label="Sort jobs"
                  value={order}
                  onChange={(e) => sortby(e.target.value)}
                >
                  <option>Newest</option>
                  <option disabled={!personalized}>Best fit</option>
                  <option>Salary</option>
                </select>
                <button className="btn" onClick={remember}>
                  Save search
                </button>
                <button className="link" onClick={() => go(page)}>
                  Clear filters
                </button>
              </div>
              <div className="between">
                <h2 aria-live="polite">{list.length} opportunities</h2>
                <button
                  disabled={!ids.length}
                  className="link"
                  onClick={() => show("Comparison")}
                >
                  Compare ({ids.length}/5)
                </button>
              </div>
              {!list.length && (
                <div className="emptyState">
                  <h2>
                    {page === 2 && !personalized
                      ? "Personalize your matches"
                      : "No matching vacancies"}
                  </h2>
                  <p>
                    {page === 2
                      ? "Review your role, master résumé and match threshold."
                      : "Try different search terms, a wider date range or another source."}
                  </p>
                  <button
                    className="link"
                    onClick={() => go(page === 2 ? 11 : 1)}
                  >
                    {page === 2 ? "Edit profile" : "Clear filters"}
                  </button>
                </div>
              )}
              {list.slice(0, take).map((j) => (
                <Listing
                  key={j.id}
                  job={j}
                  save={() => save(j)}
                  open={() => open(j)}
                  extra={
                    <input
                      aria-label="Compare job"
                      type="checkbox"
                      checked={ids.includes(j.id)}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggle(j)}
                    />
                  }
                />
              ))}
              {take < list.length && (
                <button className="btn" onClick={() => more(take + 25)}>
                  Load more
                </button>
              )}
            </section>
          ) : page === 3 || page === 11 ? (
            <div
              className={"split " + (live && page === 3 ? "agentLayout" : "")}
            >
              <section className="panel block">
                <h2>
                  {page === 3
                    ? live
                      ? "Search & draft rules"
                      : "Application rules"
                    : "Master profile"}
                </h2>
                {page === 3 ? (
                  <>
                    <div className="fields">
                      {live ? (
                        <div className="warn">UAT · All submissions locked</div>
                      ) : (
                        settings("mode", "Mode", modes)
                      )}
                      {live &&
                        settings("role", "Target titles · comma separated")}
                      {live && settings("city", "Locations · comma separated")}
                      {settings("min", "Minimum match %")}
                      {settings("salary", "Salary floor (RM)")}
                      {settings("commute", "Maximum minutes")}
                      {settings(
                        "limit",
                        live ? "Daily draft limit" : "Daily limit",
                      )}
                      {settings("employment", "Employment", [
                        "",
                        "Full-time",
                        "Full-time, Contract",
                        "Part-time",
                        "Contract",
                        "Internship",
                      ])}
                    </div>
                    {settings("exclude", "Excluded phrases, comma separated")}
                    <label>
                      <input
                        type="checkbox"
                        checked={profile.remote}
                        onChange={(e) =>
                          edit({ ...profile, remote: e.target.checked })
                        }
                      />{" "}
                      Remote only
                    </label>
                    <p>
                      Unknown salary, commute or qualifications require review.
                      {live
                        ? "The agent uses saved title phrases, location and minimum match. It skips flagged risks, failed feeds and known pay ranges below your floor. With less than three years of experience, senior roles and internships are skipped unless targeted explicitly."
                        : "Automatic email requires server authorization and an approved recipient."}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="fields">
                      {settings("name", "Full name")}
                      {settings("role", "Target role")}
                      {settings("city", "City")}
                      {settings("years", "Experience in years")}
                    </div>
                    <ImportFile
                      update={(resume) => edit({ ...profile, resume })}
                      alert={alert}
                    />
                    <label>
                      Verified master résumé · one fact per line
                      <textarea
                        rows={10}
                        value={profile.resume}
                        onChange={(e) =>
                          edit({ ...profile, resume: e.target.value })
                        }
                      />
                    </label>
                    <Onboard profile={profile} jobs={active} set={edit} />
                    <label>
                      <input
                        type="checkbox"
                        disabled={pendingAdaptive !== null}
                        checked={pendingAdaptive ?? state.adaptive !== false}
                        onChange={async (e) => {
                          const adaptive = e.target.checked;
                          setPendingAdaptive(adaptive);
                          try {
                            await change(
                              { adaptive },
                              "Adaptive matching updated",
                            );
                          } finally {
                            setPendingAdaptive(null);
                          }
                        }}
                      />{" "}
                      Adaptive matching
                    </label>
                    <p>
                      Use saves, applications, outcomes and fit votes to rank
                      similar jobs locally. Switch this off to keep your history
                      and use the base score.
                    </p>
                    {settings(
                      "skills",
                      "Additional skill vocabulary, comma separated",
                    )}
                    {live && (
                      <>
                        <div className="between">
                          <h2>Malaysia feeds</h2>
                          <button
                            className="link"
                            onClick={() =>
                              edit({
                                ...profile,
                                feeds: Object.keys(state.catalog || {}).join(
                                  ", ",
                                ),
                              })
                            }
                          >
                            Select all
                          </button>
                        </div>
                        <div className="fields">
                          {Object.entries(state.catalog || {}).map(([k, v]) => {
                            let selected = profile.feeds
                              .split(",")
                              .map((x) => x.trim())
                              .filter(Boolean);
                            return (
                              <label key={k}>
                                <input
                                  type="checkbox"
                                  checked={selected.includes(k)}
                                  onChange={(e) =>
                                    edit({
                                      ...profile,
                                      feeds: (e.target.checked
                                        ? [...selected, k]
                                        : selected.filter((x) => x !== k)
                                      ).join(", "),
                                    })
                                  }
                                />{" "}
                                {v}
                              </label>
                            );
                          })}
                        </div>
                        <label>
                          <input
                            type="checkbox"
                            checked={!!state.schedule}
                            onChange={(e) =>
                              change(
                                { schedule: e.target.checked },
                                "Scan schedule updated",
                              )
                            }
                          />{" "}
                          Collect every six hours while the service is running
                        </label>
                        <button
                          className="link"
                          onClick={() => show("Source health")}
                        >
                          Check source health
                        </button>
                      </>
                    )}
                    {settings(
                      "feeds",
                      "Employer feeds · greenhouse:token, lever:company",
                    )}
                  </>
                )}
                <button
                  className="primary"
                  onClick={() => change({ profile }, "Preferences saved", 4)}
                >
                  Save changes
                </button>
              </section>
              {live && page === 3 ? (
                <ReviewAgent
                  state={state}
                  jobs={active}
                  api={api}
                  load={load}
                  notify={alert}
                  open={open}
                  prepare={(j, draft) =>
                    change(
                      { rows: [{ id: j.id, stage: 2, versions: [draft] }] },
                      "Draft saved to Prepared",
                      2,
                    )
                  }
                  go={go}
                  dismiss={(j) =>
                    change(
                      { rows: [{ id: j.id, vote: -1 }] },
                      "Dismissed from agent queue",
                    )
                  }
                />
              ) : (
                <section className="panel block">
                  {page === 3 ? (
                    <>
                      <div className="between">
                        <h2>{p.paused ? "Paused" : "Monitoring"}</h2>
                        <button
                          className="btn"
                          disabled={live}
                          onClick={() => {
                            edit({ ...profile, paused: !p.paused });
                            change(
                              { profile: { ...p, paused: !p.paused } },
                              p.paused ? "Resumed" : "Emergency stop",
                              4,
                            );
                          }}
                        >
                          {p.paused ? <Play /> : <Pause />}
                          {live
                            ? "Locked for UAT"
                            : p.paused
                              ? "Resume"
                              : "Emergency stop"}
                        </button>
                      </div>
                      <p>
                        {live ? "Private workspace" : "Simulation only"} ·{" "}
                        {p.mode} · {eligible.length} eligible under saved rules
                      </p>
                      <button
                        className="btn"
                        onClick={() => show("Simulation")}
                      >
                        Preview next run
                      </button>
                      <h2>Activity log</h2>
                      <Feed events={events} />
                    </>
                  ) : (
                    <>
                      {live && (
                        <Connections
                          refresh={load}
                          state={state}
                          api={api}
                          notify={alert}
                        />
                      )}
                      <h2>Matching weights</h2>
                      {factors.map((f, i) => (
                        <label key={f}>
                          {f} · {profile.weights[i]}
                          <input
                            type="range"
                            value={profile.weights[i]}
                            onChange={(e) =>
                              edit({
                                ...profile,
                                weights: profile.weights.map((n, k) =>
                                  k === i ? +e.target.value : n,
                                ),
                              })
                            }
                          />
                        </label>
                      ))}
                      <button
                        className="btn"
                        onClick={() => change({ profile }, "Weights saved", 1)}
                      >
                        Save weights
                      </button>
                      {!live && (
                        <button
                          className="btn"
                          onClick={() => show("Reset demo")}
                        >
                          Reset demo data
                        </button>
                      )}
                      {live && (
                        <p>
                          {state.gmailSync
                            ? "Gmail alerts via Codex · last import " +
                              ago(state.gmailSync.time) +
                              ". Employer scans run separately."
                            : "Gmail alert imports and local AI use the private workspace."}
                        </p>
                      )}
                    </>
                  )}
                </section>
              )}
            </div>
          ) : page === 5 ? (
            <>
              <select value={column} onChange={(e) => col(+e.target.value)}>
                <option value={-1}>All tracked stages</option>
                {stages.map((x, i) => (
                  <option key={x} value={i}>
                    {x}
                  </option>
                ))}
              </select>
              <div className="board">
                {stages.map((s, i) => {
                  if (column === -1 ? !i : column !== i) return null;
                  let rows = ranked.filter((j) => j.stage === i);
                  return (
                    <div
                      key={i}
                      className="lane"
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        let j = ranked.find(
                          (x) => x.id === e.dataTransfer.getData("text"),
                        );
                        if (j) move(j, i);
                      }}
                    >
                      <h2>
                        {s} · {rows.length}
                      </h2>
                      {rows.slice(0, take).map((j) => (
                        <article
                          key={j.id}
                          className="panel block"
                          draggable
                          onDragStart={(e) =>
                            e.dataTransfer.setData("text", j.id)
                          }
                        >
                          <button className="titleLink" onClick={() => open(j)}>
                            {j.title}
                          </button>
                          <p>
                            {j.company} · {j.source} · {j.versions?.length || 0}{" "}
                            drafts
                          </p>
                          <select
                            aria-label="Move application"
                            value={i}
                            onChange={(e) => move(j, +e.target.value)}
                          >
                            {stages.map((s, k) => (
                              <option key={s} value={k}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </article>
                      ))}
                      {rows.length > take && (
                        <button
                          className="link"
                          onClick={() => more(take + 25)}
                        >
                          More
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : page === 6 || page === 7 ? (
            <div className="block plain">
              {page === 7 ? (
                <CareerPaths jobs={active} p={p} open={open} />
              ) : (
                <Outcomes jobs={ranked} />
              )}
              <Intelligence
                graph={page === 7}
                jobs={active}
                p={p}
                open={open}
              />
            </div>
          ) : page === 9 ? (
            <section className="panel block">
              {!inbox.length && <p>No messages synced.</p>}
              {inbox.map((m, i) => (
                <details key={i}>
                  <summary>{m.title}</summary>
                  <p className="pre">{m.body}</p>
                  <button
                    className="link"
                    onClick={() => {
                      select(
                        ranked.find((j) => m.title.includes(j.company))?.id ||
                          "",
                      );
                      go(8);
                    }}
                  >
                    Practice interview
                  </button>
                </details>
              ))}
            </section>
          ) : page === 10 ? (
            <Assistant
              jobs={active}
              open={open}
              prepare={prepare}
              compare={(rows) => {
                compare(rows.map((j) => j.id));
                show("Comparison");
              }}
              infer={live ? api : undefined}
            />
          ) : !current ? (
            <button className="primary" onClick={() => show("Import job")}>
              Import a job
            </button>
          ) : (
            <div className="block plain">
              {choose}
              {page === 4 ? (
                <Studio
                  key={current.id}
                  j={current}
                  p={p}
                  alert={alert}
                  infer={live ? api : undefined}
                  save={(draft) =>
                    change(
                      {
                        rows: [
                          {
                            id: current.id,
                            stage: Math.max(2, current.stage),
                            versions: [...(current.versions || []), draft],
                          },
                        ],
                      },
                      "Verified version saved",
                      2,
                    )
                  }
                  approveLine={async (original: string, edited: string) => {
                    const updated = {
                      ...p,
                      resume: p.resume
                        .split("\n")
                        .map((x) => (x === original ? edited : x))
                        .join("\n"),
                    };
                    if (live) {
                      const next = await api("change", {
                        profile: updated,
                        text: "Revised résumé fact approved",
                      });
                      load(next);
                    } else await change({ profile: updated }, "Fact approved");
                  }}
                  apply={() => show("Review submission")}
                />
              ) : (
                <Interview
                  key={current.id}
                  j={current}
                  infer={live ? api : undefined}
                />
              )}
            </div>
          )}
        </main>
      </div>
      {modal && (
        <Modal title={modal} close={() => show("")}>
          {modal === "Search" ? (
            <>
              <input
                autoFocus
                placeholder="Search pages, companies or roles"
                value={cmd}
                onChange={(e) => command(e.target.value)}
              />
              {nav.map(
                (n, i) =>
                  n.toLowerCase().includes(cmd.toLowerCase()) && (
                    <button className="between" key={i} onClick={() => go(i)}>
                      {n}
                      <ChevronRight size={16} />
                    </button>
                  ),
              )}
              {active
                .filter((j) =>
                  (j.company + " " + j.title)
                    .toLowerCase()
                    .includes(cmd.toLowerCase()),
                )
                .slice(0, 5)
                .map((j) => (
                  <button
                    className="titleLink"
                    key={j.id}
                    onClick={() => open(j)}
                  >
                    {j.company} · {j.title}
                  </button>
                ))}
            </>
          ) : modal === "Source health" ? (
            <>
              <p>
                Dated employer posts cover the latest 90 days. The source link
                is the final check for availability.
              </p>
              <p>
                Last run ·{" "}
                {state.lastScan
                  ? new Date(state.lastScan).toLocaleString()
                  : "Never"}{" "}
                ·{" "}
                {state.delivery ? "Email configured" : "Email sending disabled"}
              </p>
              <h2>Employer directory</h2>
              <div className="directory">
                {feeds.map((k) => {
                  let h = state.health?.[k];
                  return (
                    <button
                      className="between"
                      key={k}
                      onClick={() => {
                        go(1);
                        employer(state.catalog?.[k] || k.split(":")[1]);
                      }}
                    >
                      <div>
                        <b>{state.catalog?.[k] || k}</b>
                        <small>
                          {k.split(":")[0]} ·{" "}
                          {h?.time
                            ? "Checked " + ago(h.time)
                            : "Not yet checked"}
                        </small>
                      </div>
                      <span className="score">
                        {h?.error
                          ? "Failed · " + h.error
                          : h?.count != null
                            ? h.count + " listings"
                            : "Pending"}
                      </span>
                    </button>
                  );
                })}
              </div>
              <h2>Alert imports</h2>
              {(state.gmailSync || state.nativeSync) && (
                <>
                  <p>
                    {state.nativeSync && (
                      <>
                        Native Gmail checked {ago(state.nativeSync.time)} ·{" "}
                        {state.nativeSync.new} new.{" "}
                      </>
                    )}
                    {state.gmailSync && (
                      <>
                        Codex last import {ago(state.gmailSync.time)} ·{" "}
                        {state.gmailSync.new} new.
                      </>
                    )}{" "}
                    Counts include only Gmail jobs.
                  </p>
                  {Object.keys({
                    ...state.gmailSync?.counts,
                    ...state.nativeSync?.counts,
                  }).map((k) => {
                    const n = active.filter(
                      (j) => j.origin === "Gmail" && j.source === k,
                    ).length;
                    return (
                      <button
                        key={k}
                        className="between"
                        onClick={() => {
                          go(1);
                          source(k);
                        }}
                      >
                        <b>{k}</b>
                        <span className="score">
                          {n ? n + " tracked" : "Awaiting alerts"}
                        </span>
                      </button>
                    );
                  })}
                </>
              )}
              <p>
                {state.gmail
                  ? "Native Gmail authorized · check Settings for sync results"
                  : state.gmailSync
                    ? "Native Gmail OAuth not configured"
                    : "Gmail disconnected"}{" "}
                · LinkedIn, Indeed, MYFutureJobs, JobStreet, Hiredly and
                Glassdoor use email alerts or pasted descriptions. These are
                separate from the employer feeds.
              </p>
              <div className="actions">
                <button className="btn" onClick={() => go(11)}>
                  Manage sources
                </button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => {
                    show("");
                    scan();
                  }}
                >
                  Refresh feeds
                </button>
              </div>
            </>
          ) : modal === "Job details" ? (
            current && details(current)
          ) : modal === "Reset demo" ? (
            <button
              className="btn"
              onClick={() => {
                localStorage.removeItem(key);
                window.location.reload();
              }}
            >
              Discard local demo changes and reset
            </button>
          ) : modal === "Comparison" ? (
            <div className="board">
              {ids.map((i) => {
                let j = ranked.find((j) => j.id === i)!;
                return (
                  <article className="lane block" key={i}>
                    <button className="titleLink" onClick={() => open(j)}>
                      {j.company} · {j.title}
                    </button>
                    <b>
                      {j.score}% · {salary(j)}
                    </b>
                    <p>
                      {j.city} · {j.work}
                    </p>
                    <p>{j.blocks.join(", ")}</p>
                    {Object.entries(evidence(j)).map(([k, v]) => (
                      <div key={k}>
                        <b>{k}</b>
                        <p>{v.join(" ") || "Unknown"}</p>
                      </div>
                    ))}
                  </article>
                );
              })}
            </div>
          ) : modal === "Simulation" ? (
            <>
              <p>
                {p.paused ? "Paused · hypothetical results" : p.mode} ·{" "}
                {eligible.length} eligible · final delivery checks apply
              </p>
              {eligible.map((j) => (
                <button
                  className="titleLink"
                  key={j.id}
                  onClick={() => open(j)}
                >
                  {j.title} · {j.company} ·{" "}
                  {p.mode === "Manual"
                    ? "Recommend"
                    : p.mode === "Automatic" && j.email
                      ? "Check email authorization"
                      : "Prepare"}
                </button>
              ))}
              {!!eligible.length && (
                <button
                  className="primary"
                  onClick={() => {
                    prepare(eligible);
                    show("");
                  }}
                >
                  Prepare drafts only
                </button>
              )}
            </>
          ) : modal === "Review submission" ? (
            <>
              <b>
                {current.company} · {current.title}
              </b>
              <div className="pre">{current.versions?.at(-1)}</div>
              <p>{current.blocks.join(" · ")}</p>
              {!live ? (
                <button
                  className="primary"
                  onClick={() => {
                    move(current, 3);
                    show("");
                  }}
                >
                  Simulate submission
                </button>
              ) : current.email && state.delivery ? (
                <button
                  className="primary"
                  onClick={async () => {
                    try {
                      load(
                        await api("send", {
                          id: current.id,
                          draft: current.versions?.at(-1),
                          email: current.email,
                        }),
                      );
                      show("");
                      alert("Sent");
                    } catch (e) {
                      alert(String(e));
                    }
                  }}
                >
                  Approve email to {current.email}
                </button>
              ) : current.url.startsWith("https://") ? (
                <a
                  href={current.url}
                  target="_blank"
                  rel="noreferrer"
                  className="link"
                >
                  Continue on employer site
                </a>
              ) : (
                <p>Export the document and apply manually.</p>
              )}
            </>
          ) : (
            <form
              className="block plain"
              onSubmit={(e) => {
                e.preventDefault();
                let f = Object.fromEntries(
                  new FormData(e.currentTarget),
                ) as Record<string, string>;
                if (
                  modal !== "Complete listing" &&
                  jobs.some(
                    (j) =>
                      j.company.toLowerCase() === f.company.toLowerCase() &&
                      j.title.toLowerCase() === f.title.toLowerCase() &&
                      j.city === f.city,
                  )
                )
                  return alert("Already in workspace");
                let j: Job = {
                  ...parse(f.body),
                  id: crypto.randomUUID(),
                  title: f.title,
                  company: f.company,
                  source: f.source,
                  city: f.city,
                  url: f.url,
                  time: Date.now(),
                  vote: 0,
                  stage: 0,
                  expires: f.date ? Date.parse(f.date + "T23:59") : undefined,
                };
                change({ add: j }, "Imported " + j.company);
                show("");
                go(1);
              }}
            >
              {live && modal === "Import job" && (
                <details>
                  <summary>Import job alert email (.eml)</summary>
                  <p>
                    Reads supported links locally from HTML mail. Imported
                    alerts require employer verification.
                  </p>
                  <input
                    type="file"
                    accept=".eml,message/rfc822"
                    onChange={async (e) => {
                      let file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 4000000)
                        return alert("Choose an email smaller than 4 MB");
                      let reader = new FileReader();
                      reader.onload = async () => {
                        try {
                          let s = await api("import-alert", {
                            encoded: String(reader.result).split(",")[1],
                          });
                          load(s);
                          alert(s.events[0].text);
                          go(1);
                        } catch (e) {
                          alert(String(e));
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </details>
              )}
              {["title", "company", "city", "url", "date"].map((k) => (
                <label key={k}>
                  {k === "date" ? "Closing date" : k}
                  <input
                    name={k}
                    defaultValue={
                      modal === "Complete listing"
                        ? k === "title"
                          ? current.title
                          : k === "url"
                            ? current.url
                            : k === "company" &&
                                current.company !== "Verify employer"
                              ? current.company
                              : k === "city"
                                ? current.city
                                : ""
                        : ""
                    }
                    type={k === "date" ? "date" : k === "url" ? "url" : "text"}
                    required={["title", "company"].includes(k)}
                  />
                </label>
              ))}
              <select
                name="source"
                defaultValue={
                  modal === "Complete listing" ? current.source : "Manual"
                }
              >
                {availableSources.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <textarea
                rows={6}
                name="body"
                placeholder="Paste full description with monthly salary, location and requirements"
                required
              />
              <button className="primary">Import</button>
            </form>
          )}
        </Modal>
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  );
}
