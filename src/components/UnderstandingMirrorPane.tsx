import { useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { LeanAuditResult } from "../../convex/lib/leanGate";
import {
  generateFollowUpQuestions,
  type AgentWorkerResult,
  type FollowUpSuggestion,
} from "../../convex/lib/proofCoach";
import type {
  LoopRunMeta,
  LoopStepView,
  ObstructionView,
  WorkspaceView,
} from "../types/ide";
import { LilaPlayBoard } from "./LilaPlayBoard";
import { STAGE_LABEL } from "./LoopTimelineBar";

interface UnderstandingMirrorPaneProps {
  workspace: WorkspaceView;
  activeStep: LoopStepView | null;
  leanAudit: LeanAuditResult;
  obstructions: ObstructionView[];
  latestStatus: LoopRunMeta["status"];
  agentFleet: AgentWorkerResult[];
  isRunning: boolean;
  onCompileClockLock: (
    modulus: number,
    forbiddenResidue: number,
    numSquares: 2 | 3
  ) => void;
  onFlowMathSubmit: (prompt: string) => void;
  onAutoRepair: () => void;
  onRunAgentFleet: () => void;
}

type ViewMode = "understand" | "play";

const VIEW_TABS: { id: ViewMode; label: string }[] = [
  { id: "understand", label: "Understand" },
  { id: "play", label: "Play" },
];

const STATUS_TEXT: Record<LoopStepView["status"], string> = {
  passed: "text-verdigris",
  failed: "text-vermilion",
  decomposed: "text-iris",
  running: "text-brass",
};

const AGENT_TONE: Record<AgentWorkerResult["status"], { dot: string; text: string }> = {
  passed: { dot: "bg-verdigris", text: "text-verdigris" },
  failed: { dot: "bg-vermilion", text: "text-vermilion" },
  killed: { dot: "bg-brass", text: "text-brass" },
};

const FLEET_FALLBACK: FollowUpSuggestion = {
  id: "run-fleet-fallback",
  question: "Run the 3 parallel agents",
  whyItHelps: "Three workers attack the claim from different angles at once.",
  action: { kind: "run_fleet" },
};

/** Keep the list to 3 rows and make sure running the agents is always one of them. */
function pickThree(all: FollowUpSuggestion[]): FollowUpSuggestion[] {
  const top = all.slice(0, 3);
  if (top.some((s) => s.action.kind === "run_fleet")) return top;
  const fleet = all.find((s) => s.action.kind === "run_fleet") ?? FLEET_FALLBACK;
  return [...top.slice(0, 2), fleet];
}

export function UnderstandingMirrorPane({
  workspace,
  activeStep,
  leanAudit,
  obstructions,
  latestStatus,
  agentFleet,
  isRunning,
  onCompileClockLock,
  onFlowMathSubmit,
  onAutoRepair,
  onRunAgentFleet,
}: UnderstandingMirrorPaneProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("understand");

  const suggestions = useMemo(
    () =>
      pickThree(
        generateFollowUpQuestions({
          leanAudit,
          obstructions,
          latestStatus,
          workspaceSlug: workspace.slug,
        })
      ),
    [leanAudit, obstructions, latestStatus, workspace.slug]
  );

  const runSuggestion = (s: FollowUpSuggestion) => {
    switch (s.action.kind) {
      case "flowmath":
        onFlowMathSubmit(s.action.prompt);
        break;
      case "repair":
        onAutoRepair();
        break;
      case "switch_play":
        setViewMode("play");
        break;
      case "run_fleet":
        onRunAgentFleet();
        break;
    }
  };

  return (
    <article className="flex h-full min-h-[520px] flex-col overflow-hidden border-rule bg-ink-950 lg:border-r">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[680px] space-y-6 p-7">
          <div role="tablist" aria-label="Reading mode" className="flex gap-1.5">
            {VIEW_TABS.map((t) => {
              const active = viewMode === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(t.id)}
                  className={`rounded-full px-3.5 py-1 text-[12px] transition ${
                    active
                      ? "bg-paper text-ink-950"
                      : "text-paper-mute hover:bg-ink-850 hover:text-paper"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {viewMode === "understand" && (
            <>
              {activeStep ? (
                <section key={activeStep.id} className="space-y-4">
                  <p className="font-mono text-[11px] tracking-wide text-paper-faint">
                    Step {activeStep.stepIndex + 1} · {STAGE_LABEL[activeStep.stage]} ·{" "}
                    <span className={STATUS_TEXT[activeStep.status]}>{activeStep.status}</span>
                  </p>
                  <h1 className="font-display text-[28px] leading-snug text-paper">
                    {activeStep.plainTitle}
                  </h1>
                  <p className="text-[15px] leading-relaxed text-paper-dim">
                    {activeStep.plainExplanation}
                  </p>
                </section>
              ) : (
                <section className="space-y-4">
                  <p className="font-mono text-[11px] tracking-wide text-paper-faint">The goal</p>
                  <h1 className="font-display text-[28px] leading-snug text-paper">
                    {workspace.goalPlain}
                  </h1>
                  <p className="text-[15px] leading-relaxed text-paper-dim">
                    Press <span className="text-brass">Run Loop</span> and each step of the
                    proof will explain itself here. Click any step on the timeline above to
                    read it again.
                  </p>
                </section>
              )}

              {activeStep?.mirrorAnalogy && (
                <aside className="border-l-2 border-brass pl-5">
                  <p className="mb-1.5 text-[11px] uppercase tracking-[0.14em] text-brass">
                    Intuition
                  </p>
                  <p className="font-serif text-[16px] italic leading-relaxed text-paper">
                    {activeStep.mirrorAnalogy}
                  </p>
                </aside>
              )}

              <section className="pt-2">
                <h2 className="mb-2 text-[11px] uppercase tracking-[0.14em] text-paper-mute">
                  What to try next
                </h2>
                <ul>
                  {suggestions.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={() => runSuggestion(s)}
                        title={s.whyItHelps}
                        className="group flex w-full items-center gap-3 border-b border-rule py-3.5 text-left transition disabled:opacity-40"
                      >
                        <span className="min-w-0 flex-1 text-[14.5px] leading-snug text-paper transition group-hover:text-brass-bright">
                          {s.question}
                        </span>
                        <ArrowRight
                          className="h-4 w-4 shrink-0 text-paper-faint transition group-hover:translate-x-0.5 group-hover:text-brass"
                          strokeWidth={1.6}
                        />
                      </button>
                    </li>
                  ))}
                </ul>

                {agentFleet.length > 0 && (
                  <ul className="mt-5 space-y-2.5" aria-label="Parallel agents">
                    {agentFleet.map((a) => {
                      const tone = AGENT_TONE[a.status];
                      return (
                        <li key={a.id} className="flex items-baseline gap-3 text-[13px]">
                          <span className={`h-1.5 w-1.5 shrink-0 translate-y-[-2px] rounded-full ${tone.dot}`} />
                          <span className="shrink-0 text-paper">{a.name}</span>
                          <span
                            className="min-w-0 flex-1 truncate text-paper-mute"
                            title={a.finding}
                          >
                            {a.finding}
                          </span>
                          <span className={`shrink-0 font-mono text-[10.5px] ${tone.text}`}>
                            {a.status}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </>
          )}

          {viewMode === "play" && (
            <LilaPlayBoard isRunning={isRunning} onCompileClockLock={onCompileClockLock} />
          )}
        </div>
      </div>
    </article>
  );
}
