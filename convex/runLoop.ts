"use node";

import { action } from "./_generated/server";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { runProofLoopPipeline } from "./lib/mastraLoop";

interface ExecuteLoopResult {
  runId: Id<"loopRuns">;
  overallStatus: "passed" | "failed" | "decomposed";
  sandboxMode: "daytona" | "simulated";
  orchestratorMode: "mastra-live" | "mastra-local";
  summary: string;
  stepCount: number;
}

export const executeLoop = action({
  args: {
    workspaceId: v.id("workspaces"),
    candidateIdea: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<ExecuteLoopResult> => {
    const full = await ctx.runQuery(api.workspaces.getFull, {
      workspaceId: args.workspaceId,
    });
    if (!full) {
      throw new Error("Workspace not found");
    }

    const sandboxMode = process.env.DAYTONA_API_KEY ? "daytona" : "simulated";
    // Convex Node action runs the real `@mastra/core/workflows` engine directly.
    const orchestratorMode = "mastra-live" as const;

    const runId: Id<"loopRuns"> = await ctx.runMutation(
      internal.loopEngine.startRun,
      {
        workspaceId: args.workspaceId,
        sandboxMode,
        orchestratorMode,
      }
    );

    let result;
    try {
      result = await runProofLoopPipeline({
        title: full.workspace.title,
        goalPlain: full.workspace.goalPlain,
        leanCode: full.workspace.leanCode,
        falsifierCode: full.workspace.falsifierCode,
        loopConfig: full.workspace.loopConfig,
        obstructions: full.obstructions.map(
          (o: { title: string; pattern: string; witness: string; reason: string }) => ({
            title: o.title,
            pattern: o.pattern,
            witness: o.witness,
            reason: o.reason,
          })
        ),
        candidateIdea: args.candidateIdea,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await ctx.runMutation(internal.loopEngine.completeRun, {
        runId,
        status: "failed",
        summary: `Loop execution error: ${msg}`,
      });
      throw err;
    }

    for (const step of result.steps) {
      await ctx.runMutation(internal.loopEngine.recordStep, {
        workspaceId: args.workspaceId,
        runId,
        stepIndex: step.stepIndex,
        stage: step.stage,
        status: step.status,
        durationMs: step.durationMs,
        formalOutput: step.formalOutput,
        plainTitle: step.plainTitle,
        plainExplanation: step.plainExplanation,
        mirrorAnalogy: step.mirrorAnalogy,
        countermodelWitness: step.countermodelWitness,
        goalBefore: step.goalBefore,
        goalAfter: step.goalAfter,
      });
    }

    await ctx.runMutation(internal.loopEngine.completeRun, {
      runId,
      status: result.overallStatus,
      summary: result.summary,
    });

    await ctx.runMutation(internal.loopEngine.updateRootClaimStatus, {
      workspaceId: args.workspaceId,
      status: result.claimStatus,
    });

    if (result.sandboxResult.falsified && result.sandboxResult.witness) {
      await ctx.runMutation(api.workspaces.addObstruction, {
        workspaceId: args.workspaceId,
        title: `Auto-killed: ${result.sandboxResult.witness.slice(0, 60)}`,
        pattern: result.sandboxResult.witness,
        witness: result.sandboxResult.witness,
        reason:
          "Captured automatically by the <5s falsifier so future loops skip this dead end.",
      });
    }

    return {
      runId,
      overallStatus: result.overallStatus,
      sandboxMode: result.sandboxMode,
      orchestratorMode: result.orchestratorMode,
      summary: result.summary,
      stepCount: result.steps.length,
    };
  },
});
