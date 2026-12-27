import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";
import { auditLeanSource } from "./lib/leanGate";
import {
  buildOrchestratorBrief,
  generateFollowUpQuestions,
} from "./lib/proofCoach";

const http = httpRouter();

/**
 * Orchestrator Read Contract:
 * GET /orchestrator/state?slug=<workspace-slug>
 * Returns the machine-typed `flowmath.orchestrator.v1` JSON packet
 * (goal, lean_gate, do_not_repeat_obstructions, open_sublemmas, next_actions)
 * so external orchestrators & swarms can read live state without clipboard copy.
 */
http.route({
  path: "/orchestrator/state",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const slug = url.searchParams.get("slug");
    const list = await ctx.runQuery(api.workspaces.list, {});
    const target = slug
      ? list.find((w) => w.slug === slug) ?? list[0]
      : list[0];

    if (!target) {
      return new Response(
        JSON.stringify({ error: "No workspaces seeded yet." }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      );
    }

    const full = await ctx.runQuery(api.workspaces.getFull, {
      workspaceId: target._id,
    });
    if (!full) {
      return new Response(
        JSON.stringify({ error: "Workspace not found." }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      );
    }

    const leanAudit = auditLeanSource(full.workspace.leanCode);
    const followUps = generateFollowUpQuestions({
      leanAudit,
      obstructions: full.obstructions,
      latestStatus: full.latestRun?.status ?? "passed",
      workspaceSlug: full.workspace.slug,
    });

    const payload = buildOrchestratorBrief({
      title: full.workspace.title,
      goalPlain: full.workspace.goalPlain,
      leanAudit,
      claims: full.claims,
      obstructions: full.obstructions,
      agentFleet: [],
      followUps,
    });

    return new Response(payload, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }),
});

/**
 * Orchestrator Write Contract:
 * POST /orchestrator/run
 * Body: { slug?: string, leanCode?: string, falsifierCode?: string, candidateIdea?: string }
 * Applies an orchestrator/worker patch, runs the Mastra + Daytona 4-stage loop,
 * and streams verified steps straight onto the human's live FlowMath timeline.
 */
http.route({
  path: "/orchestrator/run",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = (await request.json().catch(() => ({}))) as {
      slug?: string;
      leanCode?: string;
      falsifierCode?: string;
      candidateIdea?: string;
    };

    const list = await ctx.runQuery(api.workspaces.list, {});
    const target = body.slug
      ? list.find((w) => w.slug === body.slug) ?? list[0]
      : list[0];

    if (!target) {
      return new Response(
        JSON.stringify({ error: "No workspaces seeded yet." }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      );
    }

    if (body.leanCode !== undefined || body.falsifierCode !== undefined) {
      await ctx.runMutation(api.workspaces.updateCode, {
        workspaceId: target._id,
        leanCode: body.leanCode,
        falsifierCode: body.falsifierCode,
      });
    }

    const result = await ctx.runAction(api.runLoop.executeLoop, {
      workspaceId: target._id,
      candidateIdea: body.candidateIdea,
    });

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }),
});

export default http;
