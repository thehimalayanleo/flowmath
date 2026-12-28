import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  Film,
  PanelLeft,
  Play,
  Plus,
  SkipForward,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { LoopRunMeta, WorkspaceView } from "../types/ide";

interface TopBarProps {
  workspaces: WorkspaceView[];
  activeWorkspace: WorkspaceView;
  latestRun: LoopRunMeta;
  isRunning: boolean;
  isConvexConnected: boolean;
  showLedger: boolean;
  onToggleLedger: () => void;
  onCopyOrchestratorBrief: () => Promise<boolean>;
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

interface MenuItem {
  id: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  onSelect: () => void;
  disabled?: boolean;
  active?: boolean;
  keepOpen?: boolean;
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const status = RUN_STATUS[isRunning ? "running" : latestRun.status];
  const backendNote = [
    isConvexConnected ? "Convex live" : "Local demo",
    latestRun.orchestratorMode === "mastra-live" ? "Mastra live" : "Mastra local",
    latestRun.sandboxMode === "daytona" ? "Daytona cloud" : "Sandbox simulated",
  ].join(" · ");

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const items: MenuItem[] = [
    {
      id: "ledger",
      label: showLedger ? "Hide Ledger" : "Show Ledger",
      hint: "Claims and Obstruction Atlas",
      icon: PanelLeft,
      onSelect: onToggleLedger,
      active: showLedger,
    },
    {
      id: "brief",
      label: copiedBrief ? "Copied" : "Copy Orchestrator Brief",
      hint: "JSON brief for an orchestrator model",
      icon: copiedBrief ? Check : Copy,
      keepOpen: true,
      onSelect: () => {
        void onCopyOrchestratorBrief()
          .then((ok) => {
            if (!ok) return;
            setCopiedBrief(true);
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
            copyTimerRef.current = setTimeout(() => setCopiedBrief(false), 1800);
          })
          .catch(() => {});
      },
    },
    {
      id: "repair",
      label: "Auto-Repair",
      hint: "Multi-round Lean tactic repair",
      icon: Wrench,
      onSelect: onAutoRepair,
      disabled: isRunning,
    },
    {
      id: "step",
      label: "Step Forward",
      hint: "Advance the timeline one step",
      icon: SkipForward,
      onSelect: onStepNext,
      disabled: isRunning,
    },
    {
      id: "reel",
      label: "Export Reel",
      hint: "Shareable proof reel",
      icon: Film,
      onSelect: onOpenReelModal,
    },
    {
      id: "new",
      label: "New Loop",
      hint: "Start from your own claim",
      icon: Plus,
      onSelect: onOpenNewModal,
    },
  ];

  return (
    <header className="relative z-30 border-b border-rule bg-ink-925">
      <div className="flex items-center justify-between gap-6 px-8 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-5">
          <div className="flex shrink-0 items-center gap-2.5">
            <LogoMark />
            <span className="font-display text-[20px] italic leading-none tracking-tight text-paper">
              FlowMath
            </span>
          </div>
          <span className="hidden h-5 w-px shrink-0 bg-rule sm:block" />
          <select
            aria-label="Select specimen"
            value={activeWorkspace.id}
            onChange={(e) => onSelectWorkspace(e.target.value)}
            className="instrument-select min-w-0 max-w-[340px] truncate rounded-none border-0 bg-transparent py-0.5 pl-0 font-display text-[15px] leading-tight text-paper-dim transition hover:text-paper focus:text-paper focus:outline-none"
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.title} ({ws.difficulty})
              </option>
            ))}
          </select>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span
            role="status"
            title={`${status.label} · ${backendNote}`}
            aria-label={`Latest loop: ${status.label}. ${backendNote}`}
            className={`h-2 w-2 rounded-full ${status.dot} ${isRunning ? "animate-pulse-soft" : ""}`}
          />

          <button
            type="button"
            onClick={onRunLoop}
            disabled={isRunning}
            className="relative inline-flex h-8 items-center gap-2 overflow-hidden whitespace-nowrap rounded-sm bg-brass px-4 text-[12.5px] font-semibold text-ink-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_0_0_1px_var(--color-brass-deep)] transition hover:bg-brass-bright disabled:cursor-progress"
          >
            <Play className="h-3 w-3 fill-current" />
            {isRunning ? "Running…" : "Run Loop"}
            {isRunning && (
              <span className="absolute inset-y-0 left-0 w-1/3 animate-scan bg-gradient-to-r from-transparent via-white/35 to-transparent" />
            )}
          </button>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-sm border px-3 text-[12.5px] transition ${
                menuOpen
                  ? "border-rule-strong bg-ink-850 text-paper"
                  : "border-rule text-paper-mute hover:border-rule-strong hover:text-paper"
              }`}
            >
              Tools
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${menuOpen ? "rotate-180" : ""}`}
                strokeWidth={1.6}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-[calc(100%+8px)] w-[264px] overflow-hidden rounded-md border border-rule-strong bg-ink-900/95 py-1.5 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.7)] backdrop-blur"
              >
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onClick={() => {
                        item.onSelect();
                        if (!item.keepOpen) setMenuOpen(false);
                      }}
                      className="group flex w-full items-start gap-3 px-3.5 py-2 text-left transition hover:bg-ink-850 disabled:opacity-40 disabled:hover:bg-transparent"
                    >
                      <Icon
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          item.active || item.icon === Check
                            ? "text-verdigris"
                            : "text-paper-faint group-hover:text-brass"
                        }`}
                        strokeWidth={1.6}
                      />
                      <span className="min-w-0">
                        <span className="block text-[12.5px] text-paper">{item.label}</span>
                        <span className="block text-[11px] text-paper-mute">{item.hint}</span>
                      </span>
                    </button>
                  );
                })}
                <div className="mt-1.5 border-t border-rule px-3.5 pt-2 font-mono text-[10px] text-paper-faint">
                  {backendNote}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="absolute inset-x-0 -bottom-px h-px overflow-hidden">
        {isRunning && (
          <div className="h-full w-1/4 animate-scan bg-gradient-to-r from-transparent via-brass to-transparent" />
        )}
      </div>
    </header>
  );
}
