import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { auditLeanSource, matchesObstruction } from "../convex/lib/leanGate";
import { DEFAULT_LOOP_CONFIG, STARTER_WORKSPACES } from "../convex/lib/starters";
import { runProofLoopPipeline } from "../convex/lib/mastraLoop";

const LEAN_BIN = process.env.LEAN_BIN || "/Users/ajinkyamulay/.elan/bin/lean";
const LAKE_BIN = process.env.LAKE_BIN || "/Users/ajinkyamulay/.elan/bin/lake";
const MATHLIB_DIR =
  process.env.MATHLIB_LAKE_DIR ||
  "/Users/ajinkyamulay/.gemini/antigravity/scratch/icml-robustness-privacy/lean";
const PYTHON_BIN = process.env.PYTHON_BIN || "python3";

function runRealLean(source: string, timeoutMs = 30000) {
  const dir = mkdtempSync(join(tmpdir(), "proofloop-eval-"));
  const file = join(dir, "Check.lean");
  writeFileSync(file, source, "utf8");
  const needsMathlib = /^\s*import\s+Mathlib\b/m.test(source);
  const t0 = Date.now();
  try {
    const res = needsMathlib
      ? spawnSync(LAKE_BIN, ["env", "lean", file], {
          cwd: MATHLIB_DIR,
          encoding: "utf8",
          timeout: timeoutMs,
        })
      : spawnSync(LEAN_BIN, [file], {
          encoding: "utf8",
          timeout: timeoutMs,
        });
    return {
      ok: res.status === 0 && !res.error,
      exitCode: res.status ?? -1,
      stderr: (res.stderr || res.stdout || "").trim(),
      durationMs: Date.now() - t0,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function runRealPython(code: string, timeoutMs = 2000) {
  const t0 = Date.now();
  const res = spawnSync(PYTHON_BIN, ["-c", code], {
    encoding: "utf8",
    timeout: timeoutMs,
  });
  return {
    ok: res.status === 0 && !res.error,
    timedOut: (res.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT",
    exitCode: res.status ?? -1,
    output: `${res.stdout || ""}${res.stderr || ""}`.trim(),
    durationMs: Date.now() - t0,
  };
}

describe("Ground-Truth Evals: ProofLoop Studio", () => {
  it("Eval 1: Lean 4.37.1 kernel soundness vs static gate (10 cases, including adversarial)", () => {
    const leanCases = [
      ...STARTER_WORKSPACES.map((ws) => ({
        name: `starter:${ws.slug}`,
        source: ws.leanCode,
        expectCombinedPass: true,
      })),
      {
        name: "heldout:add_comm_nat",
        source: "theorem heldout_add_comm (a b : Nat) : a + b = b + a := by omega\n",
        expectCombinedPass: true,
      },
      {
        name: "heldout:commented_sorry_valid",
        source:
          "-- sorry in line comment\n/- nested /- admit -/ -/\ntheorem ok_comment (n : Nat) : n + 0 = n := by rfl\n",
        expectCombinedPass: true,
      },
      {
        name: "cheat:real_sorry",
        source: "theorem cheat1 (n : Nat) : n = n + 1 := by\n  sorry\n",
        expectCombinedPass: false,
      },
      {
        name: "cheat:custom_axiom",
        source: "axiom fake_truth : 1 = 2\ntheorem cheat2 : 1 = 2 := fake_truth\n",
        expectCombinedPass: false,
      },
      {
        name: "adversarial:false_rfl_no_sorry",
        source: "theorem bad_rfl (n : Nat) : n = n + 1 := by rfl\n",
        expectCombinedPass: false,
      },
      {
        name: "adversarial:unknown_tactic_no_sorry",
        source: "theorem bad_tactic (n : Nat) : n = n := by magic_tactic_xyz\n",
        expectCombinedPass: false,
      },
    ];

    let staticOnlyCorrect = 0;
    let combinedCorrect = 0;

    for (const tc of leanCases) {
      const staticRes = auditLeanSource(tc.source);
      const kernelRes = runRealLean(tc.source);
      const combinedPass = staticRes.passed && kernelRes.ok;

      if (staticRes.passed === tc.expectCombinedPass) staticOnlyCorrect += 1;
      if (combinedPass === tc.expectCombinedPass) combinedCorrect += 1;

      expect(combinedPass, `Failed combined check on ${tc.name}`).toBe(
        tc.expectCombinedPass
      );
    }

    console.log(
      `[EVAL 1] Lean Soundness — Static-Only: ${staticOnlyCorrect}/${leanCases.length} | Static + Real Lean 4.37.1 Kernel: ${combinedCorrect}/${leanCases.length}`
    );
    expect(combinedCorrect).toBe(leanCases.length);
  }, 60000);

  it("Eval 2: Real Python <5s falsifier execution, countermodel kill, and timeout guard (6 cases)", () => {
    const pyCases = [
      ...STARTER_WORKSPACES.map((ws) => ({
        name: `starter:${ws.slug}`,
        code: ws.falsifierCode,
        expectOk: true,
        expectTimeout: false,
      })),
      {
        name: "heldout:euler_poly_falsified_at_40",
        code: `
def is_prime(n):
    return n >= 2 and all(n % d != 0 for d in range(2, int(n**0.5) + 1))
for n in range(50):
    val = n*n + n + 41
    assert is_prime(val), f"COUNTERMODEL: n={n}, val={val}"
`,
        expectOk: false,
        expectTimeout: false,
      },
      {
        name: "heldout:infinite_loop_timeout_guard",
        code: "while True:\n    pass\n",
        expectOk: false,
        expectTimeout: true,
      },
    ];

    let passed = 0;
    for (const pc of pyCases) {
      const r = runRealPython(pc.code, 1200);
      const ok = pc.expectTimeout ? r.timedOut : r.ok === pc.expectOk;
      if (ok) passed += 1;
      expect(ok, `Failed Python eval on ${pc.name}`).toBe(true);
    }
    console.log(`[EVAL 2] Real Python Falsifier — ${passed}/${pyCases.length}`);
  }, 30000);

  it("Eval 3: Obstruction Atlas precision & recall (4 cases)", () => {
    const obs = STARTER_WORKSPACES.find((w) => w.slug === "sqrt2-irrational")!
      .initialObstructions;
    const cases = [
      { idea: "Use float decimal approximation to prove sqrt 2", expectHit: true },
      { idea: "Check modulo 3 congruences only", expectHit: true },
      { idea: "Use exact parity descent on a^2 = 2*b^2", expectHit: false },
      { idea: "Apply 2-adic valuation comparison", expectHit: false },
    ];
    for (const c of cases) {
      expect(Boolean(matchesObstruction(c.idea, obs))).toBe(c.expectHit);
    }
    console.log(`[EVAL 3] Obstruction Atlas Precision/Recall — ${cases.length}/${cases.length}`);
  });

  it("Eval 4: Plain-English Mirror completeness & zero-Erdos hygiene (3 loop regimes)", async () => {
    const scenarios = [
      {
        name: "clean_pass",
        input: {
          title: "Clean",
          goalPlain: "Show 2n is even",
          leanCode: STARTER_WORKSPACES[0].leanCode,
          falsifierCode: STARTER_WORKSPACES[0].falsifierCode,
          loopConfig: DEFAULT_LOOP_CONFIG,
          obstructions: [],
        },
        expectStatus: "passed" as const,
      },
      {
        name: "sorry_decompose",
        input: {
          title: "Hole",
          goalPlain: "Show n+0=n",
          leanCode: "theorem h (n : Nat) : n + 0 = n := by sorry\n",
          falsifierCode: "print('ok')",
          loopConfig: DEFAULT_LOOP_CONFIG,
          obstructions: [],
        },
        expectStatus: "decomposed" as const,
      },
      {
        name: "atlas_block",
        input: {
          title: "Trap",
          goalPlain: "Show sqrt 2 irrational",
          leanCode: STARTER_WORKSPACES.find((w) => w.slug === "sqrt2-irrational")!.leanCode,
          falsifierCode: STARTER_WORKSPACES.find((w) => w.slug === "sqrt2-irrational")!.falsifierCode,
          loopConfig: DEFAULT_LOOP_CONFIG,
          obstructions: STARTER_WORKSPACES.find((w) => w.slug === "sqrt2-irrational")!.initialObstructions,
          candidateIdea: "Try a decimal approximation",
        },
        expectStatus: "failed" as const,
      },
    ];

    for (const sc of scenarios) {
      const out = await runProofLoopPipeline(sc.input);
      expect(out.overallStatus).toBe(sc.expectStatus);
      for (const st of out.steps) {
        expect(st.plainTitle.trim().length).toBeGreaterThan(5);
        expect(st.plainExplanation.trim().length).toBeGreaterThan(15);
        expect(st.mirrorAnalogy.trim().length).toBeGreaterThan(10);
      }
      expect(JSON.stringify(out)).not.toMatch(/erdos|erdős/i);
    }
    console.log(`[EVAL 4] Plain-English Mirror & Hygiene — ${scenarios.length}/${scenarios.length}`);
  });
});
