import { useState } from "react";
import { TopBar } from "./components/TopBar";
import { LedgerSidebar } from "./components/LedgerSidebar";
import { CodeEditorPane } from "./components/CodeEditorPane";
import { UnderstandingMirrorPane } from "./components/UnderstandingMirrorPane";
import { LoopTimelineBar } from "./components/LoopTimelineBar";
import { NewLoopModal } from "./components/NewLoopModal";
import { ProofReelModal } from "./components/ProofReelModal";
import { useWorkspaceStore } from "./hooks/useWorkspaceStore";
import {
  buildOrchestratorBrief,
  generateFollowUpQuestions,
} from "../convex/lib/proofCoach";

export function App() {
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [reelModalOpen, setReelModalOpen] = useState(false);
  const [showLedger, setShowLedger] = useState(false);
  const store = useWorkspaceStore();

  const clampedStepIdx =
    store.steps.length > 0
      ? Math.min(store.activeStepIdx, store.steps.length - 1)
      : 0;
  const activeStep = store.steps[clampedStepIdx] ?? null;

  const handleStepNext = () => {
    if (store.steps.length === 0) {
      void store.runLoop();
      return;
    }
    store.setActiveStepIdx((clampedStepIdx + 1) % store.steps.length);
  };

  const handleCopyOrchestratorBrief = async (): Promise<boolean> => {
    const followUps = generateFollowUpQuestions({
      leanAudit: store.leanAudit,
      obstructions: store.obstructions,
      latestStatus: store.latestRun.status,
      workspaceSlug: store.activeWorkspace.slug,
    });
    const brief = buildOrchestratorBrief({
      title: store.activeWorkspace.title,
      goalPlain: store.activeWorkspace.goalPlain,
      leanAudit: store.leanAudit,
      claims: store.claims,
      obstructions: store.obstructions,
      agentFleet: store.agentFleet,
      followUps,
    });
    try {
      await navigator.clipboard.writeText(brief);
      return true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = brief;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        return ok;
      } catch {
        return false;
      }
    }
  };

  return (
    <div className="grain flex h-screen flex-col overflow-hidden bg-ink-950 text-paper">
      <TopBar
        workspaces={store.workspaces}
        activeWorkspace={store.activeWorkspace}
        latestRun={store.latestRun}
        isRunning={store.isRunning}
        isConvexConnected={store.isConvexConnected}
        showLedger={showLedger}
        onToggleLedger={() => setShowLedger((v) => !v)}
        onCopyOrchestratorBrief={handleCopyOrchestratorBrief}
        onSelectWorkspace={store.selectWorkspace}
        onRunLoop={() => void store.runLoop()}
        onAutoRepair={() => void store.autoRepairLean()}
        onStepNext={handleStepNext}
        onOpenNewModal={() => setNewModalOpen(true)}
        onOpenReelModal={() => setReelModalOpen(true)}
      />

      <LoopTimelineBar
        steps={store.steps}
        activeStepIdx={clampedStepIdx}
        onSelectStep={store.setActiveStepIdx}
      />

      <main
        className={`grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:overflow-hidden ${
          showLedger
            ? "lg:grid-cols-[280px_minmax(0,1.05fr)_minmax(0,0.95fr)]"
            : "lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]"
        }`}
      >
        {showLedger && (
          <LedgerSidebar
            claims={store.claims}
            obstructions={store.obstructions}
            onTestIdea={(idea) => void store.runLoop(idea)}
            onAddObstruction={store.addObstruction}
          />
        )}

        <UnderstandingMirrorPane
          workspace={store.activeWorkspace}
          activeStep={activeStep}
          leanAudit={store.leanAudit}
          obstructions={store.obstructions}
          latestStatus={store.latestRun.status}
          agentFleet={store.agentFleet}
          isRunning={store.isRunning}
          onCompileClockLock={(m, r, k) => void store.compileClockLock(m, r, k)}
          onFlowMathSubmit={(prompt) => void store.applyFlowMathPrompt(prompt)}
          onAutoRepair={() => void store.autoRepairLean()}
          onRunAgentFleet={() => void store.runAgentFleet()}
        />

        <CodeEditorPane
          leanCode={store.activeWorkspace.leanCode}
          falsifierCode={store.activeWorkspace.falsifierCode}
          loopConfig={store.activeWorkspace.loopConfig}
          leanAudit={store.leanAudit}
          isRunning={store.isRunning}
          activeStep={activeStep}
          onChangeLeanCode={store.updateLeanCode}
          onChangeFalsifierCode={store.updateFalsifierCode}
          onUpdateLoopConfig={store.updateLoopConfig}
          onFlowMathSubmit={(prompt) => void store.applyFlowMathPrompt(prompt)}
        />
      </main>

      <NewLoopModal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        onCreate={store.createCustomWorkspace}
      />

      <ProofReelModal
        open={reelModalOpen}
        onClose={() => setReelModalOpen(false)}
        data={{
          workspace: store.activeWorkspace,
          steps: store.steps,
          obstructions: store.obstructions,
          leanAudit: store.leanAudit,
        }}
      />
    </div>
  );
}

export default App;
