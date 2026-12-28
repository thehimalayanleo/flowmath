import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const HOME = homedir();

const LEAN_CANDIDATES = [
  process.env.LEAN_BIN,
  join(HOME, ".elan", "bin", "lean"),
  "lean",
].filter((x): x is string => Boolean(x));

const LAKE_CANDIDATES = [
  process.env.LAKE_BIN,
  join(HOME, ".elan", "bin", "lake"),
  "lake",
].filter((x): x is string => Boolean(x));

const MATHLIB_DIR_CANDIDATES = [
  process.env.MATHLIB_LAKE_DIR,
  join(HOME, ".gemini", "antigravity", "scratch", "icml-robustness-privacy", "lean"),
  join(HOME, ".gemini", "antigravity", "scratch", "orthogonal-pursuit-net", "lean"),
].filter((x): x is string => Boolean(x));

function resolveBin(candidates: string[], fallbackName: string): string | null {
  for (const bin of candidates) {
    if (bin === fallbackName) {
      const probe = spawnSync("which", [fallbackName], { encoding: "utf8" });
      if (probe.status === 0 && probe.stdout.trim()) return probe.stdout.trim();
    } else if (existsSync(bin)) {
      return bin;
    }
  }
  return null;
}

function resolveMathlibDir(): string | null {
  for (const dir of MATHLIB_DIR_CANDIDATES) {
    if (existsSync(join(dir, ".lake", "packages", "mathlib"))) {
      return dir;
    }
  }
  return null;
}

interface LeanKernelOut {
  available: boolean;
  ok: boolean;
  mathlibActive: boolean;
  exitCode: number;
  output: string;
  durationMs: number;
}

function runLeanKernel(leanCode: string): LeanKernelOut {
  const needsMathlib = /^\s*import\s+Mathlib\b/m.test(leanCode);
  const mathlibDir = needsMathlib ? resolveMathlibDir() : null;
  const lakeBin = needsMathlib ? resolveBin(LAKE_CANDIDATES, "lake") : null;
  const leanBin = resolveBin(LEAN_CANDIDATES, "lean");

  if (!leanCode.trim()) {
    return {
      available: Boolean(leanBin),
      ok: false,
      mathlibActive: false,
      exitCode: 1,
      output: "Empty Lean source.",
      durationMs: 0,
    };
  }

  if (needsMathlib && (!mathlibDir || !lakeBin)) {
    return {
      available: false,
      ok: false,
      mathlibActive: false,
      exitCode: 1,
      output: "Mathlib Lake cache not found on this machine.",
      durationMs: 0,
    };
  }

  if (!needsMathlib && !leanBin) {
    return {
      available: false,
      ok: false,
      mathlibActive: false,
      exitCode: -1,
      output: "Local lean binary not found.",
      durationMs: 0,
    };
  }

  const dir = mkdtempSync(join(tmpdir(), "flowmath-lean-"));
  const file = join(dir, "Main.lean");
  writeFileSync(file, leanCode, "utf8");
  const t0 = Date.now();
  try {
    const run =
      needsMathlib && mathlibDir && lakeBin
        ? spawnSync(lakeBin, ["env", "lean", file], {
            cwd: mathlibDir,
            encoding: "utf8",
            timeout: 60000,
          })
        : spawnSync(leanBin!, [file], {
            encoding: "utf8",
            timeout: 30000,
          });
    const combined = `${run.stdout || ""}${run.stderr || ""}`.trim();
    return {
      available: true,
      ok: run.status === 0 && !run.error,
      mathlibActive: Boolean(needsMathlib && mathlibDir),
      exitCode: run.status ?? -1,
      output:
        combined ||
        (needsMathlib
          ? "Mathlib + Lean 4 kernel exited 0 (no errors)."
          : "Lean 4 kernel exited 0 (no errors)."),
      durationMs: Date.now() - t0,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function readJsonBody<T>(req: NodeJS.ReadableStream): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as T);
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function localKernelVerifierPlugin(): Plugin {
  return {
    name: "flowmath-local-kernel-verifier",
    configureServer(server) {
      // 1. Live Lean 4 + Mathlib + Python 3 verification
      server.middlewares.use("/api/verify", async (req, res, next) => {
        if (req.method !== "POST") {
          next();
          return;
        }

        try {
          const body = await readJsonBody<{
            leanCode?: string;
            falsifierCode?: string;
            timeoutSec?: number;
          }>(req);

          const timeoutMs = Math.min(
            Math.max((body.timeoutSec ?? 5) * 1000, 1000),
            10000
          );

          const leanKernel =
            typeof body.leanCode === "string" && body.leanCode.trim()
              ? runLeanKernel(body.leanCode)
              : {
                  available: false,
                  ok: true,
                  mathlibActive: false,
                  exitCode: 0,
                  output: "No Lean code provided.",
                  durationMs: 0,
                };

          let pythonKernel = {
            available: false,
            ok: true,
            timedOut: false,
            exitCode: 0,
            output: "No Python falsifier code provided.",
            durationMs: 0,
          };

          if (
            typeof body.falsifierCode === "string" &&
            body.falsifierCode.trim()
          ) {
            const t0 = Date.now();
            const run = spawnSync("python3", ["-c", body.falsifierCode], {
              encoding: "utf8",
              timeout: timeoutMs,
            });
            const timedOut =
              (run.error as NodeJS.ErrnoException | undefined)?.code ===
              "ETIMEDOUT";
            const combined = `${run.stdout || ""}${run.stderr || ""}`.trim();
            pythonKernel = {
              available: true,
              ok: run.status === 0 && !run.error,
              timedOut,
              exitCode: run.status ?? -1,
              output: timedOut
                ? `Python falsifier timed out after ${timeoutMs}ms.`
                : combined || "Python falsifier exited 0.",
              durationMs: Date.now() - t0,
            };
          }

          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ leanKernel, pythonKernel }));
        } catch (err) {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : String(err),
            })
          );
        }
      });

      // 2. Multi-round Kernel-Verified Auto-Repair Loop
      server.middlewares.use("/api/repair", async (req, res, next) => {
        if (req.method !== "POST") {
          next();
          return;
        }

        try {
          const body = await readJsonBody<{ leanCode?: string }>(req);
          const original = (body.leanCode ?? "").trim();
          const attempts: Array<{
            round: number;
            strategy: string;
            ok: boolean;
            durationMs: number;
            errorSnippet?: string;
          }> = [];

          const hasHole = /\b(sorry|admit)\b/.test(original);
          const hasMathlib = /^\s*import\s+Mathlib\b/m.test(original);
          const mathlibReady = Boolean(resolveMathlibDir());

          const replaceTarget = (code: string, tactic: string): string => {
            if (/\b(sorry|admit)\b/.test(code)) {
              return code.replace(/\b(sorry|admit)\b[^\n]*/g, tactic);
            }
            const lines = code.split("\n");
            for (let i = lines.length - 1; i >= 0; i -= 1) {
              if (lines[i].trim() && !lines[i].trim().startsWith("--")) {
                lines[i] = `  ${tactic}`;
                break;
              }
            }
            return lines.join("\n");
          };

          const strategies: Array<{ name: string; build: () => string }> = [
            { name: "tactic: omega", build: () => replaceTarget(original, "omega") },
            { name: "tactic: rfl", build: () => replaceTarget(original, "rfl") },
            { name: "tactic: decide", build: () => replaceTarget(original, "decide") },
            { name: "tactic: simp", build: () => replaceTarget(original, "simp") },
          ];

          if (mathlibReady) {
            const ringStrategy = {
              name: "Mathlib: ring",
              build: () => {
                const patched = replaceTarget(original, "ring");
                return hasMathlib
                  ? patched
                  : `import Mathlib.Tactic.Ring\n\n${patched}`;
              },
            };
            if (hasMathlib) {
              strategies.unshift(ringStrategy);
            } else {
              strategies.push(ringStrategy);
            }
          }

          let repairedCode: string | null = null;
          let round = 0;

          for (const st of strategies) {
            round += 1;
            const candidate = st.build();
            if (/\b(sorry|admit)\b/.test(candidate)) continue;
            const k = runLeanKernel(candidate);
            const verified = k.available && k.ok;
            attempts.push({
              round,
              strategy: st.name,
              ok: verified,
              durationMs: k.durationMs,
              errorSnippet: verified ? undefined : k.output.split("\n")[0],
            });
            if (!k.available) {
              break;
            }
            if (verified) {
              repairedCode = candidate;
              break;
            }
          }

          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              repaired: Boolean(repairedCode),
              hadHole: hasHole,
              repairedCode,
              attempts,
            })
          );
        } catch (err) {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : String(err),
            })
          );
        }
      });
    },
  };
}

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? "/flowmath/" : "/",
  plugins: [react(), tailwindcss(), localKernelVerifierPlugin()],
});
