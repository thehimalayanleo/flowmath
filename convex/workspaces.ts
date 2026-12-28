import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { DEFAULT_LOOP_CONFIG, STARTER_WORKSPACES } from "./lib/starters";

const STARTER_ORDER = new Map<string, number>(
  STARTER_WORKSPACES.map((s, idx) => [s.slug, idx])
);

export const list = query({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("workspaces").order("desc").collect();
    return all.sort((a, b) => {
      const ia = STARTER_ORDER.get(a.slug);
      const ib = STARTER_ORDER.get(b.slug);
      if (ia === undefined && ib === undefined) return b.createdAt - a.createdAt;
      if (ia === undefined) return -1;
      if (ib === undefined) return 1;
      return ia - ib;
    });
  },
});

export const getFull = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args) => {
    const workspace = await ctx.db.get(args.workspaceId);
    if (!workspace) return null;

    const [claims, obstructions, runs] = await Promise.all([
      ctx.db
        .query("claims")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
        .collect(),
      ctx.db
        .query("obstructions")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
        .collect(),
      ctx.db
        .query("loopRuns")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
        .order("desc")
        .take(5),
    ]);

    const latestRun = runs[0] ?? null;
    const steps = latestRun
      ? await ctx.db
          .query("loopSteps")
          .withIndex("by_run", (q) => q.eq("runId", latestRun._id))
          .collect()
      : [];

    return {
      workspace,
      claims: claims.sort((a, b) => a.stageOrder - b.stageOrder),
      obstructions,
      runs,
      latestRun,
      steps: steps.sort((a, b) => a.stepIndex - b.stepIndex),
    };
  },
});

export const seedStarters = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("workspaces").collect();
    if (existing.length > 0) {
      return { seeded: 0, existing: existing.length };
    }

    const now = Date.now();
    for (const starter of STARTER_WORKSPACES) {
      const workspaceId = await ctx.db.insert("workspaces", {
        slug: starter.slug,
        title: starter.title,
        difficulty: starter.difficulty,
        domain: starter.domain,
        summary: starter.summary,
        goalPlain: starter.goalPlain,
        leanCode: starter.leanCode,
        falsifierCode: starter.falsifierCode,
        loopConfig: starter.loopConfig,
        createdAt: now,
        updatedAt: now,
      });

      for (const claim of starter.initialClaims) {
        await ctx.db.insert("claims", {
          workspaceId,
          claimKey: claim.claimKey,
          title: claim.title,
          status: claim.status,
          formalStatement: claim.formalStatement,
          plainSummary: claim.plainSummary,
          parentKey: claim.parentKey,
          stageOrder: claim.stageOrder,
          updatedAt: now,
        });
      }

      for (const obs of starter.initialObstructions) {
        await ctx.db.insert("obstructions", {
          workspaceId,
          title: obs.title,
          pattern: obs.pattern,
          witness: obs.witness,
          reason: obs.reason,
          createdAt: now,
        });
      }

      const runId = await ctx.db.insert("loopRuns", {
        workspaceId,
        status: "passed",
        sandboxMode: "simulated",
        orchestratorMode: "mastra-local",
        summary: "Seeded starter proof-loop trace.",
        startedAt: now,
        finishedAt: now,
      });

      for (const step of starter.initialSteps) {
        await ctx.db.insert("loopSteps", {
          workspaceId,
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
          createdAt: now,
        });
      }
    }

    return { seeded: STARTER_WORKSPACES.length, existing: 0 };
  },
});

export const createCustom = mutation({
  args: {
    title: v.string(),
    domain: v.string(),
    goalPlain: v.string(),
    leanCode: v.string(),
    falsifierCode: v.string(),
  },
  handler: async (ctx, args) => {
    const cleanTitle = args.title.trim() || "Untitled Proof Loop";
    const now = Date.now();
    const slug =
      cleanTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") +
      "-" +
      String(now).slice(-4);

    const workspaceId = await ctx.db.insert("workspaces", {
      slug,
      title: cleanTitle,
      difficulty: "Custom",
      domain: args.domain.trim() || "General Math",
      summary: args.goalPlain.trim() || "Custom user-authored proof loop.",
      goalPlain: args.goalPlain.trim() || "Verify the main Lean 4 theorem.",
      leanCode: args.leanCode,
      falsifierCode: args.falsifierCode,
      loopConfig: DEFAULT_LOOP_CONFIG,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("claims", {
      workspaceId,
      claimKey: "root",
      title: cleanTitle,
      status: "OPEN",
      formalStatement: args.leanCode.split("\n").find((l) => l.includes("theorem")) ?? cleanTitle,
      plainSummary: args.goalPlain.trim() || "Ready for first proof loop run.",
      stageOrder: 1,
      updatedAt: now,
    });

    return workspaceId;
  },
});

export const updateCode = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    goalPlain: v.optional(v.string()),
    leanCode: v.optional(v.string()),
    falsifierCode: v.optional(v.string()),
    loopConfig: v.optional(
      v.object({
        enableObstructionFilter: v.boolean(),
        enablePythonFalsifier: v.boolean(),
        enableAutoDecompose: v.boolean(),
        enableLeanGate: v.boolean(),
        falsifierTimeoutSec: v.number(),
        maxDecomposeDepth: v.number(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.goalPlain !== undefined) patch.goalPlain = args.goalPlain;
    if (args.leanCode !== undefined) patch.leanCode = args.leanCode;
    if (args.falsifierCode !== undefined) patch.falsifierCode = args.falsifierCode;
    if (args.loopConfig !== undefined) patch.loopConfig = args.loopConfig;
    await ctx.db.patch(args.workspaceId, patch);
  },
});

export const addObstruction = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    title: v.string(),
    pattern: v.string(),
    witness: v.string(),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("obstructions")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .collect();
    const duplicate = existing.find(
      (o) => o.title.toLowerCase() === args.title.trim().toLowerCase()
    );
    if (duplicate) return duplicate._id;

    return await ctx.db.insert("obstructions", {
      workspaceId: args.workspaceId,
      title: args.title.trim(),
      pattern: args.pattern.trim(),
      witness: args.witness.trim(),
      reason: args.reason.trim(),
      createdAt: Date.now(),
    });
  },
});
