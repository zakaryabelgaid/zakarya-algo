import { spawnSync } from "node:child_process";
import { materializeLessons } from "./materialize-lessons.mjs";

await materializeLessons();

const env = {
  ...process.env,
  BS_CONTENT_DIR: "src/content-build/lessons",
};

function run(command, args) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env,
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(process.execPath, ["node_modules/astro/astro.js", "build"]);
run(process.execPath, ["node_modules/pagefind/lib/runner/bin.cjs", "--site", ".vercel/output/static"]);
