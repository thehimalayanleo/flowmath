import { internalMutation } from "./_generated/server";
import { v } from "convex/values";

export const startRun = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    sandboxMode: v.union(v.literal("daytona"), v.literal("simulated")),
    orchestratorMode: v.union(v.literal("mastra-live"), v.literal("mastra-local")),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("loopRuns", {
      workspaceId: args.workspaceId,
      status: "running",
      sandboxMode: args.sandboxMode,
      orchestratorMode: args.orchestratorMode,
      summary: "Executing proof loop...",
      startedAt: Date.now(),
    });
  },
});

export const recordStep = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    runId: v.id("loopRuns"),
    stepIndex: v.number(),
    stage: v.union(
      v.literal("PROPOSE"),
      v.literal("FALSIFY"),
      v.literal("DECOMPOSE"),
      v.literal("LEAN_GATE")
    ),
    status: v.union(
      v.literal("passed"),
      v.literal("failed"),
      v.literal("decomposed"),
      v.literal("running")
    ),
    durationMs: v.number(),
    formalOutput: v.string(),
    plainTitle: v.string(),
    plainExplanation: v.string(),
    mirrorAnalogy: v.string(),
    countermodelWitness: v.optional(v.string()),
    goalBefore: v.optional(v.string()),
    goalAfter: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("loopSteps", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

export const completeRun = internalMutation({
  args: {
    runId: v.id("loopRuns"),
    status: v.union(
      v.literal("passed"),
      v.literal("failed"),
      v.literal("decomposed")
    ),
    summary: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.runId, {
      status: args.status,
      summary: args.summary,
      finishedAt: Date.now(),
    });
  },
});

export const updateRootClaimStatus = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    status: v.union(
      v.literal("OPEN"),
      v.literal("FALSIFIED"),
      v.literal("DECOMPOSED"),
      v.literal("PROVED_LEAN")
    ),
  },
  handler: async (ctx, args) => {
    const claims = await ctx.db
      .query("claims")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();
    const root = claims.find((c) => c.claimKey === "root") ?? claims[0];
    if (root) {
      await ctx.db.patch(root._id, {
        status: args.status,
        updatedAt: Date.now(),
      });
    }
  },
});
