import { useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  BriefcaseBusiness,
  ScanSearch,
  Send,
  CalendarDays,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  Bookmark,
  Sparkles,
  FileText,
  RefreshCw,
  Activity,
  ChevronDown,
  Layers,
  Clock3,
  Radio,
} from "lucide-react";
import { Match, EventRow, ago, salary, stages } from "../lib/engine";
const colors = ["#9474ff", "#34d6b0", "#62a8ff", "#f4ae58"];
const icons = [BriefcaseBusiness, ScanSearch, Send, CalendarDays];
export function Brand({ name }: { name: string }) {
  return (
    <div className={"brand " + name.toLowerCase()}>
      {name === "Linear" ? (
        <svg width="27" height="27" viewBox="0 0 30 30">
          <circle cx="15" cy="15" r="14" fill="white" />
          {[0, 5, 10].map((n) => (
            <path
              key={n}
              d={"M-2 " + (7 + n) + "l22 22"}
              stroke="#6464e9"
              strokeWidth="2.1"
            />
          ))}
        </svg>
      ) : name === "Figma" ? (
        <div className="fig">
          {["#ff5033", "#ff8072", "#a259ff", "#1abcfe", "#0acf83"].map((c) => (
            <i key={c} style={{ background: c }} />
          ))}
        </div>
      ) : name === "Vercel" ? (
        "▲"
      ) : name === "Stripe" ? (
        "s"
      ) : (
        name[0]
      )}
    </div>
  );
}
export function Listing({
  job: j,
  open,
  save,
  extra,
}: {
  job: Match;
  open: () => void;
  save: () => void;
  extra?: React.ReactNode;
}) {
  return (
    <div className="listing" onClick={open}>
      <Brand name={j.company} />
      <div className="grow min-w-0">
        <button className="titleLink">{j.title}</button>
        <div className="meta">
          {j.company} <b>·</b> {j.city} <b>·</b> {j.work}
        </div>
      </div>
      <span className="pay">
        {j.pay
          ? salary(j)
          : j.posted
            ? new Date(j.posted).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
              })
            : "Undisclosed"}
      </span>
      <span
        className={"score " + (j.score < 80 || !j.personalized ? "low" : "")}
      >
        {j.personalized ? j.score + "% match" : j.source}
      </span>
      {extra}
      <button
        aria-label="Save job"
        className="icon"
        disabled={j.stage > 1}
        onClick={(e) => {
          e.stopPropagation();
          save();
        }}
      >
        <Bookmark size={17} fill={j.stage ? "currentColor" : "none"} />
      </button>
    </div>
  );
}
export function Feed({ events }: { events: EventRow[] }) {
  return (
    <div className="feed">
      {events.map(({ text, time, kind }, i) => {
        const Icon = [
          ScanSearch,
          Sparkles,
          FileText,
          Send,
          RefreshCw,
          CalendarDays,
        ][kind % 6];
        let color = colors[[2, 0, 3, 1, 2, 3][kind % 6]];
        return (
          <div key={time + "-" + i} className="event">
            <span style={{ color, background: color + "19" }}>
              <Icon size={15} />
            </span>
            <div className="grow">
              {text}
              <small title={new Date(time).toLocaleString()}>{ago(time)}</small>
            </div>
          </div>
        );
      })}
    </div>
  );
}
export function Dashboard({
  jobs,
  go,
  events,
  open,
  save,
  review,
}: {
  jobs: Match[];
  go: (i: number) => void;
  events: EventRow[];
  open: (j: Match) => void;
  save: (j: Match) => void;
  review: (i: number) => void;
}) {
  const [days, set] = useState(7);
  const now = Date.now();
  const fresh = jobs.some((j) => j.board) && !jobs.some((j) => j.personalized);
  const get = (i: number, list: Match[]) =>
    [
      list.length,
      fresh
        ? new Set(list.map((j) => j.company)).size
        : list.filter((j) => j.score >= 85).length,
      list.filter((j) => j.stage >= 3).length,
      list.filter((j) => j.stage === 5 || j.stage === 6).length,
    ][i];
  const weeks = Array.from({ length: 30 }, (_, i) =>
    jobs.filter(
      (j) => Math.floor((now - (j.posted || j.time)) / 86400000) === i,
    ),
  );
  const data = weeks
    .slice(0, days)
    .map((list, i) => ({
      day: new Date(now - i * 86400000).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
      Discovered: list.length,
      Matches: get(1, list),
    }))
    .reverse();
  const pipeline = [1, 2, 3, 4, 5, 6].map(
    (s) => jobs.filter((j) => j.stage === s).length,
  );
  return (
    <>
      <div className="metrics">
        {[
          "Jobs discovered",
          fresh ? "Employers" : "Strong matches",
          "Applications",
          "Interviews",
        ].map((label, i) => {
          let Icon = icons[i],
            n = get(i, jobs),
            diff = get(i, weeks[0]);
          let points = weeks
            .slice(0, 16)
            .reverse()
            .map((l) => get(i, l));
          if (i > 1)
            points = points.map((_, k) =>
              get(i, weeks.slice(15 - k, 19 - k).flat()),
            );
          let path = points.map((v, k) => [
              k * 7,
              35 - (v * 30) / Math.max(...points, 1),
            ]),
            d = path
              .map(([x, y], k) =>
                k
                  ? "C" +
                    (x - 4) +
                    " " +
                    path[k - 1][1] +
                    " " +
                    (x - 3) +
                    " " +
                    y +
                    " " +
                    x +
                    " " +
                    y
                  : "M0 " + y,
              )
              .join(" ");
          return (
            <button
              key={label}
              className="panel metric"
              onClick={() => go([1, fresh ? 1 : 2, 5, 5][i])}
            >
              <div className="row">
                <span
                  className="tile"
                  style={{ color: colors[i], background: colors[i] + "19" }}
                >
                  <Icon size={17} />
                </span>
                {label}
              </div>
              <strong>{n.toLocaleString("en-US")}</strong>
              <div className="sub">
                <span>+{diff}</span> {fresh && i < 2 ? "in 24h" : "today"}
              </div>
              <svg className="spark" viewBox="0 0 106 42">
                <defs>
                  <linearGradient id={"m" + i} x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor={colors[i]} stopOpacity=".32" />
                    <stop offset="1" stopColor={colors[i]} stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={d + "L105 42H0Z"} fill={"url(#m" + i + ")"} />
                <path d={d} stroke={colors[i]} strokeWidth="2" fill="none" />
              </svg>
            </button>
          );
        })}
      </div>
      <div className="dashGrid">
        <section className="panel trend">
          <div className="between">
            <h2>{fresh ? "Posting activity" : "Job discovery"}</h2>
            <label className="select">
              <select
                aria-label="Chart period"
                value={days}
                onChange={(e) => set(+e.target.value)}
              >
                {[7, 14, 30].map((d) => (
                  <option key={d} value={d}>
                    Last {d} days
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
            </label>
          </div>
          <div className="legend">
            <span>
              <i />
              {fresh ? "Published jobs" : "Jobs discovered"}
            </span>
            <span>
              <i />
              {fresh ? "Employers" : "Strong matches"}
            </span>
          </div>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data}
                margin={{ top: 10, right: 24, bottom: 0, left: -24 }}
              >
                <defs>
                  {colors.slice(0, 2).map((c, i) => (
                    <linearGradient
                      key={i}
                      id={"g" + i}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop stopColor={c} stopOpacity=".35" />
                      <stop offset="1" stopColor={c} stopOpacity=".005" />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid
                  stroke="var(--line)"
                  vertical={false}
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="day"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                  minTickGap={16}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                    borderRadius: 10,
                  }}
                />
                {["Discovered", "Matches"].map((k, i) => (
                  <Area
                    isAnimationActive={false}
                    key={k}
                    name={fresh ? (i ? "Employers" : "Published jobs") : k}
                    type="monotone"
                    dataKey={k}
                    stroke={colors[i]}
                    strokeWidth={2.6}
                    fill={"url(#g" + i + ")"}
                    activeDot={{ r: 5 }}
                    dot={
                      days === 7
                        ? {
                            r: 3,
                            fill: colors[i],
                            stroke: "var(--surface)",
                            strokeWidth: 1.5,
                          }
                        : false
                    }
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="panel pipeline">
          <div className="between">
            <h2>Application pipeline</h2>
            <button
              className="icon"
              aria-label="Open pipeline"
              onClick={() => go(5)}
            >
              <ArrowUpRight size={18} />
            </button>
          </div>
          <div className="bars">
            {pipeline.map((n, i) => (
              <button key={i} onClick={() => review(i + 1)}>
                <span>{stages[i + 1]}</span>
                <div>
                  <i
                    style={{
                      width: (100 * n) / Math.max(1, ...pipeline) + "%",
                      background: [
                        "#8e78fa",
                        "#ae81fe",
                        "#5d9fff",
                        "#41c5da",
                        "#f2b667",
                        "#39ce9f",
                      ][i],
                    }}
                  />
                </div>
                <strong>{n}</strong>
              </button>
            ))}
          </div>
        </section>
        <section className="panel top">
          <div className="between">
            <h2>{fresh ? "Latest openings" : "Top matches"}</h2>
            <button className="link" onClick={() => go(fresh ? 1 : 2)}>
              View all <ArrowRight size={15} />
            </button>
          </div>
          {jobs
            .filter((j) => !j.stage)
            .slice(0, 5)
            .map((j) => (
              <Listing
                key={j.id}
                job={j}
                open={() => open(j)}
                save={() => save(j)}
              />
            ))}
          {!jobs.some((j) => !j.stage) && (
            <button className="btn" onClick={() => go(1)}>
              Find opportunities
            </button>
          )}
        </section>
        <section className="panel live">
          <div className="between">
            <h2>Live activity</h2>
            <button className="link" onClick={() => go(3)}>
              View all <ArrowRight size={15} />
            </button>
          </div>
          <Feed events={events.slice(0, 5)} />
          {!events.length && <p>Run a scan to start collecting jobs.</p>}
        </section>
      </div>
    </>
  );
}
