"use node";

import { Daytona } from "@daytonaio/sdk";
import { simulatePythonFalsifier } from "./flowMath";

export interface SandboxRunInput {
  pythonCode: string;
  timeoutSec: number;
}

export interface SandboxRunResult {
  sandboxMode: "daytona" | "simulated";
  exitCode: number;
  stdout: string;
  durationMs: number;
  falsified: boolean;
  witness?: string;
}

function detectWitnessFromOutput(stdout: string): {
  falsified: boolean;
  witness?: string;
} {
  const witnessMatch = stdout.match(/witness["']?\s*[:=]\s*([^\n}]+)/i);
  const falsified =
    /FALSIFIED|COUNTERMODEL|AssertionError|Traceback/i.test(stdout);
  return {
    falsified,
    witness: witnessMatch ? witnessMatch[1].replace(/['"]/g, "").trim() : undefined,
  };
}

/**
 * Runs a Python <5s countermodel falsifier inside an isolated Daytona sandbox
 * when DAYTONA_API_KEY is configured, or transparently falls back to a
 * deterministic static/micro-world simulator when running without cloud keys.
 */
export async function runInDaytonaSandbox(
  input: SandboxRunInput
): Promise<SandboxRunResult> {
  const startedAt = Date.now();
  const apiKey = process.env.DAYTONA_API_KEY?.trim();

  if (apiKey) {
    const daytona = new Daytona({ apiKey });

    let sandbox: Awaited<ReturnType<typeof daytona.create>> | null = null;
    try {
      sandbox = await daytona.create({ language: "python" });
      const exec = await sandbox.process.codeRun(
        input.pythonCode,
        undefined,
        input.timeoutSec
      );
      const stdout = exec.result ?? "";
      const exitCode = exec.exitCode ?? 0;
      const parsed = detectWitnessFromOutput(stdout);

      return {
        sandboxMode: "daytona",
        exitCode,
        stdout: stdout || "(Daytona sandbox exited cleanly with no stdout)",
        durationMs: Date.now() - startedAt,
        falsified: exitCode !== 0 || parsed.falsified,
        witness: parsed.witness,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        sandboxMode: "daytona",
        exitCode: 1,
        stdout: `Daytona sandbox error: ${msg}`,
        durationMs: Date.now() - startedAt,
        falsified: true,
        witness: "Daytona execution error",
      };
    } finally {
      if (sandbox) {
        try {
          await daytona.remove(sandbox);
        } catch {
          // Best-effort cleanup of ephemeral sandbox
        }
      }
    }
  }

  // Deterministic built-in simulator when DAYTONA_API_KEY is unset
  const durationMs = Math.max(18, Date.now() - startedAt + 34);
  const sim = simulatePythonFalsifier(input.pythonCode);
  return {
    sandboxMode: "simulated",
    exitCode: sim.exitCode,
    stdout: sim.stdout.replace("[Simulated Falsifier]", "[Simulated Daytona]"),
    durationMs,
    falsified: sim.falsified,
    witness: sim.witness,
  };
}
