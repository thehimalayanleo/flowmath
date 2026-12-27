import { describe, expect, it } from "vitest";
import {
  auditLeanSource,
  matchesObstruction,
  stripLeanComments,
} from "../convex/lib/leanGate";
import { STARTER_WORKSPACES } from "../convex/lib/starters";

describe("auditLeanSource", () => {
  it("rejects real sorry tactics with clear diagnostics", () => {
    const src = `
theorem demo (n : Nat) : n = n := by
  sorry
`;
    const res = auditLeanSource(src);
    expect(res.passed).toBe(false);
    expect(res.hasSorry).toBe(true);
    expect(res.diagnostics.some((d) => d.code === "SORRY_FOUND")).toBe(true);
  });

  it("rejects admit tactics", () => {
    const src = `
theorem demo (n : Nat) : n = n := by
  admit
`;
    const res = auditLeanSource(src);
    expect(res.passed).toBe(false);
    expect(res.hasAdmit).toBe(true);
  });

  it("ignores sorry and admit inside line and block comments", () => {
    const src = `
-- This comment mentions sorry and admit safely.
/- Nested /- sorry -/ block comment -/
theorem clean_proof (n : Nat) : n + 0 = n := by
  rfl
`;
    expect(stripLeanComments(src)).not.toContain("sorry");
    const res = auditLeanSource(src);
    expect(res.passed).toBe(true);
    expect(res.hasSorry).toBe(false);
    expect(res.theorems).toEqual(["clean_proof"]);
  });

  it("rejects custom axiom declarations", () => {
    const src = `
axiom magic_shortcut : False
theorem boom : False := magic_shortcut
`;
    const res = auditLeanSource(src);
    expect(res.passed).toBe(false);
    expect(res.customAxioms).toEqual(["magic_shortcut"]);
  });

  it("rejects empty Lean source gracefully", () => {
    const res = auditLeanSource("   \n  ");
    expect(res.passed).toBe(false);
    expect(res.diagnostics[0]?.code).toBe("EMPTY_SOURCE");
  });
});

describe("matchesObstruction", () => {
  it("blocks ideas matching an obstruction pattern", () => {
    const hit = matchesObstruction("Let's check float approximation to sqrt(2)", [
      {
        title: "Pure floating-point approximation",
        pattern: "float, decimal, size only",
        witness: "99/70",
        reason: "Floats cannot prove irrationality.",
      },
    ]);
    expect(hit).not.toBeNull();
    expect(hit?.witness).toBe("99/70");
  });
});

describe("STARTER_WORKSPACES hygiene", () => {
  it("provides 7 valid Lean starters with zero Erdos references", () => {
    expect(STARTER_WORKSPACES.length).toBe(7);
    for (const ws of STARTER_WORKSPACES) {
      const serialized = JSON.stringify(ws).toLowerCase();
      expect(serialized).not.toContain("erdos");
      expect(serialized).not.toContain("erdős");
      const audit = auditLeanSource(ws.leanCode);
      expect(audit.passed).toBe(true);
      expect(audit.hasSorry).toBe(false);
    }
  });
});
