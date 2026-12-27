import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  workspaces: defineTable({
    slug: v.string(),
    title: v.string(),
    difficulty: v.string(),
    domain: v.string(),
    summary: v.string(),
    goalPlain: v.string(),
    leanCode: v.string(),
    falsifierCode: v.string(),
    loopConfig: v.object({
      enableObstructionFilter: v.boolean(),
      enablePythonFalsifier: v.boolean(),
      enableAutoDecompose: v.boolean(),
      enableLeanGate: v.boolean(),
      falsifierTimeoutSec: v.number(),
      maxDecomposeDepth: v.number(),
    }),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_slug", ["slug"]),

  claims: defineTable({
    workspaceId: v.id("workspaces"),
    claimKey: v.string(),
    title: v.string(),
    status: v.union(
      v.literal("OPEN"),
      v.literal("FALSIFIED"),
      v.literal("DECOMPOSED"),
      v.literal("PROVED_LEAN")
    ),
    formalStatement: v.string(),
    plainSummary: v.string(),
    parentKey: v.optional(v.string()),
    stageOrder: v.number(),
    updatedAt: v.number(),
  }).index("by_workspace", ["workspaceId"]),

  obstructions: defineTable({
    workspaceId: v.id("workspaces"),
    title: v.string(),
    pattern: v.string(),
    witness: v.string(),
    reason: v.string(),
    createdAt: v.number(),
  }).index("by_workspace", ["workspaceId"]),

  loopRuns: defineTable({
    workspaceId: v.id("workspaces"),
    status: v.union(
      v.literal("running"),
      v.literal("passed"),
      v.literal("failed"),
      v.literal("decomposed")
    ),
    sandboxMode: v.union(v.literal("daytona"), v.literal("simulated")),
    orchestratorMode: v.union(v.literal("mastra-live"), v.literal("mastra-local")),
    summary: v.string(),
    startedAt: v.number(),
    finishedAt: v.optional(v.number()),
  }).index("by_workspace", ["workspaceId"]),

  loopSteps: defineTable({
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
    createdAt: v.number(),
  })
    .index("by_run", ["runId", "stepIndex"])
    .index("by_workspace", ["workspaceId"]),
});
