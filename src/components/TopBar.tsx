import { Film, Play, Plus, SkipForward, Cpu, Wrench } from "lucide-react";
import type { LoopRunMeta, WorkspaceView } from "../types/ide";

interface TopBarProps {
  workspaces: WorkspaceView[];
  activeWorkspace: WorkspaceView;
  latestRun: LoopRunMeta;
  isRunning: boolean;
  isConvexConnected: boolean;
  onSelectWorkspace: (id: string) => void;
  onRunLoop: () => void;
  onAutoRepair: () => void;
  onStepNext: () => void;
  onOpenNewModal: () => void;
  onOpenReelModal: () => void;
}

const RUN_STATUS: Record<
  LoopRunMeta["status"],
  { label: string; dot: string; text: string }
> = {
  passed: { label: "Gate passed", dot: "bg-verdigris", text: "text-verdigris" },
  failed: { label: "Falsified", dot: "bg-vermilion", text: "text-vermilion" },
  decomposed: { label: "Decomposed", dot: "bg-iris", text: "text-iris" },
  running: { label: "Running", dot: "bg-brass", text: "text-brass" },
};

function LogoMark() {
  return (
    <svg
      viewBox="0 0 32 32"
      className="h-7 w-7 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="16" cy="16" r="15" stroke="var(--color-rule-strong)" />
      <path
        d="M24.5 11.2A10 10 0 1 0 26 16"
        stroke="var(--color-brass)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M22.6 9.6l2.1 1.7-.8 2.6"
        stroke="var(--color-brass)"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12.5 11v10M12.5 16h7"
        stroke="var(--color-paper)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Readout({
  label,
  value,
  live,
}: {
  label: string;
  value: string;
  live: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5 whitespace-nowrap px-2.5">
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
          live ? "bg-verdigris shadow-[0_0_6px_var(--color-verdigris)]" : "bg-paper-faint"
        }`}
      />
      <span className="eyebrow tracking-[0.08em]">{label}</span>
      <span className="font-mono text-[10.5px] text-paper-dim">{value}</span>
    </div>
  );
}

export function TopBar({
  workspaces,
  activeWorkspace,
  latestRun,
  isRunning,
  isConvexConnected,
  onSelectWorkspace,
  onRunLoop,
  onAutoRepair,
  onStepNext,
  onOpenNewModal,
  onOpenReelModal,
}: TopBarProps) {
  const status = RUN_STATUS[isRunning ? "running" : latestRun.status];

  return (
    <header className="relative z-20 border-b border-rule bg-ink-925">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 lg:flex-nowrap">
        {/* Identity */}
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="flex shrink-0 items-center gap-2.5">
            <LogoMark />
            <div className="leading-none">
              <div className="flex items-baseline gap-1.5">
                <span className="font-display text-[20px] italic leading-none tracking-tight text-paper">
                  FlowMath
                </span>
                <span className="eyebrow text-brass">Lean 4</span>
              </div>
              <p className="mt-1 hidden font-mono text-[9.5px] tracking-wide text-paper-mute 2xl:block">
                a Lean 4 proof instrument
              </p>
            </div>
          </div>

          <div className="hidden h-7 w-px shrink-0 bg-rule sm:block" />

          {/* Specimen selector */}
          <label className="flex min-w-0 flex-col gap-0.5">
            <span className="eyebrow">Specimen</span>
            <select
              aria-label="Select starter proof loop"
              value={activeWorkspace.id}
              onChange={(e) => onSelectWorkspace(e.target.value)}
              className="instrument-select w-full min-w-[140px] max-w-[260px] truncate rounded-none border-0 border-b border-rule-strong bg-transparent py-0.5 pl-0 font-display text-[16px] leading-tight text-paper transition hover:border-brass/60 focus:border-brass focus:outline-none 2xl:max-w-[320px]"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.title} ({ws.difficulty})
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Controls */}
        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden items-center divide-x divide-rule rounded-sm border border-rule bg-ink-950/60 py-1 xl:flex">
            <div className="flex items-center px-2 text-paper-mute">
              <Cpu className="h-3.5 w-3.5" strokeWidth={1.5} />
            </div>
            <Readout
              label="Convex"
              value={isConvexConnected ? "Live" : "Local Demo"}
              live={isConvexConnected}
            />
            <Readout
              label="Mastra"
              value={latestRun.orchestratorMode === "mastra-live" ? "Live" : "Local"}
              live={latestRun.orchestratorMode === "mastra-live"}
            />
            <Readout
              label="Daytona"
              value={latestRun.sandboxMode === "daytona" ? "Cloud" : "Sim"}
              live={latestRun.sandboxMode === "daytona"}
            />
          </div>

          <div
            className="hidden items-center gap-1.5 whitespace-nowrap md:flex"
            aria-label={
              latestRun.status === "passed"
                ? "Latest loop passed"
                : "Latest loop needs attention"
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${status.dot} ${
                isRunning ? "animate-pulse-soft" : ""
              }`}
            />
            <span className={`font-mono text-[11px] ${status.text}`}>
              {status.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onStepNext}
              className="group inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-sm border border-rule-strong px-2.5 text-[12px] font-medium text-paper-dim transition hover:border-paper-mute hover:text-paper"
            >
              <SkipForward className="h-3.5 w-3.5" strokeWidth={1.6} />
              Step
            </button>

            <button
              type="button"
              onClick={onOpenReelModal}
              className="inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-sm border border-rule-strong px-2.5 text-[12px] font-medium text-paper-dim transition hover:border-brass/60 hover:text-brass-bright"
            >
              <Film className="h-3.5 w-3.5" strokeWidth={1.6} />
              Reel
            </button>

            <button
              type="button"
              onClick={onOpenNewModal}
              className="inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-sm border border-rule-strong px-2.5 text-[12px] font-medium text-paper-dim transition hover:border-brass/60 hover:text-brass-bright"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.6} />
              New Loop
            </button>

            <button
              type="button"
              onClick={onAutoRepair}
              disabled={isRunning}
              title="Run multi-round Lean 4 + Mathlib tactic auto-repair"
              className="inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-sm border border-iris/50 bg-iris/10 px-2.5 text-[12px] font-medium text-iris transition hover:bg-iris/20 disabled:opacity-40"
            >
              <Wrench className="h-3.5 w-3.5" strokeWidth={1.6} />
              Repair
            </button>

            <button
              type="button"
              onClick={onRunLoop}
              disabled={isRunning}
              className="relative inline-flex h-[30px] items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-sm bg-brass px-3.5 text-[12px] font-semibold text-ink-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_0_0_1px_var(--color-brass-deep)] transition hover:bg-brass-bright disabled:cursor-progress"
            >
              <Play className="h-3 w-3 fill-current" />
              {isRunning ? "Running Loop..." : "Run Loop"}
              {isRunning && (
                <span className="absolute inset-y-0 left-0 w-1/3 animate-scan bg-gradient-to-r from-transparent via-white/35 to-transparent" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Running hairline */}
      <div className="absolute inset-x-0 -bottom-px h-px overflow-hidden">
        {isRunning && (
          <div className="h-full w-1/4 animate-scan bg-gradient-to-r from-transparent via-brass to-transparent" />
        )}
      </div>
    </header>
  );
}
