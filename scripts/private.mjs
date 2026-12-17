import { cpSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
const cwd = resolve("private/build");
mkdirSync(cwd, { recursive: true });
for (const file of [
  "app",
  "lib",
  "tsconfig.json",
  "package.json",
  "next.config.mjs",
  "postcss.config.mjs",
])
  cpSync(file, resolve(cwd, file), { recursive: true });
let result = spawnSync(
  process.execPath,
  [resolve("node_modules/next/dist/bin/next"), "build", "--webpack"],
  {
    cwd,
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_PRIVATE: "1",
      PAGES_PATH: "",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
);
process.exitCode = result.status ?? 1;
