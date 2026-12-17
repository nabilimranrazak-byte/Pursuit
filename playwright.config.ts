import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 90000,
  use: {
    channel: process.env.CI ? undefined : "chrome",
    baseURL: "http://127.0.0.1:4123",
    viewport: { width: 1440, height: 1000 },
  },
});
