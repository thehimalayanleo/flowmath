import type { LeanAuditResult, ObstructionRecord } from "./leanGate";

export type FollowUpAction =
  | { kind: "flowmath"; prompt: string }
  | { kind: "repair" }
  | { kind: "switch_play" }
  | { kind: "run_fleet" };

export interface FollowUpSuggestion {
  id: string;
  question: string;
  whyItHelps: string;
  action: FollowUpAction;
}

export interface AgentWorkerResult {
  id: string;
  name: string;
  role: string;
  status: "passed" | "failed" | "killed";
  durationMs: number;
  finding: string;
}

/**
 * Generates 3 context-aware, plain-English "What to do next?" follow-up questions
 * grounded in the current Lean audit, Obstruction Atlas, and proof state.
 */
export function generateFollowUpQuestions(ctx: {
  leanAudit: LeanAuditResult;
  obstructions: ObstructionRecord[];
  latestStatus: "running" | "passed" | "failed" | "decomposed";
  workspaceSlug: string;
}): FollowUpSuggestion[] {
  const { leanAudit, latestStatus, workspaceSlug } = ctx;

  if (leanAudit.hasSorry || leanAudit.hasAdmit) {
    return [
      {
        id: "repair-hole",
        question: "Can multi-round auto-repair close this `sorry` automatically?",
        whyItHelps:
          "Tests omega, rfl, decide, simp, and Mathlib ring against the real Lean 4 kernel.",
        action: { kind: "repair" },
      },
      {
        id: "fleet-split",
        question: "Run 3 parallel agents to hunt countermodels & invariants?",
        whyItHelps:
          "Dispatches Countermodel Hunter, MDL Lifter, and Lean Prover side-by-side.",
        action: { kind: "run_fleet" },
      },
      {
        id: "play-clock",
        question: "Check if a modular clock obstruction already solves this?",
        whyItHelps:
          "Opens the interactive Līlā board to test residue locks visually.",
        action: { kind: "switch_play" },
      },
    ];
  }

  if (latestStatus === "failed") {
    return [
      {
        id: "fleet-diagnose",
        question: "Why did this fail? Run 3 agents in parallel to diagnose.",
        whyItHelps:
          "Separates a false conjecture (countermodel) from a missing Lean tactic.",
        action: { kind: "run_fleet" },
      },
      {
        id: "repair-tactic",
        question: "Is it just a tactic mismatch? Try Auto-Repair.",
        whyItHelps:
          "Tries real Lean 4 + Mathlib tactics and only accepts exit=0 with 0 sorry.",
        action: { kind: "repair" },
      },
      {
        id: "lift-mod8",
        question: "Pivot to a stronger invariant (e.g., lift to mod 8 for 3 squares)?",
        whyItHelps:
          "Uses FLWM micro-world lifting to discover a higher-modulus separator.",
        action: { kind: "flowmath", prompt: "Scan mod 8 for three squares" },
      },
    ];
  }

  return [
    {
      id: "run-fleet",
      question: "Run 3 parallel agents to stress-test & cross-verify this proof?",
      whyItHelps:
        "Runs Countermodel Hunter, MDL Quotient Lifter, and Lean 4 Prover concurrently.",
      action: { kind: "run_fleet" },
    },
    {
      id: "push-harder",
      question:
        workspaceSlug === "flwm-sum-two-squares"
          ? "What happens if we lift from 2 squares (mod 4) to 3 squares (mod 8)?"
          : "Try testing a famous trap (Euler's n² + n + 41) against Python 3?",
      whyItHelps:
        workspaceSlug === "flwm-sum-two-squares"
          ? "Synthesizes Legendre's 3-square obstruction and proves it in real Lean 4.37.1."
          : "Shows how FLWM kills false streaks in milliseconds before wasting tactic time.",
      action: {
        kind: "flowmath",
        prompt:
          workspaceSlug === "flwm-sum-two-squares"
            ? "Scan mod 8 for three squares"
            : "Test Euler's prime polynomial n^2 + n + 41",
      },
    },
    {
      id: "break-to-learn",
      question: "Inject a `sorry` to see how FlowMath decomposes & repairs it?",
      whyItHelps:
        "Demonstrates the Obstruction Atlas, auto-decomposition, and multi-round repair.",
      action: { kind: "flowmath", prompt: "Inject sorry to trigger auto-decomposition" },
    },
  ];
}

/**
 * Emits a clean, structured JSON handoff packet for an Orchestrator model
 * (Antigravity, Claude Code, Codex, Mastra) so a swarm of subagents can
 * resume from exact verified lemmas without repeating killed obstructions.
 */
export function buildOrchestratorBrief(input: {
  title: string;
  goalPlain: string;
  leanAudit: LeanAuditResult;
  claims: Array<{ title: string; status: string; formalStatement: string }>;
  obstructions: ObstructionRecord[];
  agentFleet: AgentWorkerResult[];
  followUps: FollowUpSuggestion[];
}): string {
  return JSON.stringify(
    {
      schema: "flowmath.orchestrator.v1",
      target: input.title,
      goal_plain: input.goalPlain,
      lean_gate: {
        passed: input.leanAudit.passed,
        has_sorry: input.leanAudit.hasSorry,
        theorems: input.leanAudit.theorems,
        diagnostics: input.leanAudit.diagnostics.map((d) => ({
          line: d.line,
          code: d.code,
          message: d.message,
        })),
      },
      do_not_repeat_obstructions: input.obstructions.map((o) => ({
        title: o.title,
        witness: o.witness,
        reason: o.reason,
      })),
      open_sublemmas: input.claims
        .filter((c) => c.status !== "PROVED_LEAN")
        .map((c) => ({ title: c.title, status: c.status, formal: c.formalStatement })),
      proved_lemmas: input.claims
        .filter((c) => c.status === "PROVED_LEAN")
        .map((c) => c.title),
      parallel_agent_verdicts: input.agentFleet,
      recommended_next_moves: input.followUps.map((f) => ({
        question: f.question,
        why: f.whyItHelps,
      })),
    },
    null,
    2
  );
}

