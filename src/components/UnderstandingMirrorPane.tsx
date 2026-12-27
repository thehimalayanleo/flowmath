import { useState } from "react";
import { ArrowDown, Compass } from "lucide-react";
import type { LeanAuditResult } from "../../convex/lib/leanGate";
import type { LoopStepView, WorkspaceView } from "../types/ide";
import { LilaPlayBoard } from "./LilaPlayBoard";

interface UnderstandingMirrorPaneProps {
  workspace: WorkspaceView;
  activeStep: LoopStepView | null;
  leanAudit: LeanAuditResult;
  isRunning: boolean;
  onCompileClockLock: (
    modulus: number,
    forbiddenResidue: number,
    numSquares: 2 | 3
  ) => void;
}

const STAGE_ORDER: LoopStepView["stage"][] = [
  "PROPOSE",
  "FALSIFY",
  "DECOMPOSE",
  "LEAN_GATE",
];

const STEP_TONE: Record<LoopStepView["status"], { text: string; bg: string; label: string }> = {
  passed: { text: "text-verdigris", bg: "bg-verdigris", label: "passed" },
  failed: { text: "text-vermilion", bg: "bg-vermilion", label: "failed" },
  decomposed: { text: "text-iris", bg: "bg-iris", label: "decomposed" },
  running: { text: "text-brass", bg: "bg-brass", label: "running" },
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
    <figure className="mt-6">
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
        {/* Loop-back arc: the gate feeds the atlas on the next pass */}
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

        {/* Connectors */}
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

        {/* Nodes */}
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

function GateCheck({ ok, label, value }: { ok: boolean; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 bg-ink-900 px-3 py-2">
      <span className="text-[11.5px] text-paper-dim">{label}</span>
      <span
        className={`font-mono text-[11px] tabular-nums ${ok ? "text-verdigris" : "text-vermilion"}`}
      >
        {value}
      </span>
    </div>
  );
}

export function UnderstandingMirrorPane({
  workspace,
  activeStep,
  leanAudit,
  isRunning,
  onCompileClockLock,
}: UnderstandingMirrorPaneProps) {
  const [viewMode, setViewMode] = useState<"plain" | "play" | "formal">("play");
  const tone = activeStep ? STEP_TONE[activeStep.status] : null;
  const activeStageIdx = activeStep ? STAGE_ORDER.indexOf(activeStep.stage) : -1;

  return (
    <aside className="flex h-full min-h-[480px] flex-col overflow-hidden border-l border-rule bg-ink-925">
      {/* Header + toggle */}
      <div className="flex items-end justify-between gap-2 border-b border-rule px-5 pb-3 pt-4">
        <div>
          <div className="eyebrow text-glacier">Understanding mirror</div>
          <h2 className="mt-1 font-display text-[22px] leading-none text-paper">
            What&apos;s Happening
          </h2>
        </div>
        <div
          role="tablist"
          aria-label="Explanation mode"
          className="relative grid grid-cols-3 border border-rule-strong bg-ink-950 p-0.5 text-[10.5px]"
        >
          <span
            aria-hidden="true"
            className={`absolute inset-y-0.5 left-0.5 w-[calc(33.333%-2px)] transition-transform duration-300 ease-out ${
              viewMode === "plain"
                ? "translate-x-0 bg-paper"
                : viewMode === "play"
                  ? "translate-x-full bg-brass"
                  : "translate-x-[200%] bg-verdigris"
            }`}
          />
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "plain"}
            onClick={() => setViewMode("plain")}
            className={`relative z-10 px-2 py-1 font-medium transition ${
              viewMode === "plain" ? "text-ink-950" : "text-paper-mute hover:text-paper"
            }`}
          >
            Plain
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "play"}
            onClick={() => setViewMode("play")}
            className={`relative z-10 px-2 py-1 font-medium transition ${
              viewMode === "play" ? "text-ink-950" : "text-paper-mute hover:text-paper"
            }`}
          >
            Play
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "formal"}
            onClick={() => setViewMode("formal")}
            className={`relative z-10 px-2 py-1 font-medium transition ${
              viewMode === "formal" ? "text-ink-950" : "text-paper-mute hover:text-paper"
            }`}
          >
            Formal
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-8 pt-5">
        {viewMode === "play" && (
          <div className="mb-6">
            <LilaPlayBoard
              isRunning={isRunning}
              onCompileClockLock={onCompileClockLock}
            />
          </div>
        )}
        {/* Goal epigraph */}
        <figure className="relative pl-4">
          <span className="absolute inset-y-1 left-0 w-px bg-brass" />
          <figcaption className="eyebrow mb-1.5 text-brass">The goal, in plain English</figcaption>
          <blockquote className="font-serif text-[17px] font-light italic leading-[1.45] text-paper">
            {workspace.goalPlain}
          </blockquote>
          <div className="mt-2 font-mono text-[10px] text-paper-faint">
            {workspace.domain} · {workspace.difficulty}
          </div>
        </figure>

        {/* Proof flow schematic: where we are in the loop */}
        <ProofFlow activeIdx={activeStageIdx} status={activeStep?.status ?? null} />

        {/* Active step */}
        {activeStep && tone ? (
          <article key={activeStep.id} className="mt-6">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <span className="font-display text-[34px] leading-none text-paper-faint tabular-nums">
                  {String(activeStep.stepIndex + 1).padStart(2, "0")}
                </span>
                <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-paper-dim">
                  {activeStep.stage}
                </span>
                <span className={`font-mono text-[10.5px] ${tone.text}`}>
                  · {tone.label}
                </span>
              </div>
              <span className="font-mono text-[10px] text-paper-mute tabular-nums">
                {activeStep.durationMs}ms
              </span>
            </div>

            <h3 className="mt-3 font-display text-[23px] leading-[1.15] text-paper">
              {activeStep.plainTitle}
            </h3>

            {viewMode === "plain" ? (
              <>
                <p className="mt-3 font-serif text-[15px] leading-[1.6] text-paper-dim">
                  {activeStep.plainExplanation}
                </p>

                <aside className="mt-5 border border-rule bg-ink-900 px-4 py-3.5">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-[18px] leading-none text-brass">※</span>
                    <span className="eyebrow text-brass">Intuition</span>
                  </div>
                  <p className="mt-2 font-serif text-[14.5px] italic leading-[1.55] text-paper">
                    {activeStep.mirrorAnalogy}
                  </p>
                </aside>
              </>
            ) : (
              <div className="mt-4 border border-rule bg-ink-950">
                <div className="flex items-center justify-between border-b border-rule px-3 py-1.5">
                  <span className="eyebrow">stdout</span>
                  <span className="font-mono text-[10px] text-paper-faint">
                    step_{activeStep.stepIndex + 1}.log
                  </span>
                </div>
                <pre className="overflow-x-auto whitespace-pre-wrap p-3 font-mono text-[11.5px] leading-[1.65] text-verdigris">
                  {activeStep.formalOutput}
                </pre>
              </div>
            )}

            {activeStep.countermodelWitness && (
              <div className="crop-marks mt-5 border border-vermilion/35 bg-vermilion/[0.05] px-4 py-3">
                <div className="eyebrow text-vermilion">Countermodel / surrogate witness</div>
                <code className="mt-1.5 block text-[13px] text-paper">
                  {activeStep.countermodelWitness}
                </code>
              </div>
            )}

            {(activeStep.goalBefore || activeStep.goalAfter) && (
              <div className="mt-5">
                <div className="eyebrow mb-2">Goal state</div>
                <div className="border border-rule bg-ink-950 font-mono text-[11.5px] leading-relaxed">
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
                    <div className="flex items-center gap-2 border-y border-dashed border-rule px-3 py-0.5 text-paper-faint">
                      <ArrowDown className="h-3 w-3" strokeWidth={1.5} />
                    </div>
                  )}
                  {activeStep.goalAfter && (
                    <div className="flex gap-3 bg-verdigris/[0.05] px-3 py-2 text-verdigris">
                      <span className="select-none text-paper-faint">after&nbsp;</span>
                      <span className="min-w-0 break-words">
                        <span className="text-iris">⊢ </span>
                        {activeStep.goalAfter}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </article>
        ) : (
          <div className="mt-6 border border-dashed border-rule px-5 py-8 text-center">
            <Compass className="mx-auto mb-3 h-5 w-5 text-paper-faint" strokeWidth={1.4} />
            <p className="font-serif text-[15px] italic leading-snug text-paper-dim">
              Press <span className="not-italic text-brass">Run Loop</span> to
              watch each stage explain itself here.
            </p>
          </div>
        )}

        {/* Lean Gate diagnostics */}
        <section className="mt-8">
          <div className="mb-2.5 flex items-baseline justify-between border-b border-rule pb-2">
            <h3 className="font-display text-[18px] leading-none text-paper">
              Live Lean 4 Gate
            </h3>
            <span
              className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
                leanAudit.passed ? "text-verdigris" : "text-vermilion"
              }`}
            >
              {leanAudit.passed ? "open" : "blocked"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-px border border-rule bg-rule">
            <GateCheck ok={!leanAudit.hasSorry} label="sorry" value={leanAudit.hasSorry ? "found" : "0"} />
            <GateCheck ok={!leanAudit.hasAdmit} label="admit" value={leanAudit.hasAdmit ? "found" : "0"} />
            <GateCheck
              ok={leanAudit.customAxioms.length === 0}
              label="custom axioms"
              value={String(leanAudit.customAxioms.length)}
            />
            <GateCheck
              ok={leanAudit.theorems.length > 0}
              label="theorems"
              value={String(leanAudit.theorems.length)}
            />
          </div>

          {leanAudit.diagnostics.length === 0 ? (
            <p className="mt-3 flex items-start gap-2 text-[12px] leading-relaxed text-verdigris">
              <span className="font-mono">✓</span>
              <span>{leanAudit.summary}</span>
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {leanAudit.diagnostics.map((d, idx) => (
                <li
                  key={`${d.code}-${idx}`}
                  className={`flex gap-3 border-l-2 bg-ink-900 py-2 pl-3 pr-3 ${
                    d.severity === "error"
                      ? "border-vermilion"
                      : d.severity === "warning"
                        ? "border-brass"
                        : "border-glacier"
                  }`}
                >
                  <span className="shrink-0 pt-px font-mono text-[10.5px] text-paper-mute tabular-nums">
                    L{d.line}
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`font-mono text-[11px] ${
                        d.severity === "error"
                          ? "text-vermilion"
                          : d.severity === "warning"
                            ? "text-brass"
                            : "text-glacier"
                      }`}
                    >
                      {d.code}
                    </div>
                    <p
                      className={`mt-1 leading-relaxed text-paper-dim ${
                        viewMode === "plain"
                          ? "font-serif text-[13.5px]"
                          : "font-mono text-[11px]"
                      }`}
                    >
                      {viewMode === "plain" ? d.plainEnglish : d.message}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  );
}
