import { useMemo, useState } from "react";
import { ArrowDown, ArrowUpRight, Compass, Users } from "lucide-react";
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

type ViewMode = "plain" | "play" | "formal";

const VIEW_TABS: { id: ViewMode; label: string; pill: string }[] = [
  { id: "plain", label: "Plain", pill: "translate-x-0 bg-paper" },
  { id: "play", label: "Play", pill: "translate-x-full bg-brass" },
  { id: "formal", label: "Formal", pill: "translate-x-[200%] bg-verdigris" },
];

const STAGE_ORDER: LoopStepView["stage"][] = [
  "PROPOSE",
  "FALSIFY",
  "DECOMPOSE",
  "LEAN_GATE",
];

const STEP_TONE: Record<LoopStepView["status"], { text: string; label: string }> = {
  passed: { text: "text-verdigris", label: "passed" },
  failed: { text: "text-vermilion", label: "failed" },
  decomposed: { text: "text-iris", label: "decomposed" },
  running: { text: "text-brass", label: "running" },
};

const FLOW_LABEL: Record<LoopStepView["stage"], string> = {
  PROPOSE: "Atlas",
  FALSIFY: "Falsify",
  DECOMPOSE: "Split",
  LEAN_GATE: "Lean Gate",
};

const STATUS_COLOR: Record<LoopStepView["status"], string> = {
  passed: "var(--color-verdigris)",
  failed: "var(--color-vermilion)",
  decomposed: "var(--color-iris)",
  running: "var(--color-brass)",
};

const AGENT_TONE: Record<AgentWorkerResult["status"], { dot: string; text: string }> = {
  passed: { dot: "bg-verdigris", text: "text-verdigris" },
  failed: { dot: "bg-vermilion", text: "text-vermilion" },
  killed: { dot: "bg-brass", text: "text-brass" },
};

/** Minimal 4-node schematic of the proof loop with the live stage lit up. */
function ProofFlow({
  activeIdx,
  status,
}: {
  activeIdx: number;
  status: LoopStepView["status"] | null;
}) {
  const W = 320;
  const PAD = 26;
  const CY = 30;
  const R = 7;
  const xs = STAGE_ORDER.map((_, i) => PAD + (i * (W - PAD * 2)) / (STAGE_ORDER.length - 1));
  const color = status ? STATUS_COLOR[status] : "var(--color-paper-faint)";
  const isRunning = status === "running";
  const activeLabel =
    activeIdx > -1 ? `${FLOW_LABEL[STAGE_ORDER[activeIdx]]}, ${status ?? "idle"}` : "idle";

  return (
    <figure>
      <div className="mb-1.5 flex items-baseline justify-between">
        <figcaption className="eyebrow">Proof flow</figcaption>
        <span className="font-mono text-[9.5px] tabular-nums text-paper-faint">
          {activeIdx > -1 ? `stage ${activeIdx + 1}/${STAGE_ORDER.length}` : "not started"}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} 56`}
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label={`Proof flow: Atlas, Falsify, Split, Lean Gate. Current: ${activeLabel}`}
      >
        <path
          d={`M ${xs[xs.length - 1]} ${CY - R - 3} C ${xs[xs.length - 1]} 2, ${xs[0]} 2, ${xs[0]} ${CY - R - 3}`}
          fill="none"
          stroke="var(--color-rule-strong)"
          strokeWidth="1"
          strokeDasharray="2 3"
        />
        <path
          d={`M ${xs[0] - 3} ${CY - R - 7} L ${xs[0]} ${CY - R - 3} L ${xs[0] + 3} ${CY - R - 7}`}
          fill="none"
          stroke="var(--color-rule-strong)"
          strokeWidth="1"
        />

        {xs.slice(0, -1).map((x, i) => {
          const done = activeIdx > i;
          const leadsIntoActive = activeIdx === i + 1;
          return (
            <line
              key={`edge-${i}`}
              x1={x + R + 3}
              y1={CY}
              x2={xs[i + 1] - R - 3}
              y2={CY}
              stroke={leadsIntoActive ? color : done ? "var(--color-paper-faint)" : "var(--color-ink-750)"}
              strokeWidth={leadsIntoActive ? 1.5 : 1}
              strokeDasharray={leadsIntoActive && isRunning ? "3 3" : undefined}
            >
              {leadsIntoActive && isRunning && (
                <animate
                  attributeName="stroke-dashoffset"
                  from="12"
                  to="0"
                  dur="0.8s"
                  repeatCount="indefinite"
                />
              )}
            </line>
          );
        })}

        {STAGE_ORDER.map((stage, i) => {
          const isActive = i === activeIdx;
          const isPast = activeIdx > -1 && i < activeIdx;
          return (
            <g key={stage}>
              {isActive && (
                <circle
                  cx={xs[i]}
                  cy={CY}
                  r={R}
                  fill={color}
                  opacity={0.35}
                  className="motion-safe:animate-ping"
                  style={{ transformBox: "fill-box", transformOrigin: "center" }}
                />
              )}
              <circle
                cx={xs[i]}
                cy={CY}
                r={R}
                fill={isActive ? color : "var(--color-ink-950)"}
                stroke={isActive ? color : isPast ? "var(--color-paper-mute)" : "var(--color-rule-strong)"}
                strokeWidth="1.2"
                style={{ transition: "fill 300ms, stroke 300ms" }}
              />
              {isPast && (
                <path
                  d={`M ${xs[i] - 3} ${CY} l 2 2 l 4 -4`}
                  fill="none"
                  stroke="var(--color-paper-mute)"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {isActive && <circle cx={xs[i]} cy={CY} r={2} fill="var(--color-ink-950)" />}
              <text
                x={xs[i]}
                y={CY + R + 13}
                textAnchor="middle"
                className="font-mono uppercase"
                style={{ fontSize: 9, letterSpacing: "0.1em" }}
                fill={isActive ? "var(--color-paper)" : isPast ? "var(--color-paper-mute)" : "var(--color-paper-faint)"}
              >
                {FLOW_LABEL[stage]}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

function StepMeta({ step }: { step: LoopStepView }) {
  const tone = STEP_TONE[step.status];
  return (
    <div className="flex items-baseline justify-between gap-2 font-mono text-[10.5px]">
      <div className="flex items-baseline gap-2">
        <span className="tabular-nums text-paper-faint">
          {String(step.stepIndex + 1).padStart(2, "0")}
        </span>
        <span className="uppercase tracking-[0.12em] text-paper-dim">{step.stage}</span>
        <span className={tone.text}>· {tone.label}</span>
      </div>
      <span className="tabular-nums text-paper-faint">{step.durationMs}ms</span>
    </div>
  );
}

function EmptyStep() {
  return (
    <div className="border border-dashed border-rule px-5 py-8 text-center">
      <Compass className="mx-auto mb-3 h-5 w-5 text-paper-faint" strokeWidth={1.4} />
      <p className="font-serif text-[15px] italic leading-snug text-paper-dim">
        Press <span className="not-italic text-brass">Run Loop</span> to watch each
        stage explain itself here.
      </p>
    </div>
  );
}

function NextSteps({
  suggestions,
  disabled,
  onPick,
}: {
  suggestions: FollowUpSuggestion[];
  disabled: boolean;
  onPick: (s: FollowUpSuggestion) => void;
}) {
  return (
    <section>
      <div className="eyebrow mb-2 text-brass">What to try next</div>
      <ul className="divide-y divide-rule border-y border-rule">
        {suggestions.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(s)}
              className="group flex w-full items-start gap-3 py-3 text-left transition disabled:opacity-40"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] leading-snug text-paper transition group-hover:text-brass-bright">
                  {s.question}
                </span>
                <span className="mt-1 block text-[11.5px] leading-snug text-paper-mute">
                  {s.whyItHelps}
                </span>
              </span>
              <ArrowUpRight
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-paper-faint transition group-hover:text-brass"
                strokeWidth={1.6}
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AgentFleetCard({
  agents,
  isRunning,
  onRun,
}: {
  agents: AgentWorkerResult[];
  isRunning: boolean;
  onRun: () => void;
}) {
  return (
    <section className="border border-rule bg-ink-900/60">
      <div className="flex items-center justify-between border-b border-rule px-3 py-2">
        <span className="eyebrow inline-flex items-center gap-1.5">
          <Users className="h-3 w-3" strokeWidth={1.6} />
          Parallel agents
        </span>
        <button
          type="button"
          onClick={onRun}
          disabled={isRunning}
          className="font-mono text-[10px] text-paper-mute transition hover:text-brass-bright disabled:opacity-40"
        >
          {isRunning ? "Running…" : "Run 3 Agents"}
        </button>
      </div>
      <ul className="divide-y divide-rule">
        {agents.map((a) => {
          const tone = AGENT_TONE[a.status];
          return (
            <li key={a.id} className="px-3 py-2">
              <div className="flex items-center gap-2">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`} />
                <span className="min-w-0 flex-1 truncate text-[12px] text-paper">{a.name}</span>
                <span className={`font-mono text-[10px] ${tone.text}`}>{a.status}</span>
                <span className="w-12 text-right font-mono text-[10px] tabular-nums text-paper-faint">
                  {a.durationMs}ms
                </span>
              </div>
              <p className="mt-0.5 truncate pl-3.5 font-mono text-[10.5px] text-paper-mute" title={a.finding}>
                {a.finding}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function LeanGateSummary({ leanAudit }: { leanAudit: LeanAuditResult }) {
  const checks = [
    { label: "sorry", ok: !leanAudit.hasSorry, value: leanAudit.hasSorry ? "found" : "0" },
    { label: "admit", ok: !leanAudit.hasAdmit, value: leanAudit.hasAdmit ? "found" : "0" },
    {
      label: "axioms",
      ok: leanAudit.customAxioms.length === 0,
      value: String(leanAudit.customAxioms.length),
    },
    {
      label: "theorems",
      ok: leanAudit.theorems.length > 0,
      value: String(leanAudit.theorems.length),
    },
  ];

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between">
        <span className="eyebrow">Lean gate</span>
        <span
          className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
            leanAudit.passed ? "text-verdigris" : "text-vermilion"
          }`}
        >
          {leanAudit.passed ? "open" : "blocked"}
        </span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px]">
        {checks.map((c) => (
          <span key={c.label} className="text-paper-mute">
            {c.label}{" "}
            <span className={`tabular-nums ${c.ok ? "text-verdigris" : "text-vermilion"}`}>
              {c.value}
            </span>
          </span>
        ))}
      </div>
      {leanAudit.diagnostics.length === 0 ? (
        <p className="mt-2 font-mono text-[11px] leading-relaxed text-verdigris">
          ✓ {leanAudit.summary}
        </p>
      ) : (
        <ul className="mt-2.5 space-y-1.5">
          {leanAudit.diagnostics.map((d, idx) => (
            <li
              key={`${d.code}-${idx}`}
              className={`border-l-2 py-1 pl-2.5 font-mono text-[11px] leading-relaxed ${
                d.severity === "error"
                  ? "border-vermilion"
                  : d.severity === "warning"
                    ? "border-brass"
                    : "border-glacier"
              }`}
            >
              <span className="text-paper-faint tabular-nums">L{d.line}</span>{" "}
              <span
                className={
                  d.severity === "error"
                    ? "text-vermilion"
                    : d.severity === "warning"
                      ? "text-brass"
                      : "text-glacier"
                }
              >
                {d.code}
              </span>
              <div className="text-paper-dim">{d.message}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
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
  const [viewMode, setViewMode] = useState<ViewMode>("plain");
  const activeStageIdx = activeStep ? STAGE_ORDER.indexOf(activeStep.stage) : -1;

  const suggestions = useMemo(
    () =>
      generateFollowUpQuestions({
        leanAudit,
        obstructions,
        latestStatus,
        workspaceSlug: workspace.slug,
      }),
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

  const activeTab = VIEW_TABS.find((t) => t.id === viewMode) ?? VIEW_TABS[0];

  return (
    <aside className="flex h-full min-h-[480px] flex-col overflow-hidden border-l border-rule bg-ink-925">
      <div className="flex items-center justify-between gap-2 border-b border-rule px-5 py-3">
        <h2 className="font-display text-[18px] leading-none text-paper">
          What&apos;s happening
        </h2>
        <div
          role="tablist"
          aria-label="Explanation mode"
          className="relative grid grid-cols-3 border border-rule-strong bg-ink-950 p-0.5 text-[10.5px]"
        >
          <span
            aria-hidden="true"
            className={`absolute inset-y-0.5 left-0.5 w-[calc(33.333%-2px)] transition-transform duration-300 ease-out ${activeTab.pill}`}
          />
          {VIEW_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={viewMode === t.id}
              onClick={() => setViewMode(t.id)}
              className={`relative z-10 px-2.5 py-1 font-medium transition ${
                viewMode === t.id ? "text-ink-950" : "text-paper-mute hover:text-paper"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-10 pt-6">
        {viewMode === "plain" && (
          <div className="space-y-8">
            <figure className="relative pl-4">
              <span className="absolute inset-y-1 left-0 w-px bg-brass" />
              <figcaption className="eyebrow mb-1.5 text-brass">The goal</figcaption>
              <blockquote className="font-serif text-[16px] font-light italic leading-[1.5] text-paper">
                {workspace.goalPlain}
              </blockquote>
            </figure>

            {activeStep ? (
              <article key={activeStep.id}>
                <StepMeta step={activeStep} />
                <h3 className="mt-2.5 font-display text-[21px] leading-[1.2] text-paper">
                  {activeStep.plainTitle}
                </h3>
                <p className="mt-2.5 font-serif text-[14.5px] leading-[1.6] text-paper-dim">
                  {activeStep.plainExplanation}
                </p>
                <p className="mt-4 border-l border-rule-strong pl-3 font-serif text-[14px] italic leading-[1.55] text-paper">
                  <span className="eyebrow mb-1 block not-italic text-brass">Intuition</span>
                  {activeStep.mirrorAnalogy}
                </p>
              </article>
            ) : (
              <EmptyStep />
            )}

            <NextSteps suggestions={suggestions} disabled={isRunning} onPick={runSuggestion} />

            {agentFleet.length > 0 && (
              <AgentFleetCard agents={agentFleet} isRunning={isRunning} onRun={onRunAgentFleet} />
            )}
          </div>
        )}

        {viewMode === "play" && (
          <div className="py-2">
            <LilaPlayBoard isRunning={isRunning} onCompileClockLock={onCompileClockLock} />
          </div>
        )}

        {viewMode === "formal" && (
          <div className="space-y-8">
            {activeStep ? (
              <article key={activeStep.id}>
                <StepMeta step={activeStep} />
                <pre className="mt-3 overflow-x-auto whitespace-pre-wrap border border-rule bg-ink-950 p-3 font-mono text-[11.5px] leading-[1.65] text-verdigris">
                  {activeStep.formalOutput}
                </pre>

                {activeStep.countermodelWitness && (
                  <div className="mt-3 font-mono text-[11.5px]">
                    <span className="text-vermilion">witness </span>
                    <span className="text-paper">{activeStep.countermodelWitness}</span>
                  </div>
                )}

                {(activeStep.goalBefore || activeStep.goalAfter) && (
                  <div className="mt-3 border border-rule bg-ink-950 font-mono text-[11.5px] leading-relaxed">
                    {activeStep.goalBefore && (
                      <div className="flex gap-3 px-3 py-2 text-paper-mute">
                        <span className="select-none text-paper-faint">before</span>
                        <span className="min-w-0 break-words">
                          <span className="text-iris">⊢ </span>
                          {activeStep.goalBefore}
                        </span>
                      </div>
                    )}
                    {activeStep.goalBefore && activeStep.goalAfter && (
                      <div className="flex items-center border-y border-dashed border-rule px-3 py-0.5 text-paper-faint">
                        <ArrowDown className="h-3 w-3" strokeWidth={1.5} />
                      </div>
                    )}
                    {activeStep.goalAfter && (
                      <div className="flex gap-3 px-3 py-2 text-verdigris">
                        <span className="select-none text-paper-faint">after&nbsp;</span>
                        <span className="min-w-0 break-words">
                          <span className="text-iris">⊢ </span>
                          {activeStep.goalAfter}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </article>
            ) : (
              <EmptyStep />
            )}

            <ProofFlow activeIdx={activeStageIdx} status={activeStep?.status ?? null} />

            <LeanGateSummary leanAudit={leanAudit} />
          </div>
        )}
      </div>
    </aside>
  );
}
