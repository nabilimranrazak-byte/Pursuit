import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
const server = spawn("python", [
  "-m",
  "http.server",
  "4180",
  "--directory",
  "out",
  "--bind",
  "127.0.0.1",
]);
let b;
try {
  b = await chromium.launch({ channel: "chrome" });
  const page = await b.newPage({
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
  });
  await page.goto("http://127.0.0.1:4180");
  await page.locator(".metric").first().waitFor();
  let frames = [];
  async function capture() {
    await page.waitForTimeout(2000);
    frames.push(await page.screenshot());
  }
  await capture();
  await page.locator(".top .titleLink").first().click();
  await capture();
  await page.getByText("Tailor resume", { exact: true }).click();
  await capture();
  for (let name of [
    "Applications",
    "Career Intelligence",
    "Skill Graph",
    "Autopilot",
    "Command Center",
  ]) {
    await page.getByRole("button", { name, exact: true }).first().click();
    await capture();
  }
  let ff = spawn(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-framerate",
      "1/3",
      "-i",
      "-",
      "-vf",
      "fps=24,format=yuv420p",
      "-c:v",
      "libx264",
      "-threads",
      "3",
      "-crf",
      "19",
      "-movflags",
      "+faststart",
      "docs/tour.mp4",
    ],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  for (let frame of frames) ff.stdin.write(frame);
  ff.stdin.end();
  if ((await once(ff, "exit"))[0]) throw Error("encode");
} finally {
  await b?.close();
  server.kill();
}
