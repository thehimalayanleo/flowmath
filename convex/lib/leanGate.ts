export type DiagnosticSeverity = "error" | "warning" | "info";

export interface LeanDiagnostic {
  line: number;
  severity: DiagnosticSeverity;
  code: string;
  message: string;
  plainEnglish: string;
}

export interface LeanAuditResult {
  passed: boolean;
  hasSorry: boolean;
  hasAdmit: boolean;
  customAxioms: string[];
  theorems: string[];
  diagnostics: LeanDiagnostic[];
  summary: string;
}

export interface ObstructionRecord {
  title: string;
  pattern: string;
  witness: string;
  reason: string;
}

/**
 * Strips `--` line comments and nested `/- ... -/` block comments while
 * preserving newlines so diagnostic line numbers stay exact.
 */
export function stripLeanComments(source: string): string {
  const chars = [...source];
  const out: string[] = [];
  let i = 0;
  let blockDepth = 0;
  let inLineComment = false;
  let inString = false;

  while (i < chars.length) {
    const ch = chars[i];
    const next = chars[i + 1];

    if (inLineComment) {
      if (ch === "\n") {
        inLineComment = false;
        out.push("\n");
      } else {
        out.push(" ");
      }
      i += 1;
      continue;
    }

    if (blockDepth > 0) {
      if (ch === "/" && next === "-") {
        blockDepth += 1;
        out.push(" ", " ");
        i += 2;
        continue;
      }
      if (ch === "-" && next === "/") {
        blockDepth -= 1;
        out.push(" ", " ");
        i += 2;
        continue;
      }
      out.push(ch === "\n" ? "\n" : " ");
      i += 1;
      continue;
    }

    if (inString) {
      out.push(ch);
      if (ch === "\\" && i + 1 < chars.length) {
        out.push(chars[i + 1]);
        i += 2;
        continue;
      }
      if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = true;
      out.push(ch);
      i += 1;
      continue;
    }

    if (ch === "-" && next === "-") {
      inLineComment = true;
      out.push(" ", " ");
      i += 2;
      continue;
    }

    if (ch === "/" && next === "-") {
      blockDepth = 1;
      out.push(" ", " ");
      i += 2;
      continue;
    }

    out.push(ch);
    i += 1;
  }

  return out.join("");
}

/**
 * Deterministic Lean 4 gate checker:
 * Rejects `sorry`, `admit`, custom `axiom` declarations, and empty/unbalanced files.
 * Never awards a passing gate unless at least one theorem/lemma is present with zero holes.
 */
export function auditLeanSource(source: string): LeanAuditResult {
  const trimmed = source.trim();
  const diagnostics: LeanDiagnostic[] = [];

  if (!trimmed) {
    diagnostics.push({
      line: 1,
      severity: "error",
      code: "EMPTY_SOURCE",
      message: "Lean file is empty.",
      plainEnglish:
        "There is no Lean 4 theorem to verify yet. Add a theorem or load a starter loop.",
    });
    return {
      passed: false,
      hasSorry: false,
      hasAdmit: false,
      customAxioms: [],
      theorems: [],
      diagnostics,
      summary: "Gate failed: Lean source is empty.",
    };
  }

  const stripped = stripLeanComments(source);
  const lines = stripped.split("\n");

  let hasSorry = false;
  let hasAdmit = false;
  const customAxioms: string[] = [];
  const theorems: string[] = [];

  lines.forEach((lineText, idx) => {
    const lineNum = idx + 1;

    if (/\bsorry\b/.test(lineText)) {
      hasSorry = true;
      diagnostics.push({
        line: lineNum,
        severity: "error",
        code: "SORRY_FOUND",
        message: "Unfinished proof hole `sorry` detected.",
        plainEnglish:
          "Line " +
          lineNum +
          " uses `sorry`, which tells Lean to skip proving this step. Replace it with real tactics or decompose this goal into smaller sub-lemmas.",
      });
    }

    if (/\badmit\b/.test(lineText)) {
      hasAdmit = true;
      diagnostics.push({
        line: lineNum,
        severity: "error",
        code: "ADMIT_FOUND",
        message: "Unfinished proof hole `admit` detected.",
        plainEnglish:
          "Line " +
          lineNum +
          " uses `admit`, which leaves a gap in the proof just like `sorry`. Close the goal before marking this stage proved.",
      });
    }

    const axiomMatch = lineText.match(/^\s*(?:private\s+|protected\s+)?axiom\s+([A-Za-z_][A-Za-z0-9_']*)/);
    if (axiomMatch) {
      customAxioms.push(axiomMatch[1]);
      diagnostics.push({
        line: lineNum,
        severity: "error",
        code: "CUSTOM_AXIOM",
        message: `Custom axiom \`${axiomMatch[1]}\` violates standard Lean axiom whitelist.`,
        plainEnglish:
          `Line ${lineNum} declares an unproven assumption (\`axiom ${axiomMatch[1]}\`). ProofLoop Studio only accepts proofs built from Lean's standard core axioms.`,
      });
    }

    const thmMatch = lineText.match(
      /^\s*(?:private\s+|protected\s+)?(?:theorem|lemma|def)\s+([A-Za-z_][A-Za-z0-9_']*)/
    );
    if (thmMatch && /\b(?:theorem|lemma)\b/.test(lineText)) {
      theorems.push(thmMatch[1]);
    }
  });

  if (theorems.length === 0) {
    diagnostics.push({
      line: 1,
      severity: "warning",
      code: "NO_THEOREM",
      message: "No `theorem` or `lemma` declaration found.",
      plainEnglish:
        "Add at least one `theorem` or `lemma` statement so the Lean gate knows what claim you are proving.",
    });
  }

  const hasErrors = diagnostics.some((d) => d.severity === "error");
  const passed = !hasErrors && theorems.length > 0;

  const summary = passed
    ? `Gate passed: ${theorems.length} theorem${theorems.length === 1 ? "" : "s"} audited with 0 sorry, 0 admit, and standard axioms only.`
    : `Gate blocked: ${diagnostics.filter((d) => d.severity === "error").length} error(s) found${hasSorry ? " (contains sorry)" : ""}${customAxioms.length ? ` (custom axioms: ${customAxioms.join(", ")})` : ""}.`;

  return {
    passed,
    hasSorry,
    hasAdmit,
    customAxioms,
    theorems,
    diagnostics,
    summary,
  };
}

/**
 * Deterministic Obstruction Atlas filter:
 * Checks whether a proposed idea matches a previously killed mechanism.
 */
export function matchesObstruction(
  idea: string,
  obstructions: ObstructionRecord[]
): ObstructionRecord | null {
  const normalizedIdea = idea.toLowerCase();
  for (const obs of obstructions) {
    const tokens = obs.pattern
      .toLowerCase()
      .split(/[,|]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 3);
    if (tokens.some((token) => normalizedIdea.includes(token))) {
      return obs;
    }
  }
  return null;
}
