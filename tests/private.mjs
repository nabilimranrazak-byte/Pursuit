import { chromium } from "playwright";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const home = mkdtempSync(join(tmpdir(), "pursuit-"));
const server = spawn(
  "python",
  [
    "-m",
    "uvicorn",
    "backend.main:app",
    "--host",
    "127.0.0.1",
    "--port",
    "4181",
  ],
  {
    env: {
      ...process.env,
      DATABASE_URL: "",
      GOOGLE_REFRESH_TOKEN: "",
      ENABLE_EMAIL: "no",
      PURSUIT_HOME: home,
    },
    stdio: "inherit",
  },
);
let b;
try {
  b = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
  const page = await b.newPage();
  const base = "http://127.0.0.1:4181";
  for (let i = 0; i < 40; i++) {
    if (
      await fetch(base)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await page.waitForTimeout(400);
  }
  await page.goto(base);
  await page.getByText("Local workspace").waitFor({ timeout: 10000 });
  await page.getByRole("button", { name: "Job Explorer" }).click();
  await page.getByText("Import job", { exact: true }).click();
  await page.fill("[name=title]", "Frontend Developer");
  await page.fill("[name=company]", "Test");
  await page.fill("[name=body]", "Remote full-time React. RM5000 per month.");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByText("Frontend Developer", { exact: true }).waitFor();
  await page.reload();
  await page.locator(".metric").first().waitFor();
  assert.equal(await page.locator(".metric strong").first().innerText(), "1");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const sample = await b.newPage();
  await sample.setContent(
    "<p>Resume parser sample</p><p>JavaScript engineer</p>",
  );
  const pdf = await sample.pdf();
  await sample.close();
  await click("Settings");
  await page.locator('input[accept=".json"]').setInputFiles({
    name: "fixture.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        installed: {
          client_id: "fixture-test.apps.googleusercontent.com",
          client_secret: "fake-test-credential",
        },
      }),
    ),
  });
  await page.getByRole("button", { name: "Connect read-only Gmail" }).waitFor();
  const auth = await page.request.post(base + "/api/google/connect", {
    headers: { "X-Pursuit": "local" },
    data: {},
  });
  const consentURL = new URL((await auth.json()).url);
  assert.equal(
    consentURL.searchParams.get("scope"),
    "https://www.googleapis.com/auth/gmail.readonly",
  );
  const sync = await page.request.post(base + "/api/google/sync", {
    headers: { "X-Pursuit": "local" },
    data: {},
  });
  assert.equal(sync.status(), 409);
  console.log(
    "Local client setup, read-only request and pending consent checks passed.",
  );
  await page.locator('input[accept*=".pdf"]').setInputFiles({
    name: "sample.pdf",
    mimeType: "application/pdf",
    buffer: pdf,
  });
  await page.waitForFunction(
    () =>
      document.querySelector("textarea")?.value.includes("JavaScript engineer"),
    null,
    { timeout: 12000 },
  );
  await page.getByLabel("Full name").fill("Sample Tester");
  await page.getByLabel("Target role").fill("Frontend Developer");
  await page
    .locator("textarea")
    .fill("Built React applications.\nPerformed software testing.");
  await click("Save changes");
  await page.getByText("Preferences saved", { exact: true }).waitFor();
  await click("Autopilot");
  await click("Start agent");
  await page.locator(".agentBox article").first().waitFor({ timeout: 12000 });
  await page.getByText("Preview résumé draft").click();
  assert(
    (await page.locator(".agentBox pre").innerText()).includes("Built React"),
  );
  await click("Pause agent");
  await page.getByRole("button", { name: "Start agent" }).waitFor();
  await click("Start agent");
  await page.getByRole("button", { name: "Pause agent" }).waitFor();
  await click("Move to Prepared");
  await page.locator(".agentBox article").waitFor({ state: "hidden" });
  const after = await (
    await page.request.get(base + "/api/state", {
      headers: { "X-Pursuit": "local" },
    })
  ).json();
  assert(
    after.locked &&
      !after.delivery &&
      after.jobs[0].stage === 2 &&
      after.jobs[0].versions.length === 1,
  );
  console.log("Review agent start, pause, draft and manual approval passed.");
  await click("Resume Studio");
  await click("Save version");
  await page.getByText("Restore version 1").waitFor();
  const downloaded = page.waitForEvent("download");
  await click("DOCX");
  const doc = await downloaded;
  assert.equal(await doc.failure(), null);
  assert((await page.pdf()).length > 1000);
  await click("Review submission");
  await page.getByText("Export the document and apply manually.").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("textarea").fill("Unsupported statement");
  assert(await page.getByRole("button", { name: "DOCX" }).isDisabled());
  console.log("Document exports, review, verification and persistence passed.");
  console.log("Private build saved and reloaded a job in isolated SQLite");
  execFileSync(
    "python",
    [
      "-c",
      `from main import examples, simulated
from discovery import publish
from storage import Match
from dataclasses import replace
post = next(iter(examples("threads")))
malay = replace(next(iter(examples("LinkedIn"))), title="Pembangun Frontend", raw_text="Jawatan kosong. Graduan baharu dialu-alukan.")
assert publish([Match(1, post, simulated(post)),Match(2,malay,simulated(malay))]) == 2`,
    ],
    { env: { ...process.env, DATABASE_URL: "", PURSUIT_HOME: home } },
  );
  await page.reload();
  await click("Scanner leads · 2");
  assert.equal(
    await page.getByLabel("Source", { exact: true }).inputValue(),
    "Scanner",
  );
  await page
    .getByText("Junior Software Developer", { exact: true })
    .first()
    .click();
  await page.getByText("Scanner lead · 94% confidence").first().waitFor();
  assert.equal(await page.getByText(/Gmail alert · partial/).count(), 0);
  await click("Complete listing");
  assert.equal(
    await page.locator('select[name="source"]').inputValue(),
    "threads",
  );
  assert.equal(
    await page.locator('input[name="url"]').inputValue(),
    "https://example.org/jobs/threads",
  );
  console.log("Scanner import, filter, evidence and completion form passed.");
  await page.keyboard.press("Escape");
  await page.getByLabel("Search jobs").fill("Frontend Developer");
  await page.getByText("Pembangun Frontend", { exact: true }).first().click();
  await page.getByText(/Feedback adjustment \+2 points/).waitFor();
  await page.getByText("What influenced this score?").click();
  await page.getByText(/Prepared · similar title/).waitFor();
  await page.keyboard.press("Escape");
  await click("Settings");
  await page.getByLabel("Adaptive matching").click();
  await page.getByText("Adaptive matching updated", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("Adaptive matching").isChecked(), false);
  await page.reload();
  await click("Scanner leads · 2");
  await page.getByText("Pembangun Frontend", { exact: true }).first().click();
  await page.getByText(/Adaptive matching is off/).waitFor();
  console.log(
    "Bilingual search, ranking explanation and persistent opt-out passed.",
  );
} finally {
  await b?.close();
  server.kill();
}
