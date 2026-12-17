import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  p.setDefaultTimeout(16000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:8000");
  const btn = (name) => p.getByRole("button", { name, exact: true }).first();
  await p.locator(".metric").first().waitFor();
  await p.waitForTimeout(700);
  await p.screenshot({ path: "private/uat-dashboard.png" });
  console.log(
    await p.locator(".sourcebar").innerText(),
    await p.locator(".metric strong").allTextContents(),
  );
  await p.locator(".sourcebar button").first().click();
  assert((await p.locator(".directory .score").count()) >= 53);
  await p.keyboard.press("Escape");
  await btn("Job Explorer").click();
  await p.screenshot({ path: "private/v11-explorer.png" });
  assert((await p.locator(".providers button").count()) >= 10);
  await p.getByRole("button", { name: /Workable \d+/ }).click();
  assert((await p.locator(".listing").count()) > 0);
  await p.getByRole("button", { name: /All sites \d+/ }).click();
  await p.getByLabel("Location", { exact: true }).selectOption("Klang Valley");
  await p.getByText("Graduate & junior roles").click();
  await p.getByRole("button", { name: "Save search" }).click();
  await btn("Clear filters").click();
  await btn("My saved search").click();
  assert.equal(
    await p.getByLabel("Location", { exact: true }).inputValue(),
    "Klang Valley",
  );
  await btn("Clear filters").click();
  await p
    .getByLabel("Employer", { exact: true })
    .selectOption({ label: "Grab" });
  assert((await p.locator(".listing").count()) > 0);
  await p.locator(".titleLink").first().click();
  assert(
    (await p.locator(".modal a").first().getAttribute("href")).startsWith(
      "https://jobs.smartrecruiters.com/Grab/",
    ),
  );
  await p.keyboard.press("Escape");
  await p
    .getByLabel("Employer", { exact: true })
    .selectOption({ label: "CoinGecko" });
  await p.locator(".listing input").first().check();
  await p.locator(".listing input").nth(1).check();
  await btn("Compare (2/5)").click();
  assert.equal(await p.locator(".modal article").count(), 2);
  await p.keyboard.press("Escape");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(600);
  await p.screenshot({ path: "private/uat-mobile.png" });
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Live source, employer filters, link, comparison and mobile checks passed",
  );
} finally {
  await browser.close();
}
