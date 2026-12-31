import assert from "node:assert/strict";
import {
  defaults,
  Job,
  learnPreferences,
  match,
  parse,
  titleMatches,
} from "../lib/engine";

const profile = {
  ...defaults,
  role: "Software Engineer",
  city: "Selangor",
  name: "Tester",
  resume: "Python",
  years: 1,
};
const post: Job = {
  ...parse(
    "Sepenuh masa. Gaji RM4,200 hingga RM5,500 sebulan. Hibrid. Python dan SQL.",
  ),
  id: "target",
  title: "Jurutera Perisian Junior",
  company: "New",
  city: "Shah Alam",
  stage: 0,
  vote: 0,
  source: "Hiredly",
  url: "",
  time: 1,
};
assert.equal(post.work, "Hybrid");
assert.deepEqual([post.pay, post.high], [4200, 5500]);
assert.equal(match(post, profile).parts[5], 100);
assert(titleMatches(post.title, "Junior Software Engineer"));
assert(titleMatches("Junior Software Engineer", "Jurutera Perisian"));
assert.equal(parse("Kerja dari rumah. Gaji RM44000 setahun.").pay, 0);
assert.equal(parse("WFH").work, "Remote");

const history = (stage: number, vote = 0): Job => ({
  ...post,
  id: "prior",
  title: "Software Engineer",
  company: "Other",
  stage,
  vote,
});
const rate = (jobs: Job[], enabled = true) =>
  match(post, profile, learnPreferences(jobs, profile, enabled));
assert.equal(rate([]).preference, 0);
assert.equal(rate([history(0)]).preference, 0);
assert.equal(rate([history(1)]).preference, 1);
assert.equal(rate([history(3)]).preference, 3);
assert.equal(rate([history(7)]).preference, -1);
assert.equal(rate([history(3, -1)]).preference, -4);
assert.equal(rate([history(7, 1)]).preference, 4);
assert.equal(rate([{ ...history(1), id: post.id }]).preference, 0);
assert.equal(rate([history(3)], false).score, rate([]).score);
assert.equal(
  rate([history(1), history(3)]).reasons[0].reason,
  "Applied · similar title",
);
assert.equal(rate([{ ...history(3), title: "Data Analyst" }]).preference, 2);
assert.equal(
  rate([{ ...history(3), title: "Accountant", body: "Finance" }]).preference,
  0,
);
assert.equal(
  rate([
    { ...history(3), title: "Accountant", body: "Finance", company: "New" },
  ]).preference,
  1,
);
for (const vote of [1, -1]) {
  const many = Array.from({ length: 16 }, (_, i) => ({
    ...history(3, vote),
    id: String(i),
  }));
  const result = rate(many);
  assert.equal(result.preference, 9 * vote);
  assert.equal(result.reasons.length, 3);
  assert.deepEqual(result.blocks, rate([]).blocks);
}
console.log(
  "Bilingual titles, salary, work mode and adaptive ranking checks passed.",
);
