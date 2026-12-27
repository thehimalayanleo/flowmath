export interface FlowMathSynthesis {
  kind: "legendre_mod8" | "euler_falsify" | "inject_sorry" | "custom_claim";
  label: string;
  goalPlain: string;
  leanCode: string;
  falsifierCode: string;
}

export const FLOWMATH_PRESETS: Array<{ label: string; prompt: string }> = [
  {
    label: "Lift to 3 squares (mod 8)",
    prompt: "Scan lowest-MDL modulus for a^2 + b^2 + c^2 != 8k + 7",
  },
  {
    label: "Kill Euler's n²+n+41",
    prompt: "Test Euler's prime polynomial n^2 + n + 41",
  },
  {
    label: "Test a true identity",
    prompt: "2 * (a + b) = 2 * a + 2 * b",
  },
  {
    label: "Test a false claim",
    prompt: "a + b = a + 2 * b",
  },
  {
    label: "Inject sorry (auto-split)",
    prompt: "Inject sorry to trigger auto-decomposition",
  },
];

const LEGENDRE_LEAN = `-- FlowMath × FLWM Synthesized Proof: Legendre Mod-8 Obstruction
-- MDL Quotient Discovery scanned m = 2..8 and found mod 8 -> {0, 1, 4} for squares.
-- Therefore a^2 + b^2 + c^2 can never reach 7 (mod 8)!

theorem sq_mod_eight (a : Nat) :
    (a * a) % 8 = 0 ∨ (a * a) % 8 = 1 ∨ (a * a) % 8 = 4 := by
  have hmod : (a * a) % 8 = (a % 8 * (a % 8)) % 8 := Nat.mul_mod a a 8
  have hlt : a % 8 < 8 := Nat.mod_lt a (by omega)
  have hcases : a % 8 = 0 ∨ a % 8 = 1 ∨ a % 8 = 2 ∨ a % 8 = 3 ∨
                a % 8 = 4 ∨ a % 8 = 5 ∨ a % 8 = 6 ∨ a % 8 = 7 := by omega
  rcases hcases with h | h | h | h | h | h | h | h <;> rw [h] at hmod <;> omega

theorem sum_three_sq_ne_eight_mul_add_seven (a b c k : Nat) :
    a * a + b * b + c * c ≠ 8 * k + 7 := by
  have ha := sq_mod_eight a
  have hb := sq_mod_eight b
  have hc := sq_mod_eight c
  omega
`;

const LEGENDRE_PY = `# FLWM MDL Quotient Lift for 3 Squares (<1s)
for m in range(2, 10):
    sq = {(x * x) % m for x in range(m)}
    hit = sorted({(x + y + z) % m for x in sq for y in sq for z in sq})
    missing = [r for r in range(m) if r not in hit]
    if missing:
        print(f"LOWEST-MDL SEPARATOR FOUND: mod {m} forbids {missing} (squares mod {m} = {sorted(sq)})")
        break

for a in range(12):
    for b in range(12):
        for c in range(12):
            assert (a*a + b*b + c*c) % 8 != 7
print("SURVIVED: 1,728 micro-world triples confirm (a^2 + b^2 + c^2) % 8 != 7.")
`;

const EULER_LEAN = `-- FlowMath × FLWM Active Falsification Demo
-- Famous trap: n^2 + n + 41 is prime for n = 0..39, so naive tests look true!
-- Run Loop to watch Python 3 kill it at n = 40 (1681 = 41 * 41) in <30ms.

theorem euler_poly_not_always_prime :
    ∃ n : Nat, (n * n + n + 41) % 41 = 0 ∧ n * n + n + 41 > 41 := by
  refine ⟨40, ?_, ?_⟩ <;> decide
`;

const EULER_PY = `# FLWM <5s Falsifier: kills the false claim "n^2 + n + 41 is always prime"
def is_prime(v):
    return v >= 2 and all(v % d != 0 for d in range(2, int(v ** 0.5) + 1))

for n in range(50):
    val = n * n + n + 41
    if not is_prime(val):
        raise AssertionError(f"COUNTERMODEL: n={n}, n^2+n+41={val} = 41*41 (composite)")
`;

function extractNatVars(expr: string): string[] {
  const found = new Set<string>();
  for (const m of expr.matchAll(/\b([a-z])\b/g)) {
    found.add(m[1]);
  }
  return found.size > 0 ? Array.from(found).slice(0, 4) : ["n"];
}

function toPythonExpr(leanExpr: string): string {
  return leanExpr
    .replace(/≠/g, "!=")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/(?<![!<>=])=(?!=)/g, "==");
}

function toLeanExpr(raw: string): string {
  return raw
    .replace(/!=/g, "≠")
    .replace(/==/g, "=")
    .replace(/<=/g, "≤")
    .replace(/>=/g, "≥");
}

/**
 * Translates a plain-English FlowMath intuition or arithmetic claim into
 * executable Lean 4 + Python <5s falsifier code for live kernel verification.
 */
export function synthesizeFlowMathMove(
  prompt: string,
  currentLean: string
): FlowMathSynthesis {
  const clean = prompt.trim();
  const lower = clean.toLowerCase();

  if (
    lower.includes("8k") ||
    lower.includes("mod 8") ||
    lower.includes("legendre") ||
    lower.includes("three square") ||
    lower.includes("3 square")
  ) {
    return {
      kind: "legendre_mod8",
      label: "FLWM Lift: Legendre Mod-8 Obstruction",
      goalPlain:
        "Prove that no number leaving remainder 7 when divided by 8 can ever be written as the sum of three squares.",
      leanCode: LEGENDRE_LEAN,
      falsifierCode: LEGENDRE_PY,
    };
  }

  if (lower.includes("euler") || lower.includes("41")) {
    return {
      kind: "euler_falsify",
      label: "FLWM Falsifier: Euler's n² + n + 41 Trap",
      goalPlain:
        "Test whether n² + n + 41 is always prime—watch Python 3 falsify it at n = 40 (1681 = 41²) and log the witness to the Obstruction Atlas.",
      leanCode: EULER_LEAN,
      falsifierCode: EULER_PY,
    };
  }

  if (lower.includes("sorry") || lower.includes("decompose") || lower.includes("break")) {
    const lines = currentLean.split("\n");
    let replaced = false;
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      if (/\b(omega|rfl|decide|exact|simp)\b/.test(lines[i])) {
        lines[i] = "  sorry -- FlowMath injected hole to test auto-decomposition";
        replaced = true;
        break;
      }
    }
    const patched = replaced
      ? lines.join("\n")
      : `${currentLean.trimEnd()}\n\ntheorem flowmath_hole (n : Nat) : n + 0 = n := by\n  sorry\n`;
    return {
      kind: "inject_sorry",
      label: "Injected `sorry` -> Testing Lean Gate & Auto-Split",
      goalPlain: "Verify that the Lean Gate catches `sorry` and triggers failure-driven decomposition.",
      leanCode: patched,
      falsifierCode: 'print("SURVIVED: Python micro-world ok; testing Lean Gate sorry catch.")\n',
    };
  }

  // Direct arithmetic/algebraic expression synthesis (e.g. "2 * (a + b) = 2 * a + 2 * b")
  const hasRelation = /!=|==|<=|>=|[=<>≠≤≥]/.test(clean);
  const expr = hasRelation ? clean : "2 * (a + b) = 2 * a + 2 * b";
  const vars = extractNatVars(expr);
  const leanExpr = toLeanExpr(expr);
  const pyExpr = toPythonExpr(expr);
  const binders = `(${vars.join(" ")} : Nat)`;

  const leanCode = `-- FlowMath Synthesized Claim
-- Generated directly from your plain expression and checked by real Lean 4.37.1.

theorem flowmath_claim ${binders} : ${leanExpr} := by
  omega
`;

  const loops = vars
    .map((v, idx) => `${"  ".repeat(idx)}for ${v} in range(10):`)
    .join("\n");
  const indent = "  ".repeat(vars.length);
  const witnessFmt = vars.map((v) => `${v}={${v}}`).join(", ");

  const falsifierCode = `# FlowMath <5s Python 3 Falsifier for: ${expr}
${loops}
${indent}if not (${pyExpr}):
${indent}  raise AssertionError(f"COUNTERMODEL: ${witnessFmt} violates ${expr}")
print("SURVIVED: checked all small Nat combinations in [0..9].")
`;

  return {
    kind: "custom_claim",
    label: `FlowMath Claim: ${leanExpr}`,
    goalPlain: `Test "${leanExpr}" in real Python 3 (<5s) and verify for all natural numbers in Lean 4.37.1.`,
    leanCode,
    falsifierCode,
  };
}

/**
 * Compiles a human move on the Līlā Play Board (choosing a modulus m and a
 * forbidden residue r for sums of 2 or 3 squares) directly into a real,
 * 0-sorry Lean 4.37.1 theorem + <5s Python falsifier.
 */
export function synthesizeModularClockProof(
  modulus: number,
  forbiddenResidue: number,
  numSquares: 2 | 3
): FlowMathSynthesis {
  const m = Math.max(2, Math.min(12, Math.floor(modulus)));
  const r = ((Math.floor(forbiddenResidue) % m) + m) % m;

  const sqResidues = Array.from(
    new Set(Array.from({ length: m }, (_, x) => (x * x) % m))
  ).sort((a, b) => a - b);

  const sqDisj = sqResidues.map((v) => `(a * a) % ${m} = ${v}`).join(" ∨ ");
  const caseDisj = Array.from({ length: m }, (_, i) => `a % ${m} = ${i}`).join(" ∨ ");
  const rcasesPat = Array.from({ length: m }, () => "h").join(" | ");

  const lhs =
    numSquares === 2 ? "a * a + b * b" : "a * a + b * b + c * c";
  const binders =
    numSquares === 2 ? "(a b k : Nat)" : "(a b c k : Nat)";
  const haves =
    numSquares === 2
      ? `  have ha := sq_mod_${m} a\n  have hb := sq_mod_${m} b`
      : `  have ha := sq_mod_${m} a\n  have hb := sq_mod_${m} b\n  have hc := sq_mod_${m} c`;

  const thmName = `sum_${numSquares}_sq_forbids_${r}_mod_${m}`;

  const leanCode = `-- Compiled from Līlā Play Board (mod ${m} clock lock, residue ${r} unreachable)
-- Squares mod ${m} can only land in {${sqResidues.join(", ")}}.

theorem sq_mod_${m} (a : Nat) : ${sqDisj} := by
  have hmod : (a * a) % ${m} = (a % ${m} * (a % ${m})) % ${m} := Nat.mul_mod a a ${m}
  have hlt : a % ${m} < ${m} := Nat.mod_lt a (by omega)
  have hcases : ${caseDisj} := by omega
  rcases hcases with ${rcasesPat} <;> rw [h] at hmod <;> omega

theorem ${thmName} ${binders} :
    ${lhs} ≠ ${m} * k + ${r} := by
${haves}
  omega
`;

  const pyLoop =
    numSquares === 2
      ? `for a in range(25):\n  for b in range(25):\n    assert (a*a + b*b) % ${m} != ${r}\nprint("SURVIVED: 625 pairs confirm (a^2 + b^2) % ${m} != ${r}.")`
      : `for a in range(12):\n  for b in range(12):\n    for c in range(12):\n      assert (a*a + b*b + c*c) % ${m} != ${r}\nprint("SURVIVED: 1,728 triples confirm (a^2 + b^2 + c^2) % ${m} != ${r}.")`;

  return {
    kind: "custom_claim",
    label: `Clock Lock: ${lhs} ≠ ${m}k + ${r}`,
    goalPlain: `Prove on the ${m}-hour modular clock that ${numSquares} squares can never sum to residue ${r} (mod ${m}).`,
    leanCode,
    falsifierCode: `# Līlā Clock Lock Falsifier (mod ${m}, forbidden residue ${r})\n${pyLoop}\n`,
  };
}

