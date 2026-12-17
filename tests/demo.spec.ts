import { test, expect } from "@playwright/test";
test("portfolio tour", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.url().includes("/api/")) errors.push(r.url());
  });
  await page.route("http://127.0.0.1:4123/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      path: "out" + (path === "/" ? "/index.html" : path),
    });
  });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).first();
  await expect(page.locator(".metric")).toHaveCount(4);
  await page.waitForTimeout(1900);
  await page.screenshot({ path: "docs/dashboard.png" });
  await page.locator(".top .titleLink").first().click();
  await button("Tailor resume").click();
  await button("Save version").click();
  await button("Review submission").click();
  await button("Simulate submission").click();
  await button("Applications").click();
  await expect(page.locator(".lane")).toHaveCount(7);
  await button("Job Explorer").click();
  await page.getByLabel("Compare job").first().check();
  await page.getByLabel("Compare job").nth(1).check();
  await button("Compare (2/5)").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  for (let screen of [
    "Career Intelligence",
    "Skill Graph",
    "Interview Lab",
    "Inbox",
    "AI Assistant",
    "Settings",
    "Autopilot",
    "AI Matches",
    "Command Center",
  ]) {
    await button(screen).click();
    await expect(page.locator("header b")).toHaveText(screen);
  }
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(4500);
  await page.screenshot({ path: "docs/mobile.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  expect(errors).toEqual([]);
});
