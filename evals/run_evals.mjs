// Use `npm run eval` (Vitest ground-truth suite in evals/groundTruth.eval.test.ts).
import { spawnSync } from "node:child_process";

const res = spawnSync("npm", ["run", "eval"], { stdio: "inherit" });
process.exit(res.status ?? 1);
