import { ArrowLeft, ArrowRight } from "lucide-react";
import type { CSSProperties } from "react";
import type { LoopStepView } from "../types/ide";

interface LoopTimelineBarProps {
  steps: LoopStepView[];
  activeStepIdx: number;
  onSelectStep: (idx: number) => void;
}

export const STAGE_LABEL: Record<LoopStepView["stage"], string> = {
  PROPOSE: "Obstruction Atlas",
  FALSIFY: "Falsify <5s",
  DECOMPOSE: "Decompose",
  LEAN_GATE: "Lean 4 Gate",
};

const PLACEHOLDER_STAGES: LoopStepView["stage"][] = [
  "PROPOSE",
  "FALSIFY",
  "DECOMPOSE",
  "LEAN_GATE",
];

const TONE: Record<
  LoopStepView["status"],
  { node: string; text: string; color: string }
> = {
  passed: { node: "border-verdigris bg-verdigris", text: "text-verdigris", color: "var(--color-verdigris)" },
  failed: { node: "border-vermilion bg-vermilion", text: "text-vermilion", color: "var(--color-vermilion)" },
  decomposed: { node: "border-iris bg-iris", text: "text-iris", color: "var(--color-iris)" },
  running: { node: "border-brass bg-brass animate-pulse-soft", text: "text-brass", color: "var(--color-brass)" },
};

const navButton =
  "flex h-8 w-8 items-center justify-center rounded-full border border-rule-strong text-paper-dim transition hover:border-brass hover:text-brass disabled:opacity-25 disabled:hover:border-rule-strong disabled:hover:text-paper-dim";

export function LoopTimelineBar({
  steps,
  activeStepIdx,
  onSelectStep,
}: LoopTimelineBarProps) {
  const maxIdx = Math.max(steps.length - 1, 0);
  const current = Math.min(activeStepIdx, maxIdx);
  const totalMs = steps.reduce((sum, s) => sum + s.durationMs, 0);
  const isEmpty = steps.length === 0;
  const nodes: { step: LoopStepView | null; stage: LoopStepView["stage"] }[] = isEmpty
    ? PLACEHOLDER_STAGES.map((stage) => ({ step: null, stage }))
    : steps.map((step) => ({ step, stage: step.stage }));

  return (
    <nav
      aria-label="Proof timeline"
      className="relative z-20 border-b border-rule bg-ink-925/60 px-8 py-4"
    >
      <div className="flex items-center gap-6">
        <button
          type="button"
          disabled={isEmpty || current <= 0}
          onClick={() => onSelectStep(Math.max(0, current - 1))}
          className={navButton}
          aria-label="Previous step"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.6} />
        </button>

        <div className="no-scrollbar min-w-0 flex-1 overflow-x-auto">
          <ol className="flex min-w-max items-start">
            {nodes.map(({ step, stage }, idx, arr) => {
              const isActive = !!step && idx === current;
              const isPast = !!step && idx < current;
              const tone = step ? TONE[step.status] : null;
              const isLast = idx === arr.length - 1;
              return (
                <li key={step ? step.id : stage} className="flex min-w-[168px] flex-1 items-start">
                  <button
                    type="button"
                    disabled={!step}
                    onClick={() => onSelectStep(idx)}
                    aria-current={isActive ? "step" : undefined}
                    className="group flex shrink-0 items-start gap-3 rounded-md px-2 py-1 text-left transition enabled:hover:bg-ink-875 disabled:cursor-default"
                  >
                    <span
                      className={`mt-1 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition ${
                        tone
                          ? isActive
                            ? `${tone.node} ring-2 ring-brass/70 ring-offset-2 ring-offset-ink-925`
                            : `${tone.node} opacity-55 group-hover:opacity-100`
                          : "border-rule-strong bg-transparent"
                      }`}
                    />
                    <span className="leading-tight">
                      <span
                        className={`block text-[13px] transition ${
                          isActive
                            ? "font-medium text-paper"
                            : step
                              ? "text-paper-mute group-hover:text-paper-dim"
                              : "text-paper-faint"
                        }`}
                      >
                        <span className="mr-1 tabular-nums">{idx + 1}.</span>
                        {STAGE_LABEL[stage]}
                      </span>
                      <span className="mt-1 block font-mono text-[10.5px] tabular-nums text-paper-faint">
                        {step ? (
                          <>
                            {step.durationMs}ms ·{" "}
                            <span className={tone?.text}>{step.status}</span>
                          </>
                        ) : (
                          "waiting"
                        )}
                      </span>
                    </span>
                  </button>
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className="mx-3 mt-[11px] h-px min-w-6 flex-1"
                      style={{
                        background:
                          isPast && tone ? tone.color : "var(--color-rule-strong)",
                        opacity: isPast ? 0.6 : 1,
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ol>

          {steps.length > 1 && (
            <input
              type="range"
              min={0}
              max={maxIdx}
              step={1}
              value={current}
              onChange={(e) => onSelectStep(Number(e.target.value))}
              aria-label="Scrub proof timeline"
              style={{ "--fill": `${(current / maxIdx) * 100}%` } as CSSProperties}
              className="dial mt-3 block h-3 w-full opacity-50 transition hover:opacity-100 focus-visible:opacity-100"
            />
          )}
        </div>

        <button
          type="button"
          disabled={isEmpty || current >= maxIdx}
          onClick={() => onSelectStep(Math.min(maxIdx, current + 1))}
          className={navButton}
          aria-label="Next step"
        >
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} />
        </button>

        <div className="hidden shrink-0 text-right leading-none sm:block">
          <div className="font-display text-[20px] tabular-nums text-paper">
            {isEmpty ? 0 : current + 1}
            <span className="font-mono text-[11px] text-paper-mute"> / {steps.length}</span>
          </div>
          <div className="mt-1 font-mono text-[10px] tabular-nums text-paper-faint">
            {isEmpty ? "press Run Loop" : `${totalMs}ms total`}
          </div>
        </div>
      </div>
    </nav>
  );
}
