import { ChevronLeft, ChevronRight } from "lucide-react";
import type { CSSProperties } from "react";
import type { LoopStepView } from "../types/ide";

interface LoopTimelineBarProps {
  steps: LoopStepView[];
  activeStepIdx: number;
  onSelectStep: (idx: number) => void;
}

const TONE: Record<LoopStepView["status"], { dot: string; text: string; line: string }> = {
  passed: { dot: "bg-verdigris border-verdigris", text: "text-verdigris", line: "bg-verdigris/50" },
  failed: { dot: "bg-vermilion border-vermilion", text: "text-vermilion", line: "bg-vermilion/50" },
  decomposed: { dot: "bg-iris border-iris", text: "text-iris", line: "bg-iris/50" },
  running: { dot: "bg-brass border-brass animate-pulse-soft", text: "text-brass", line: "bg-brass/50" },
};

export function LoopTimelineBar({
  steps,
  activeStepIdx,
  onSelectStep,
}: LoopTimelineBarProps) {
  const totalMs = steps.reduce((sum, s) => sum + s.durationMs, 0);
  const maxIdx = Math.max(steps.length - 1, 0);

  return (
    <footer className="relative z-10 flex items-stretch border-t border-rule bg-ink-925">
      {/* Label + transport */}
      <div className="flex shrink-0 items-center gap-3 border-r border-rule px-4 py-2.5">
        <div className="leading-none">
          <div className="eyebrow">Loop trace</div>
          <div className="mt-1 font-mono text-[10px] text-paper-faint tabular-nums">
            {totalMs}ms total
          </div>
        </div>
        <div className="flex items-center">
          <button
            type="button"
            disabled={activeStepIdx <= 0}
            onClick={() => onSelectStep(Math.max(0, activeStepIdx - 1))}
            className="flex h-7 w-7 items-center justify-center border border-rule-strong text-paper-dim transition hover:border-paper-mute hover:text-paper disabled:opacity-30 disabled:hover:border-rule-strong"
            aria-label="Previous step"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={activeStepIdx >= steps.length - 1}
            onClick={() =>
              onSelectStep(Math.min(steps.length - 1, activeStepIdx + 1))
            }
            className="-ml-px flex h-7 w-7 items-center justify-center border border-rule-strong text-paper-dim transition hover:border-paper-mute hover:text-paper disabled:opacity-30 disabled:hover:border-rule-strong"
            aria-label="Next step"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Track */}
      <div className="no-scrollbar min-w-0 flex-1 overflow-x-auto px-4">
        {steps.length === 0 ? (
          <div className="flex h-full items-center gap-3">
            <span className="h-px w-10 bg-rule-strong" />
            <span className="font-serif text-[13px] italic text-paper-mute">
              No steps yet. Press Run Loop to execute the 4-stage pipeline.
            </span>
          </div>
        ) : (
          <div className="relative min-w-max pb-1.5 pt-1.5">
            <div className="flex gap-1">
              {steps.map((step, idx) => {
                const isSelected = idx === activeStepIdx;
                const tone = TONE[step.status];
                const isLast = idx === steps.length - 1;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => onSelectStep(idx)}
                    aria-current={isSelected ? "step" : undefined}
                    className={`group relative min-w-[132px] flex-1 rounded-sm px-2 pb-1 pt-1.5 text-left transition-colors ${
                      isSelected ? "bg-ink-850/80" : "hover:bg-ink-875"
                    }`}
                  >
                    {/* Rail segment */}
                    <div className="relative flex h-3 items-center">
                      {!isLast && (
                        <span className={`absolute -right-3 left-1.5 h-px ${tone.line}`} />
                      )}
                      <span
                        className={`relative z-10 h-2.5 w-2.5 rounded-full border transition ${
                          isSelected
                            ? `${tone.dot} ring-1 ring-brass ring-offset-2 ring-offset-ink-850`
                            : `${tone.dot} opacity-60 group-hover:opacity-100`
                        }`}
                      />
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          isSelected ? "text-brass" : "text-paper-faint"
                        }`}
                      >
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span
                        className={`font-mono text-[11px] font-medium tracking-wide transition ${
                          isSelected ? "text-paper" : "text-paper-mute group-hover:text-paper-dim"
                        }`}
                      >
                        {step.stage}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[9.5px] text-paper-faint tabular-nums">
                      {step.durationMs}ms · <span className={tone.text}>{step.status}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {steps.length > 1 && (
              <input
                type="range"
                min={0}
                max={maxIdx}
                step={1}
                value={Math.min(activeStepIdx, maxIdx)}
                onChange={(e) => onSelectStep(Number(e.target.value))}
                aria-label="Scrub loop timeline"
                style={
                  {
                    "--fill": `${(Math.min(activeStepIdx, maxIdx) / maxIdx) * 100}%`,
                  } as CSSProperties
                }
                className="dial mt-1.5 block h-3 w-full opacity-75 transition hover:opacity-100 focus-visible:opacity-100"
              />
            )}
          </div>
        )}
      </div>

      {/* Counter */}
      <div className="hidden shrink-0 items-center border-l border-rule px-5 sm:flex">
        <div className="text-right leading-none">
          <div className="eyebrow">Step</div>
          <div className="mt-1 font-display text-[22px] text-paper tabular-nums">
            {steps.length === 0 ? 0 : activeStepIdx + 1}
            <span className="font-mono text-[11px] text-paper-mute"> / {steps.length}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
