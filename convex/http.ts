import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";
import { auditLeanSource } from "./lib/leanGate";
import {
  buildOrchestratorBrief,
  generateFollowUpQuestions,
} from "./lib/proofCoach";

const http = httpRouter();

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function jsonResponse(body: string | Record<string, unknown>, status = 200) {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
    },
  });
}

http.route({
  path: "/orchestrator/state",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: CORS_HEADERS })),
});

http.route({
  path: "/orchestrator/run",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: CORS_HEADERS })),
});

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

    if (list.length === 0) {
      return jsonResponse({ error: "No workspaces seeded yet." }, 404);
    }

    const target = slug ? list.find((w) => w.slug === slug) : list[0];
    if (!target) {
      return jsonResponse(
        {
          error: `Workspace slug "${slug}" not found.`,
          availableSlugs: list.map((w) => w.slug),
        },
        404
      );
    }

    const full = await ctx.runQuery(api.workspaces.getFull, {
      workspaceId: target._id,
    });
    if (!full) {
      return jsonResponse({ error: "Workspace not found." }, 404);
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

    return jsonResponse(payload, 200);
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
    let rawBody: unknown;
    try {
      const text = await request.text();
      rawBody = text.trim() ? JSON.parse(text) : {};
    } catch {
      return jsonResponse({ error: "Invalid JSON body." }, 400);
    }

    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return jsonResponse({ error: "Request body must be a JSON object." }, 400);
    }

    const body = rawBody as Record<string, unknown>;
    const stringFields = ["slug", "leanCode", "falsifierCode", "candidateIdea"] as const;
    for (const key of stringFields) {
      if (body[key] !== undefined && typeof body[key] !== "string") {
        return jsonResponse({ error: `Field "${key}" must be a string.` }, 400);
      }
    }

    const slug = body.slug as string | undefined;
    const leanCode = body.leanCode as string | undefined;
    const falsifierCode = body.falsifierCode as string | undefined;
    const candidateIdea = body.candidateIdea as string | undefined;

    const list = await ctx.runQuery(api.workspaces.list, {});
    if (list.length === 0) {
      return jsonResponse({ error: "No workspaces seeded yet." }, 404);
    }

    const target = slug ? list.find((w) => w.slug === slug) : list[0];
    if (!target) {
      return jsonResponse(
        {
          error: `Workspace slug "${slug}" not found.`,
          availableSlugs: list.map((w) => w.slug),
        },
        404
      );
    }

    if (leanCode !== undefined || falsifierCode !== undefined) {
      await ctx.runMutation(api.workspaces.updateCode, {
        workspaceId: target._id,
        leanCode,
        falsifierCode,
      });
    }

    const result = await ctx.runAction(api.runLoop.executeLoop, {
      workspaceId: target._id,
      candidateIdea,
    });

    return jsonResponse(result as unknown as Record<string, unknown>, 200);
  }),
});

export default http;
