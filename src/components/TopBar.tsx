import { useState } from "react";
import { Check, Copy, Film, PanelLeft, Play, Plus, SkipForward, Wrench } from "lucide-react";
import type { LoopRunMeta, WorkspaceView } from "../types/ide";

interface TopBarProps {
  workspaces: WorkspaceView[];
  activeWorkspace: WorkspaceView;
  latestRun: LoopRunMeta;
  isRunning: boolean;
  isConvexConnected: boolean;
  showLedger: boolean;
  onToggleLedger: () => void;
  onCopyOrchestratorBrief: () => Promise<void>;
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
  passed: { label: "Passed", dot: "bg-verdigris", text: "text-verdigris" },
  failed: { label: "Falsified", dot: "bg-vermilion", text: "text-vermilion" },
  decomposed: { label: "Decomposed", dot: "bg-iris", text: "text-iris" },
  running: { label: "Running", dot: "bg-brass", text: "text-brass" },
};

const ghostButton =
  "inline-flex h-[28px] items-center gap-1.5 whitespace-nowrap rounded-sm px-2.5 text-[12px] text-paper-mute transition hover:bg-ink-850 hover:text-paper disabled:opacity-40";

function LogoMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-6 w-6 shrink-0" fill="none" aria-hidden="true">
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

export function TopBar({
  workspaces,
  activeWorkspace,
  latestRun,
  isRunning,
  isConvexConnected,
  showLedger,
  onToggleLedger,
  onCopyOrchestratorBrief,
  onSelectWorkspace,
  onRunLoop,
  onAutoRepair,
  onStepNext,
  onOpenNewModal,
  onOpenReelModal,
}: TopBarProps) {
  const [copiedBrief, setCopiedBrief] = useState(false);
  const status = RUN_STATUS[isRunning ? "running" : latestRun.status];
  const backendNote = [
    isConvexConnected ? "Convex live" : "Local demo",
    latestRun.orchestratorMode === "mastra-live" ? "Mastra live" : "Mastra local",
    latestRun.sandboxMode === "daytona" ? "Daytona cloud" : "Sandbox simulated",
  ].join(" · ");

  return (
    <header className="relative z-20 border-b border-rule bg-ink-925">
      <div className="flex items-center justify-between gap-4 px-4 py-2">
        {/* Identity + specimen */}
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="flex shrink-0 items-center gap-2">
            <LogoMark />
            <span className="font-display text-[19px] italic leading-none tracking-tight text-paper">
              FlowMath
            </span>
          </div>

          <span className="hidden h-5 w-px shrink-0 bg-rule sm:block" />

          <select
            aria-label="Select specimen"
            value={activeWorkspace.id}
            onChange={(e) => onSelectWorkspace(e.target.value)}
            className="instrument-select min-w-0 max-w-[300px] truncate rounded-none border-0 bg-transparent py-0.5 pl-0 font-display text-[15px] leading-tight text-paper-dim transition hover:text-paper focus:text-paper focus:outline-none"
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.title} ({ws.difficulty})
              </option>
            ))}
          </select>
        </div>

        {/* Status + controls */}
        <div className="flex shrink-0 items-center gap-1">
          <div
            className="mr-2 hidden items-center gap-1.5 whitespace-nowrap md:flex"
            title={backendNote}
            aria-label={`Latest loop: ${status.label}. ${backendNote}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${status.dot} ${
                isRunning ? "animate-pulse-soft" : ""
              }`}
            />
            <span className={`font-mono text-[10.5px] ${status.text}`}>{status.label}</span>
          </div>

          <button
            type="button"
            onClick={onToggleLedger}
            title={showLedger ? "Hide Claim Ledger & Atlas" : "Show Claim Ledger & Atlas"}
            className={`${ghostButton} ${showLedger ? "text-brass-bright" : ""}`}
          >
            <PanelLeft className="h-3.5 w-3.5" strokeWidth={1.6} />
            Ledger
          </button>
          <button
            type="button"
            onClick={() => {
              void onCopyOrchestratorBrief().then(() => {
                setCopiedBrief(true);
                setTimeout(() => setCopiedBrief(false), 1800);
              });
            }}
            title="Copy structured JSON brief (Obstruction Atlas + open sub-lemmas + next moves) for an Orchestrator model"
            className={`${ghostButton} hover:text-verdigris`}
          >
            {copiedBrief ? (
              <>
                <Check className="h-3.5 w-3.5 text-verdigris" strokeWidth={1.8} />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
                Brief
              </>
            )}
          </button>
          <button type="button" onClick={onStepNext} className={ghostButton}>
            <SkipForward className="h-3.5 w-3.5" strokeWidth={1.6} />
            Step
          </button>
          <button type="button" onClick={onOpenReelModal} className={ghostButton}>
            <Film className="h-3.5 w-3.5" strokeWidth={1.6} />
            Reel
          </button>
          <button
            type="button"
            onClick={onAutoRepair}
            disabled={isRunning}
            title="Run multi-round Lean 4 + Mathlib tactic auto-repair"
            className={`${ghostButton} hover:text-iris`}
          >
            <Wrench className="h-3.5 w-3.5" strokeWidth={1.6} />
            Repair
          </button>
          <button type="button" onClick={onOpenNewModal} className={ghostButton}>
            <Plus className="h-3.5 w-3.5" strokeWidth={1.6} />
            New
          </button>

          <button
            type="button"
            onClick={onRunLoop}
            disabled={isRunning}
            className="relative ml-1.5 inline-flex h-[28px] items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-sm bg-brass px-3.5 text-[12px] font-semibold text-ink-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_0_0_1px_var(--color-brass-deep)] transition hover:bg-brass-bright disabled:cursor-progress"
          >
            <Play className="h-3 w-3 fill-current" />
            {isRunning ? "Running…" : "Run Loop"}
            {isRunning && (
              <span className="absolute inset-y-0 left-0 w-1/3 animate-scan bg-gradient-to-r from-transparent via-white/35 to-transparent" />
            )}
          </button>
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
