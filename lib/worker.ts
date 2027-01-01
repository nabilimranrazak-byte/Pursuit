import {
  titleMatches,
  learnPreferences,
  initial,
  match,
  parse,
  tailor,
  verified,
  State,
  Job,
} from "./engine";
import { readFileSync } from "node:fs";
const input = JSON.parse(readFileSync(0, "utf8"));
const state: State = input.state || initial();
const preferences = learnPreferences(
  state.jobs,
  state.profile,
  state.adaptive !== false,
);
const get = (j: Job) => match(j, state.profile, preferences);
function shortlist() {
  const p = state.profile;
  const hard = [
    "Expired",
    "Risk flagged",
    "Excluded term",
    "Remote required",
    "Commute too long",
    "Outside preferred city",
    "Check salary period",
  ];
  const role = p.role
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const matches = state.jobs
    .filter(
      (j) =>
        j.stage < 2 &&
        j.vote >= 0 &&
        !j.sent &&
        !j.versions?.length &&
        !state.health?.[j.board || ""]?.error &&
        (p.years >= 3 ||
          !/\b(senior|lead|manager|director|staff|principal|head of|sr|intern|internship|kanan|ketua|pengurus|pengarah|latihan industri)\b/i.test(
            j.title,
          ) ||
          role.some(
            (k) =>
              /\b(senior|lead|manager|director|staff|principal|head of|sr|intern|internship|kanan|ketua|pengurus|pengarah|latihan industri)\b/i.test(
                k,
              ) && titleMatches(j.title, k),
          )) &&
        role.some((k) => titleMatches(j.title, k)) &&
        (!j.pay || Math.max(j.high, j.pay) >= p.salary),
    )
    .map(get)
    .filter(
      (m) =>
        m.personalized &&
        m.score >= p.min &&
        !m.blocks.some((b) => hard.includes(b)),
    )
    .sort(
      (a, b) =>
        b.score - a.score || (b.posted || b.time) - (a.posted || a.time),
    );
  const seen = new Set<string>();
  return matches
    .filter((j) => {
      const key =
        j.company === "Verify employer"
          ? j.url || j.id
          : [j.company, j.title, j.city].join("|").toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((m) => ({
      id: m.id,
      draft:
        m.partial || m.review || !m.need.some((x) => !m.missing.includes(x))
          ? ""
          : tailor(m, p),
    }));
}
const output = input.agent
  ? shortlist()
  : input.listings
    ? input.listings.map((j: Job) => ({ ...parse(j.body), ...j }))
    : input.state
      ? state.jobs
          .map((j) => {
            let m = get(j);
            return {
              id: j.id,
              score: m.score,
              preference: m.preference,
              blocks: m.blocks,
              draft: tailor(m, state.profile),
              verified: verified(j.versions?.at(-1) || "", state.profile),
            };
          })
          .sort((a, b) => b.score - a.score)
      : initial();
process.stdout.write(JSON.stringify(output));
