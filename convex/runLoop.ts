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
    const orchestratorMode = process.env.OPENAI_API_KEY
      ? "mastra-live"
      : "mastra-local";

    const runId: Id<"loopRuns"> = await ctx.runMutation(
      internal.loopEngine.startRun,
      {
        workspaceId: args.workspaceId,
        sandboxMode,
        orchestratorMode,
      }
    );

    const result = await runProofLoopPipeline({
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
