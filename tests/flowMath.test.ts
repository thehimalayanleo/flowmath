import { describe, expect, it } from "vitest";
import {
  synthesizeFlowMathMove,
  synthesizeModularClockProof,
} from "../convex/lib/flowMath";
import { auditLeanSource } from "../convex/lib/leanGate";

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

  it("injects sorry cleanly when asked to test auto-decomposition", () => {
    const out = synthesizeFlowMathMove(
      "inject sorry",
      "theorem t (n : Nat) : n = n := by\n  omega\n"
    );
    expect(out.kind).toBe("inject_sorry");
    expect(auditLeanSource(out.leanCode).hasSorry).toBe(true);
  });
});
