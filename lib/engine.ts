import roleAliases from "./roles.json";

export const stages = [
  "Discovered",
  "Saved",
  "Prepared",
  "Applied",
  "Screening",
  "Interview",
  "Offer",
  "Rejected",
];
export const factors = [
  "Skills",
  "Experience",
  "Education",
  "Salary",
  "Location",
  "Career",
];
export const sources = [
  "LinkedIn",
  "Indeed",
  "MYFutureJobs",
  "JobStreet",
  "Hiredly",
  "Glassdoor",
  "Greenhouse",
  "Lever",
  "Ashby",
  "SmartRecruiters",
  "Workable",
  "Breezy HR",
  "Recruitee",
  "Teamtailor",
  "Personio",
  "Company",
  "Manual",
];
export const modes = ["Manual", "Assisted", "Automatic"];
export type Job = {
  id: string;
  title: string;
  company: string;
  city: string;
  work: string;
  pay: number;
  high: number;
  minutes: number;
  body: string;
  source: string;
  url: string;
  time: number;
  stage: number;
  vote: number;
  expires?: number;
  similarity?: number;
  history?: string[];
  versions?: string[];
  email?: string;
  skills?: string[];
  sent?: boolean;
  review?: boolean;
  appliedVersion?: number;
  partial?: boolean;
  discovery?: { confidence: number; summary: string };
  evidenceUrl?: string;
  origin?: string;
  received?: number;
  updated?: number;
  checked?: number;
  posted?: number;
  board?: string;
  external?: string;
  transitions?: { stage: number; time: number }[];
};
export type EventRow = { text: string; time: number; kind: number };
export const defaults = {
  name: "",
  role: "",
  city: "",
  years: 0,
  resume: "",
  salary: 4000,
  min: 85,
  limit: 10,
  commute: 45,
  weights: [40, 10, 5, 15, 10, 20],
  exclude: "commission only, commission-only",
  employment: "Full-time",
  mode: "Assisted",
  paused: true,
  skills: "",
  feeds: "",
  remote: false,
};
export type Profile = typeof defaults;
export type ScanProgress = { step?: number; total?: number; label?: string };
export type State = {
  adaptive?: boolean;
  agent?: {
    enabled: boolean;
    dirty?: boolean;
    pending?: boolean;
    items?: { id: string; draft?: string }[];
    history?: {
      time: number;
      source: string;
      checked: number;
      matched: number;
      drafts: number;
      failed: number;
      queued: number;
    }[];
  };
  scan?: ScanProgress;
  catalog?: Record<string, string>;
  schedule?: boolean;
  health?: Record<
    string,
    { count?: number; new?: number; time?: number; error?: string }
  >;
  lastScan?: number;
  delivery?: boolean;
  gmail?: boolean;
  phoneTopic?: string;
  desktopClient?: boolean;
  nativeSync?: {
    mail?: Record<
      string,
      {
        messages: number;
        checked: number;
        skipped: number;
        unparsed: number;
        links: number;
      }
    >;
    time: number;
    new: number;
    counts: Record<string, number>;
  };
  locked?: boolean;
  gmailSync?: { time: number; new: number; counts: Record<string, number> };
  profile: Profile;
  jobs: Job[];
  events: EventRow[];
  inbox: { title: string; body: string }[];
};
export function initial(): State {
  return { profile: { ...defaults }, jobs: [], events: [], inbox: [] };
}
export const money = (n: number) =>
  n ? "RM" + n.toLocaleString("en-US") : "Undisclosed";
export const salary = (j: Job) =>
  money(j.pay) + (j.high > j.pay ? " – " + money(j.high) : "");
export const ago = (n: number) => {
  let m = Math.floor((Date.now() - n) / 60000);
  return m < 1
    ? "Just now"
    : m < 60
      ? m + "m ago"
      : m < 1440
        ? Math.floor(m / 60) + "h ago"
        : Math.floor(m / 1440) + "d ago";
};
export function tokens(s: string) {
  return s
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter((x) => x.length > 1);
}
export function has(s: string, k: string) {
  return (" " + tokens(s).join(" ") + " ").includes(
    " " + tokens(k).join(" ") + " ",
  );
}
const dictionary =
  "React,TypeScript,JavaScript,Python,SQL,Power BI,Excel,Figma,Next.js,Node.js,Go,Java,AWS,Azure,Docker,Terraform,PostgreSQL,Kubernetes,GraphQL,Testing,Tableau,Redis,Sales,Marketing,SEO,UX,Design,Accounting,Git,Leadership,Analytics,Communication,Flutter,Rust,HTML,CSS,Vue,Angular,FastAPI,Machine Learning,IT Support,Helpdesk,Networking,Active Directory,Linux,Troubleshooting,Windows,Microsoft 365,PowerShell,Cybersecurity,SIEM,Firewall,Power Automate,PHP,Laravel,Spring Boot,SAP,Jira,Data Analysis,Tableau,Customer Service,Accounting,Audit,Finance,Procurement,Logistics";
export function skills(j: Job, p: Profile) {
  const normalized = " " + tokens(j.body).join(" ") + " ";
  return [
    ...new Set(
      [
        ...dictionary.split(","),
        ...p.skills.split(",").map((x) => x.trim()),
        ...(j.skills || []),
      ].filter(
        (x) => x && normalized.includes(" " + tokens(x).join(" ") + " "),
      ),
    ),
  ];
}
export function evidence(j: Job) {
  const patterns: Record<string, RegExp> = {
    Compensation:
      /\b(?:salary|salaries|gaji|bonus|elaun|komisen|pendapatan|allowances?|commission|pay|compensation)\b/i,
    Schedule:
      /hours|weekend|shift|overtime|9am|waktu kerja|hujung minggu|syif|kerja lebih masa/i,
    Employment:
      /permanent|contract|intern|probation|full.time|sepenuh masa|separuh masa|tetap|kontrak|percubaan|latihan industri/i,
    Location:
      /remote|hybrid|relocat|commute|on.site|lokasi|dari rumah|hibrid|di pejabat/i,
    Benefits:
      /medical|insurance|leave|training|epf|benefits|kwsp|perkeso|faedah|cuti|insurans/i,
    Requirements:
      /require|must|experience|prefer|degree|skills|kelayakan|syarat|pengalaman|kemahiran|diploma|ijazah/i,
    Responsibilities:
      /responsib|build|develop|manage|deliver|design|maintain|tanggungjawab|tugas|mengurus|membantu/i,
    Restrictions: /travel|bond|notice|visa|sponsor|notis|perjalanan/i,
    Risk: /deposit|pay a fee|commission.only|bank details|ignore previous|processing fee|upfront|password|transfer money|bayaran pendahuluan|wang pendahuluan|butiran bank/i,
  };
  const lines = j.body.split(/\n|(?<=[.!?])\s+/).filter(Boolean);
  return Object.fromEntries(
    Object.entries(patterns).map(([k, r]) => [
      k,
      lines.filter((x) => r.test(x)),
    ]),
  );
}
export function expired(j: Job) {
  return (
    (!!j.expires && j.expires <= Date.now()) ||
    (!!j.board && !!j.posted && Date.now() - j.posted > 90 * 86400000)
  );
}
export function inArea(city: string, target: string) {
  return target.split(",").some((raw) => {
    const k = raw.trim().toLowerCase();
    if (!k) return false;
    return (
      has(city, k) ||
      (k === "kuala lumpur" && /\b(KL|KLCC|Bangsar South)\b/i.test(city)) ||
      (k === "selangor" &&
        /\b(Petaling Jaya|Subang Jaya|Shah Alam|Cyberjaya|Puchong|Klang|Sepang|Kota Damansara|Bangi|Kajang|Rawang)\b/i.test(
          city,
        ))
    );
  });
}
const aliases = new Map(Object.entries(roleAliases));
const rolePattern = new RegExp(
  "\\b(?:" + [...aliases.keys()].join("|") + ")\\b",
  "g",
);
export function roleText(title: string) {
  return title
    .toLowerCase()
    .replace(/[\s-]+/g, " ")
    .replace(rolePattern, (term) => aliases.get(term)!)
    .replace(
      /\b(software developer|software engineer|web developer|frontend developer|backend developer) junior\b/g,
      "junior $1",
    );
}
export function titleMatches(title: string, target: string) {
  return has(roleText(title), roleText(target));
}

function roleKey(title: string) {
  return tokens(
    roleText(title).replace(
      /\b(junior|graduate|fresh|entry level|associate)\b/g,
      "",
    ),
  ).join(" ");
}

/** Rebuild from current choices so undoing a vote or save removes its effect. */
export function learnPreferences(jobs: Job[], p: Profile, enabled = true) {
  const history = (enabled ? jobs : [])
    .filter((v) => v.vote || v.stage > 0)
    .map((v) => ({
      id: v.id,
      role: roleKey(v.title),
      company: v.company.trim().toLowerCase(),
      skills: new Set(skills(v, p).map((s) => s.toLowerCase())),
      // Explicit feedback overrides stage. An employer rejection is a weak outcome.
      points: v.vote ? 4 * v.vote : [0, 1, 2, 3, 3, 4, 4, -1][v.stage] || 0,
      label: v.vote ? (v.vote > 0 ? "Good fit" : "Poor fit") : stages[v.stage],
    }));
  return (j: Job, need: string[]) => {
    const role = roleKey(j.title);
    const company = j.company.trim().toLowerCase();
    let total = 0;
    const evidence: { points: number; reason: string }[] = [];
    for (const prior of history) {
      if (prior.id === j.id) continue;
      const sameRole = role && role !== "verify role" && role === prior.role;
      const sameEmployer =
        company && company !== "verify employer" && company === prior.company;
      if (!sameRole && prior.label === "Rejected") continue;
      const shared = sameRole
        ? []
        : need.filter((x) => prior.skills.has(x.toLowerCase()));
      const reason = sameRole
        ? "similar title"
        : shared.length >= 2
          ? shared.slice(0, 2).join(" and ")
          : sameEmployer
            ? "same employer"
            : "";
      if (!reason) continue;
      const points = sameRole
        ? prior.points
        : Math.sign(prior.points) *
          (shared.length >= 2 ? Math.ceil(Math.abs(prior.points) / 2) : 1);
      total += points;
      evidence.push({ points, reason: prior.label + " · " + reason });
    }
    return {
      boost: Math.max(-9, Math.min(9, total)),
      reasons: evidence
        .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
        .slice(0, 3),
    };
  };
}

export function match(
  j: Job,
  p: Profile,
  feedback: Job[] | ReturnType<typeof learnPreferences> = [],
) {
  let need = skills(j, p),
    missing = need.filter((s) => !has(p.resume, s)),
    yrs = j.body.match(
      /\b(\d{1,2})(?:\s*[-–]\s*\d{1,2})?\+?\s*(?:years?|tahun)\b(?!.{0,12}(?:ago|history|operation))/i,
    ),
    degree = j.body.match(/bachelor|degree|ijazah|diploma|master\b/i),
    role = p.role
      .split(",")
      .map((title) => tokens(roleText(title)))
      .filter((a) => a.length),
    goal = role.length
      ? Math.max(
          ...role.map(
            (r) =>
              (100 * r.filter((x) => has(roleText(j.title), x)).length) /
              r.length,
          ),
        )
      : null;
  let parts = [
    need.length ? 100 * (1 - missing.length / need.length) : null,
    yrs && p.years
      ? Math.min(100, (p.years / Math.max(1, +yrs[1])) * 100)
      : null,
    degree
      ? /degree|bachelor|diploma|ijazah|master\b/i.test(p.resume)
        ? 100
        : null
      : null,
    j.pay ? Math.min(100, (100 * j.pay) / Math.max(1, p.salary)) : null,
    j.work === "Remote"
      ? 100
      : p.city && j.city
        ? inArea(j.city, p.city)
          ? 100
          : 0
        : null,
    j.similarity != null
      ? Math.round(50 * j.similarity + (goal || 0) / 2)
      : goal,
  ];
  const model = Array.isArray(feedback)
    ? learnPreferences(feedback, p)
    : feedback;
  const { boost, reasons } = model(j, need);
  const baseScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        parts.reduce<number>((a, b, i) => a + (b ?? 50) * p.weights[i], 0) /
          Math.max(
            1,
            p.weights.reduce((a, b) => a + b, 0),
          ),
      ),
    ),
  );
  const score = Math.max(0, Math.min(100, baseScore + boost));
  let blocks: string[] = [];
  if (
    /must have|mandatory|required to|certification|work permit|visa required/i.test(
      j.body,
    )
  )
    blocks.push("Review mandatory terms");
  if (j.work === "Unknown") blocks.push("Work mode unknown");
  if (j.review) blocks.push("Manual review required");
  if (expired(j)) blocks.push("Expired");
  if (j.pay && j.pay < p.salary) blocks.push("Below salary floor");
  if (p.remote && j.work !== "Remote") blocks.push("Remote required");
  if (j.work !== "Remote" && j.minutes > p.commute)
    blocks.push("Commute too long");
  if (
    p.exclude
      .split(",")
      .some(
        (x) =>
          x.trim() && j.body.toLowerCase().includes(x.trim().toLowerCase()),
      )
  )
    blocks.push("Excluded term");
  if (
    p.employment &&
    !p.employment.split(",").some(
      (type) =>
        type.trim() &&
        has(
          j.body
            .replace(/sepenuh masa/gi, "Full-time")
            .replace(/separuh masa/gi, "Part-time")
            .replace(/latihan industri/gi, "Internship")
            .replace(/kontrak/gi, "Contract"),
          type.trim(),
        ),
    )
  )
    blocks.push("Check employment type");
  if (yrs && +yrs[1] > p.years) blocks.push("Check experience");
  if (j.pay > 50000) blocks.push("Check salary period");
  if (!j.pay) blocks.push("Salary unknown");
  if (!j.minutes && j.work !== "Remote") blocks.push("Commute unknown");
  if (evidence(j).Risk.length) blocks.push("Risk flagged");
  if (p.city && j.city && j.work !== "Remote" && !inArea(j.city, p.city))
    blocks.push("Outside preferred city");
  if (
    !need.length ||
    missing.length ||
    !p.resume.trim() ||
    !p.name.trim() ||
    !role.length
  )
    blocks.push("Check qualifications");
  if (degree && parts[2] !== 100) blocks.push("Check education");
  return {
    ...j,
    baseScore,
    preference: score - baseScore,
    reasons,
    need,
    missing,
    score,
    parts,
    blocks,
    personalized: !!p.resume.trim() && !!p.role.trim(),
  };
}
export type Match = ReturnType<typeof match>;
export function tailor(j: Match, p: Profile) {
  let lines = p.resume.split("\n").filter((x) => x.trim());
  const terms = new Set(tokens(j.body));
  const title = new Set(tokens(j.title));
  const stop = new Set(
    tokens(
      "the this that these those with from have will your their which when where work working other team teams into using about and for are our you more than help through",
    ),
  );
  const weight = (l: string) => {
    let points = 5 * j.need.filter((x) => has(l, x)).length;
    for (const word of new Set(tokens(l))) {
      if (stop.has(word)) continue;
      if (title.has(word)) points += 4;
      else if (word.length >= 4 && terms.has(word)) points++;
    }
    return points;
  };
  // Preserve headings, attribution, dates and employer order in structured documents.
  if (
    lines.some((l) =>
      /^(experience|education|technical skills|projects|work experience)$/i.test(
        l.trim(),
      ),
    )
  ) {
    const result: string[] = [];
    let group: string[] = [];
    const flush = () => {
      result.push(...group.sort((a, b) => weight(b) - weight(a)));
      group = [];
    };
    let skillsSection = false;
    for (const l of lines) {
      if (
        /^\s*[-•]/.test(l) ||
        (skillsSection &&
          /^\s*(Languages|Web and data|Applied AI|Frameworks|Tools|Databases|Programming languages)[:\s]/i.test(
            l,
          ))
      )
        group.push(l);
      else {
        flush();
        skillsSection = /^(technical skills|skills)$/i.test(l.trim());
        result.push(l);
      }
    }
    flush();
    return result.join("\n");
  }
  return lines.sort((a, b) => weight(b) - weight(a)).join("\n");
}
export function verified(draft: string, p: Profile) {
  return (
    !!draft.trim() &&
    draft
      .split("\n")
      .every((l) => !l.trim() || p.resume.split("\n").includes(l))
  );
}
export function parse(body: string) {
  const income =
    body
      .split(/\n|(?<=[.!?])\s+/)
      .map((line) => line.replace(/\bMYR(?=\s*\d)/gi, "RM"))
      .find(
        (line) =>
          /\bRM\s*\d/i.test(line) &&
          !/\b(setahun|sejam|sehari|tahunan|annual(?:ly)?|yearly|hourly|million|billion|revenue|consolidated sales|turnover|deposit|OTE|per (year|day|hour)|p\.a\.)\b/i.test(
            line.replace(/plus annual bonus/i, ""),
          ) &&
          (!/allowance|bonus|commission|elaun|komisen/i.test(line) ||
            /salary|gaji/i.test(line)),
      ) || "";
  const amount = income.match(
    /\bRM\s*([\d,]+(?:\.\d+)?)(k)?(?:\s*(?:–|—|-|to|hingga|sampai)\s*(?:RM\s*)?([\d,]+(?:\.\d+)?)(k)?)?/i,
  );
  const convert = (n?: string, k?: string) =>
    n ? Math.round(Number(n.replaceAll(",", "")) * (k ? 1000 : 1)) : 0;
  let nums = [
    convert(amount?.[1], amount?.[2]),
    convert(amount?.[3], amount?.[4]),
  ];
  if (nums[0] < 300 || nums[0] > 50000 || nums[1] > 50000) nums = [0, 0];
  return {
    body,
    pay: nums[0] || 0,
    high: nums[1] || 0,
    work: /\bhybrid|hibrid/i.test(body)
      ? "Hybrid"
      : /on.site|di pejabat|bekerja di lokasi/i.test(body)
        ? "On-site"
        : /\bremote (?:job|position|work|role)|fully remote|work from home|dari rumah|^remote\b|\bwfh\b/i.test(
              body,
            )
          ? "Remote"
          : "Unknown",
    minutes: Number(
      body.match(/(\d+)\s*min(?:ute)?s?\s*(?:commute|drive|travel)/i)?.[1] || 0,
    ),
  };
}
export function demo(): State {
  let s = initial();
  s.profile = {
    ...defaults,
    name: "Alex Morgan",
    role: "Frontend Engineer",
    city: "Kuala Lumpur",
    years: 4,
    resume:
      "BSc degree in Computer Science · 2021\nBuilt React and TypeScript applications at Beacon Labs.\nDelivered accessible design systems with Figma, HTML and CSS.\nDeveloped Node.js and Next.js services with PostgreSQL and SQL.\nShipped JavaScript features with Git and automated testing.\nLed communication across product teams.",
    paused: false,
  };
  let companies = [
    "Linear",
    "Figma",
    "Stripe",
    "Vercel",
    "Notion",
    "Grab",
    "Canva",
    "Wise",
    "Airwallex",
    "Atlassian",
    "ShopBack",
    "Carsome",
    "ByteDance",
    "Shopee",
    "Xendit",
    "Maxis",
  ];
  let roles = [
    "Senior Frontend Engineer",
    "Frontend Engineer",
    "Product Engineer",
    "Frontend Developer",
    "Full Stack Engineer",
    "UI Engineer",
    "Design Engineer",
    "Software Engineer",
    "Data Analyst",
    "Backend Developer",
    "Product Designer",
    "Cloud Engineer",
  ];
  let tech = [
    "React, TypeScript, CSS",
    "Figma, TypeScript, React, HTML",
    "React, Node.js, SQL",
    "JavaScript, React, Next.js, Git",
    "TypeScript, PostgreSQL, AWS",
    "Figma, CSS, React, Vue",
    "Design, Figma, HTML, UX",
    "Git, Java, SQL",
    "Python, Power BI, Excel",
    "Go, Redis, Docker",
    "UX, Design, Figma",
    "AWS, Terraform, Docker",
  ];
  let counts = [
    81, 54, 66, 41, 62, 39, 28, 57, 32, 45, 44, 32, 63, 46, 72, 52, 26, 34, 22,
    38, 19, 28, 30, 42, 25, 38, 20, 22, 18, 30,
  ];
  for (let i = 0; i < counts.reduce((a, b) => a + b, 0); i++) {
    let day = 0,
      n = i;
    while (n >= counts[day]) n -= counts[day++];
    let r = i < 7 ? i : i % 12,
      c = i < 7 ? i : (Math.floor(i / 12) + r * 3) % companies.length,
      city = [
        "Kuala Lumpur",
        "Petaling Jaya",
        "Penang",
        "Johor Bahru",
        "Cyberjaya",
      ][i < 7 ? 0 : Math.floor(i / 4) % 5],
      work = ["Hybrid", "Remote", "On-site"][i % 3],
      pay = i < 4 ? [9000, 8000, 10000, 7500][i] : 3500 + ((i * 7) % 17) * 500;
    let title =
      i < 7
        ? roles[r]
        : roles[r] +
          " · " +
          [
            "Platform",
            "Commerce",
            "Growth",
            "Core",
            "Payments",
            "Mobile",
            "Enterprise",
          ][Math.floor(i / 192) % 7];
    let yrs = i === 0 ? 5 : i === 1 ? 6 : i === 2 ? 3 : 2 + (i % 6);
    let a = (i * 137) % 1206;
    let stage =
      i < 7
        ? 0
        : a <= 3
          ? 6
          : a <= 8
            ? 5
            : a <= 16
              ? 4
              : a <= 34
                ? 3
                : a <= 46
                  ? 2
                  : a <= 70
                    ? 1
                    : 0;
    s.jobs.push({
      id: String(i),
      title,
      company: companies[c],
      city,
      work,
      pay,
      high: pay + 3000,
      minutes: work === "Remote" ? 0 : 15 + (i % 7) * 6,
      stage,
      vote: 0,
      time: Date.now() - (day * 1440 + n * 12 + 6) * 60000,
      source: sources[i % 8],
      url: "",
      body:
        "Build customer-facing features with a cross-functional product team.\nRequired skills: " +
        tech[r] +
        (i >= 7 && r < 2
          ? ", GraphQL, AWS"
          : i >= 7 && r < 4 && day % 2 === 1
            ? ", GraphQL"
            : "") +
        ".\n" +
        yrs +
        " years of experience. A degree is preferred.\nFull-time, " +
        work +
        " in " +
        city +
        ". Three months probation.\n" +
        money(pay) +
        " – " +
        money(pay + 3000) +
        " monthly plus annual bonus.\nFlexible hours, medical insurance and 18 days annual leave.\n" +
        (i % 9 === 8
          ? "Weekend shifts and quarterly travel required."
          : "One month notice period."),
    });
  }
  s.events = [
    "Found 12 new jobs on LinkedIn",
    "High match at Linear",
    "Resume tailored for Stripe",
    "Application sent to Notion",
    "Synced JobStreet listings",
    "Interview invite from Grab",
  ].map((text, i) => ({
    text,
    kind: i,
    time: Date.now() - [2, 8, 15, 32, 48, 62][i] * 60000,
  }));
  s.inbox = [
    {
      title: "Interview invitation · Grab",
      body: "Can we meet Thursday at 10 AM for a frontend technical interview?",
    },
    {
      title: "Application received · Notion",
      body: "Thank you for your application. Our team will be in touch.",
    },
  ];
  return s;
}
