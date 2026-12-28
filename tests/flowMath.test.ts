import { describe, expect, it } from "vitest";
import {
  simulatePythonFalsifier,
  synthesizeFlowMathMove,
  synthesizeModularClockProof,
} from "../convex/lib/flowMath";
import { auditLeanSource } from "../convex/lib/leanGate";
import { STARTER_WORKSPACES } from "../convex/lib/starters";

describe("synthesizeModularClockProof", () => {
  it("compiles a custom mod-12 forbidden-residue lock into 0-sorry Lean 4", () => {
    const out = synthesizeModularClockProof(12, 11, 2);
    const audit = auditLeanSource(out.leanCode);
    expect(audit.passed).toBe(true);
    expect(audit.theorems).toContain("sum_2_sq_forbids_11_mod_12");
    expect(out.falsifierCode).toContain("% 12 != 11");
  });
});

describe("synthesizeFlowMathMove", () => {
  it("synthesizes Legendre mod-8 obstruction cleanly with zero sorry", () => {
    const out = synthesizeFlowMathMove("Scan mod 8 for three squares", "");
    expect(out.kind).toBe("legendre_mod8");
    const audit = auditLeanSource(out.leanCode);
    expect(audit.passed).toBe(true);
    expect(audit.theorems).toContain("sum_three_sq_ne_eight_mul_add_seven");
  });

  it("synthesizes Euler n^2+n+41 falsifier catching n=40", () => {
    const out = synthesizeFlowMathMove("Test Euler n^2+n+41", "");
    expect(out.kind).toBe("euler_falsify");
    expect(out.falsifierCode).toContain("COUNTERMODEL");
  });

  it("synthesizes a custom arithmetic Lean theorem + Python falsifier", () => {
    const out = synthesizeFlowMathMove("2 * (a + b) = 2 * a + 2 * b", "");
    expect(out.kind).toBe("custom_claim");
    expect(out.leanCode).toContain("(a b : Nat)");
    expect(out.falsifierCode).toContain("for a in range(10):");
    expect(out.falsifierCode).toContain("for b in range(10):");
  });

  it("injects sorry cleanly on both omega and Mathlib ring theorems", () => {
    const out = synthesizeFlowMathMove(
      "inject sorry",
      "theorem t (n : Nat) : n = n := by\n  omega\n"
    );
    expect(out.kind).toBe("inject_sorry");
    expect(auditLeanSource(out.leanCode).hasSorry).toBe(true);

    const mathlibOut = synthesizeFlowMathMove(
      "inject sorry",
      "import Mathlib.Tactic.Ring\ntheorem sq (a b : ℤ) : (a + b)^2 = a^2 + 2*a*b + b^2 := by\n  ring\n"
    );
    expect(mathlibOut.leanCode).not.toContain("flowmath_hole");
    expect(auditLeanSource(mathlibOut.leanCode).hasSorry).toBe(true);
  });

  it("strips prose prefixes and translates ^ to ** for Python falsifiers", () => {
    const out = synthesizeFlowMathMove("Prove that a^2 + b^2 = b^2 + a^2?", "");
    expect(out.leanCode).toContain(": a^2 + b^2 = b^2 + a^2 := by");
    expect(out.falsifierCode).toContain("a**2 + b**2 == b**2 + a**2");
  });
});

describe("simulatePythonFalsifier", () => {
  it("passes true FlowMath custom claims without false-positiving on guarded AssertionError", () => {
    const trueClaim = synthesizeFlowMathMove("2 * (a + b) = 2 * a + 2 * b", "");
    const res = simulatePythonFalsifier(trueClaim.falsifierCode);
    expect(res.falsified).toBe(false);
    expect(res.exitCode).toBe(0);
  });

  it("falsifies false FlowMath custom claims with an exact countermodel witness", () => {
    const falseClaim = synthesizeFlowMathMove("a + b = a + 2 * b", "");
    const res = simulatePythonFalsifier(falseClaim.falsifierCode);
    expect(res.falsified).toBe(true);
    expect(res.exitCode).toBe(1);
    expect(res.witness).toContain("a=0, b=1");
  });

  it("falsifies Euler n^2 + n + 41 at n = 40 rather than confusing it with Euclid 30031", () => {
    const euler = synthesizeFlowMathMove("Test Euler n^2+n+41", "");
    const res = simulatePythonFalsifier(euler.falsifierCode);
    expect(res.falsified).toBe(true);
    expect(res.witness).toContain("n=40");
    expect(res.witness).toContain("1681");
  });

  it("keeps Euclid's 30031 starter passing with the 59 * 509 witness", () => {
    const euclid = STARTER_WORKSPACES.find((w) => w.slug === "infinitude-primes")!;
    const res = simulatePythonFalsifier(euclid.falsifierCode);
    expect(res.falsified).toBe(false);
    expect(res.witness).toContain("30031");
  });
});
