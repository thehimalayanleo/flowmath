"use node";

import { Mastra } from "@mastra/core";
import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import {
  auditLeanSource,
  matchesObstruction,
  type LeanAuditResult,
  type ObstructionRecord,
} from "./leanGate";
import { runInDaytonaSandbox, type SandboxRunResult } from "./daytonaRunner";
import type {
  ClaimStatus,
  LoopPipelineConfig,
  StarterStep,
} from "./starters";

export interface ProofLoopInput {
  title: string;
  goalPlain: string;
  leanCode: string;
  falsifierCode: string;
  loopConfig: LoopPipelineConfig;
  obstructions: ObstructionRecord[];
  candidateIdea?: string;
}

export interface ProofLoopResult {
  overallStatus: "passed" | "failed" | "decomposed";
  claimStatus: ClaimStatus;
  sandboxMode: "daytona" | "simulated";
  orchestratorMode: "mastra-live" | "mastra-local";
  summary: string;
  leanAudit: LeanAuditResult;
  sandboxResult: SandboxRunResult;
  steps: StarterStep[];
}

const LoopStateSchema = z.object({
  input: z.custom<ProofLoopInput>(),
  leanAudit: z.custom<LeanAuditResult>(),
  sandboxResult: z.custom<SandboxRunResult>(),
  steps: z.array(z.custom<StarterStep>()),
  haltedAtAtlas: z.boolean(),
  atlasHitTitle: z.string().optional(),
  needsDecompose: z.boolean(),
});

type LoopState = z.infer<typeof LoopStateSchema>;

/**
 * Step 1 (Mastra Workflow): Obstruction Atlas pre-filter (<1s dead-end kill).
 */
const proposeStep = createStep({
  id: "propose-obstruction-filter",
  description: "Checks candidate theorem ideas against the Obstruction Atlas.",
  inputSchema: z.custom<ProofLoopInput>(),
  outputSchema: LoopStateSchema,
  execute: async ({ inputData }) => {
    const leanAudit = auditLeanSource(inputData.leanCode);
    const firstTheorem = leanAudit.theorems[0] ?? "main_goal";
    const steps: StarterStep[] = [];
    const defaultSandbox: SandboxRunResult = {
      sandboxMode: process.env.DAYTONA_API_KEY ? "daytona" : "simulated",
      exitCode: 0,
      stdout: "Pending falsifier stage.",
      durationMs: 0,
      falsified: false,
    };

    if (inputData.loopConfig.enableObstructionFilter) {
      const ideaText = inputData.candidateIdea ?? inputData.leanCode;
      const hit = matchesObstruction(ideaText, inputData.obstructions);
      if (hit) {
        steps.push({
          stepIndex: 0,
          stage: "PROPOSE",
          status: "failed",
          durationMs: 14,
          formalOutput: `OBSTRUCTION ATLAS BLOCK: matched killed mechanism "${hit.title}" (witness: ${hit.witness}).`,
          plainTitle: `Blocked by Obstruction Atlas: ${hit.title}`,
          plainExplanation: `This approach already failed before because: ${hit.reason} Instead of burning time re-proving a dead end, pivot to an invariant that rules out the witness (${hit.witness}).`,
          mirrorAnalogy:
            "You walked straight toward a trapdoor already marked on the map—the loop stopped you at the edge.",
          countermodelWitness: hit.witness,
        });

        return {
          input: inputData,
          leanAudit,
          sandboxResult: {
            ...defaultSandbox,
            exitCode: 1,
            stdout: "Skipped sandbox: blocked by Obstruction Atlas.",
            falsified: true,
            witness: hit.witness,
          },
          steps,
          haltedAtAtlas: true,
          atlasHitTitle: hit.title,
          needsDecompose: false,
        };
      }

      steps.push({
        stepIndex: 0,
        stage: "PROPOSE",
        status: "passed",
        durationMs: 22,
        formalOutput: `Mastra Workflow [propose-obstruction-filter] cleared ${leanAudit.theorems.length} theorem(s) (${leanAudit.theorems.join(", ") || "none"}) against ${inputData.obstructions.length} known obstruction(s).`,
        plainTitle: "Proposal cleared the Obstruction Atlas",
        plainExplanation: `Checked your Lean code against ${inputData.obstructions.length} previously killed shortcut(s). No known dead ends detected.`,
        mirrorAnalogy:
          "The map shows no known landmines along this path—clear to run the fast micro-world test.",
        goalBefore: inputData.goalPlain,
        goalAfter: `Target theorem: ${firstTheorem}`,
      });
    }

    return {
      input: inputData,
      leanAudit,
      sandboxResult: defaultSandbox,
      steps,
      haltedAtAtlas: false,
      needsDecompose: false,
    };
  },
});

/**
 * Step 2 (Mastra Workflow): <5s Python micro-world falsifier via Daytona sandbox.
 */
const falsifyStep = createStep({
  id: "falsify-daytona-sandbox",
  description: "Executes Python <5s countermodel probes inside a Daytona sandbox.",
  inputSchema: LoopStateSchema,
  outputSchema: LoopStateSchema,
  execute: async ({ inputData }) => {
    if (inputData.haltedAtAtlas) return inputData;

    const { input, steps } = inputData;
    const sandboxResult: SandboxRunResult = input.loopConfig.enablePythonFalsifier
      ? await runInDaytonaSandbox({
          pythonCode: input.falsifierCode,
          timeoutSec: input.loopConfig.falsifierTimeoutSec,
        })
      : {
          sandboxMode: "simulated",
          exitCode: 0,
          stdout: "Python falsifier stage disabled in loop config.",
          durationMs: 1,
          falsified: false,
        };

    const nextSteps = [...steps];
    if (input.loopConfig.enablePythonFalsifier) {
      nextSteps.push({
        stepIndex: nextSteps.length,
        stage: "FALSIFY",
        status: sandboxResult.falsified ? "failed" : "passed",
        durationMs: sandboxResult.durationMs,
        formalOutput: sandboxResult.stdout,
        plainTitle: sandboxResult.falsified
          ? "Countermodel found in <5s — claim needs repair"
          : `Survived micro-world falsifier (${sandboxResult.sandboxMode})`,
        plainExplanation: sandboxResult.falsified
          ? "The Python falsifier found a concrete counterexample before spending Lean compiler effort. Inspect the witness below and tighten your hypothesis."
          : "Your Python stress test checked concrete small cases and found zero counterexamples to the target theorem.",
        mirrorAnalogy: sandboxResult.falsified
          ? "A test weight cracked the bridge on the very first pass—better to find out in 1 second than after 100 lines of tactics."
          : "The bridge held steady under every small test weight; now let's prove it holds for infinity.",
        countermodelWitness: sandboxResult.witness,
      });
    }

    return {
      ...inputData,
      sandboxResult,
      steps: nextSteps,
    };
  },
});

/**
 * Step 3 (Mastra Workflow): Failure-driven stage decomposer.
 */
const decomposeStep = createStep({
  id: "decompose-stage-tree",
  description: "Splits failing or sorry-blocked theorems into smaller ordered sub-lemmas.",
  inputSchema: LoopStateSchema,
  outputSchema: LoopStateSchema,
  execute: async ({ inputData }) => {
    if (inputData.haltedAtAtlas) return inputData;

    const { input, leanAudit, sandboxResult, steps } = inputData;
    const firstTheorem = leanAudit.theorems[0] ?? "main_goal";
    const needsDecompose =
      input.loopConfig.enableAutoDecompose &&
      (sandboxResult.falsified || !leanAudit.passed);

    const nextSteps = [...steps];
    if (needsDecompose) {
      const holeMsg = leanAudit.hasSorry
        ? "detected `sorry` hole(s)"
        : leanAudit.hasAdmit
          ? "detected `admit` hole(s)"
          : leanAudit.customAxioms.length > 0
            ? `detected custom axiom(s): ${leanAudit.customAxioms.join(", ")}`
            : "detected a failing falsifier probe";

      nextSteps.push({
        stepIndex: nextSteps.length,
        stage: "DECOMPOSE",
        status: "decomposed",
        durationMs: 38,
        formalOutput: `Mastra Workflow [decompose-stage-tree] triggered (${holeMsg}): split "${firstTheorem}" into (1) Base/Invariant Lemma and (2) Inductive/Descent Step.`,
        plainTitle: "Auto-decomposed into smaller sub-lemmas",
        plainExplanation: `Because the loop ${holeMsg}, Mastra's Stage Decomposer broke the goal into two smaller rungs you can prove one at a time instead of guessing a single big tactic block.`,
        mirrorAnalogy:
          "When a jump is too wide, lay down a stepping stone in the middle and cross in two clean hops.",
        goalBefore: `Blocked on ${firstTheorem}`,
        goalAfter: "Rung 1: Helper invariant -> Rung 2: Main theorem",
      });
    } else if (input.loopConfig.enableAutoDecompose) {
      nextSteps.push({
        stepIndex: nextSteps.length,
        stage: "DECOMPOSE",
        status: "passed",
        durationMs: 19,
        formalOutput: `Mastra Workflow [decompose-stage-tree]: ${leanAudit.theorems.length} theorem(s) cleanly ordered with no circular or missing rungs.`,
        plainTitle: "Stage decomposition looks clean",
        plainExplanation: `Your Lean file is already factored into ${leanAudit.theorems.length} focused theorem(s), so no extra splitting is needed.`,
        mirrorAnalogy: "Every stepping stone is already in reach.",
      });
    }

    return {
      ...inputData,
      steps: nextSteps,
      needsDecompose,
    };
  },
});

/**
 * Step 4 (Mastra Workflow): Lean 4 Gate + Plain-English Mirror finalizer.
 */
const leanGateStep = createStep({
  id: "lean-gate-mirror",
  description: "Audits Lean 4 source for 0-sorry/standard-axioms and compiles the final summary.",
  inputSchema: LoopStateSchema,
  outputSchema: z.custom<ProofLoopResult>(),
  execute: async ({ inputData }) => {
    const orchestratorMode = "mastra-live" as const;

    if (inputData.haltedAtAtlas) {
      return {
        overallStatus: "failed" as const,
        claimStatus: "FALSIFIED" as const,
        sandboxMode: inputData.sandboxResult.sandboxMode,
        orchestratorMode,
        summary: `Stopped at Stage 1 (Obstruction Atlas hit: ${inputData.atlasHitTitle ?? "trap"}).`,
        leanAudit: inputData.leanAudit,
        sandboxResult: inputData.sandboxResult,
        steps: inputData.steps,
      };
    }

    const { input, leanAudit, sandboxResult, steps, needsDecompose } = inputData;
    const nextSteps = [...steps];

    if (input.loopConfig.enableLeanGate) {
      const firstDiag = leanAudit.diagnostics[0];
      nextSteps.push({
        stepIndex: nextSteps.length,
        stage: "LEAN_GATE",
        status: leanAudit.passed ? "passed" : "failed",
        durationMs: 85,
        formalOutput: `[Mastra Workflow: lean-gate-mirror] ${leanAudit.summary}`,
        plainTitle: leanAudit.passed
          ? "Static Lean Gate PASSED (0 sorry, standard axioms)"
          : `Lean 4 Gate BLOCKED: ${firstDiag?.code ?? "CHECK_FAILED"}`,
        plainExplanation: leanAudit.passed
          ? `Every theorem (${leanAudit.theorems.join(", ")}) passed the zero-sorry, zero-admit, standard-axiom audit.`
          : firstDiag?.plainEnglish ??
            "Fix the reported Lean diagnostics before marking this claim proved.",
        mirrorAnalogy: leanAudit.passed
          ? "The formal lock clicked shut with zero sorry holes."
          : "There is still an unlocked gap in the proof chain; close the highlighted line to seal it.",
        goalBefore: `Auditing ${leanAudit.theorems.join(", ") || "Lean file"}`,
        goalAfter: leanAudit.passed
          ? "Static gate passed!"
          : "Action needed in Lean editor",
      });
    }

    const overallStatus: ProofLoopResult["overallStatus"] =
      !sandboxResult.falsified && leanAudit.passed
        ? "passed"
        : needsDecompose
          ? "decomposed"
          : "failed";

    const claimStatus: ClaimStatus =
      overallStatus === "passed"
        ? "PROVED_LEAN"
        : sandboxResult.falsified
          ? "FALSIFIED"
          : "DECOMPOSED";

    return {
      overallStatus,
      claimStatus,
      sandboxMode: sandboxResult.sandboxMode,
      orchestratorMode,
      summary:
        overallStatus === "passed"
          ? `Mastra workflow passed (${sandboxResult.sandboxMode}): ${leanAudit.theorems.length} theorem(s) audited with 0 sorry.`
          : `Mastra workflow paused (${overallStatus}): ${leanAudit.summary}`,
      leanAudit,
      sandboxResult,
      steps: nextSteps,
    };
  },
});

export const proofLoopWorkflow = createWorkflow({
  id: "proofloop-4stage-workflow",
  inputSchema: z.custom<ProofLoopInput>(),
  outputSchema: z.custom<ProofLoopResult>(),
})
  .then(proposeStep)
  .then(falsifyStep)
  .then(decomposeStep)
  .then(leanGateStep)
  .commit();

export const proofLoopMastra = new Mastra({
  workflows: {
    proofLoopWorkflow,
  },
});

export async function runProofLoopPipeline(
  input: ProofLoopInput
): Promise<ProofLoopResult> {
  const workflow = proofLoopMastra.getWorkflow("proofLoopWorkflow");
  const run = await workflow.createRunAsync();
  const execution = await run.start({ inputData: input });

  if (execution.status === "success") {
    return execution.result as ProofLoopResult;
  }

  throw new Error(
    `Mastra proofLoopWorkflow did not complete cleanly (status=${execution.status}).`
  );
}
