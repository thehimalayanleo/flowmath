import { describe, expect, it } from "vitest";
import { runProofLoopPipeline } from "../convex/lib/mastraLoop";
import { DEFAULT_LOOP_CONFIG, STARTER_WORKSPACES } from "../convex/lib/starters";

describe("runProofLoopPipeline", () => {
  it("runs all 4 stages and passes on a clean starter workspace", async () => {
    const starter = STARTER_WORKSPACES[0];
    const res = await runProofLoopPipeline({
      title: starter.title,
      goalPlain: starter.goalPlain,
      leanCode: starter.leanCode,
      falsifierCode: starter.falsifierCode,
      loopConfig: DEFAULT_LOOP_CONFIG,
      obstructions: starter.initialObstructions,
    });

    expect(res.overallStatus).toBe("passed");
    expect(res.claimStatus).toBe("PROVED_LEAN");
    expect(res.sandboxMode).toBe("simulated");
    expect(res.steps.map((s) => s.stage)).toEqual([
      "PROPOSE",
      "FALSIFY",
      "DECOMPOSE",
      "LEAN_GATE",
    ]);
  });

  it("triggers failure-driven decomposition when Lean code contains sorry", async () => {
    const res = await runProofLoopPipeline({
      title: "Draft Theorem",
      goalPlain: "Show n + 0 = n",
      leanCode: "theorem draft (n : Nat) : n + 0 = n := by\n  sorry\n",
      falsifierCode: "print('SURVIVED')",
      loopConfig: DEFAULT_LOOP_CONFIG,
      obstructions: [],
    });

    expect(res.overallStatus).toBe("decomposed");
    expect(res.claimStatus).toBe("DECOMPOSED");
    expect(res.leanAudit.hasSorry).toBe(true);
    expect(res.steps.some((s) => s.stage === "DECOMPOSE" && s.status === "decomposed")).toBe(
      true
    );
    expect(res.steps.some((s) => s.stage === "LEAN_GATE" && s.status === "failed")).toBe(
      true
    );
  });

  it("stops immediately at Stage 1 when candidate hits an Obstruction Atlas rule", async () => {
    const starter = STARTER_WORKSPACES.find((w) => w.slug === "sqrt2-irrational")!;
    const res = await runProofLoopPipeline({
      title: starter.title,
      goalPlain: starter.goalPlain,
      leanCode: starter.leanCode,
      falsifierCode: starter.falsifierCode,
      loopConfig: DEFAULT_LOOP_CONFIG,
      obstructions: starter.initialObstructions,
      candidateIdea: "Try a decimal float approximation to show irrationality",
    });

    expect(res.overallStatus).toBe("failed");
    expect(res.claimStatus).toBe("FALSIFIED");
    expect(res.steps).toHaveLength(1);
    expect(res.steps[0]?.stage).toBe("PROPOSE");
    expect(res.steps[0]?.countermodelWitness).toContain("99/70");
  });
});
