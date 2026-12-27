import type {
  ClaimStatus,
  LoopPipelineConfig,
  LoopStageName,
} from "../../convex/lib/starters";

export interface WorkspaceView {
  id: string;
  slug: string;
  title: string;
  difficulty: string;
  domain: string;
  summary: string;
  goalPlain: string;
  leanCode: string;
  falsifierCode: string;
  loopConfig: LoopPipelineConfig;
}

export interface ClaimView {
  id: string;
  claimKey: string;
  title: string;
  status: ClaimStatus;
  formalStatement: string;
  plainSummary: string;
  parentKey?: string;
  stageOrder: number;
}

export interface ObstructionView {
  id: string;
  title: string;
  pattern: string;
  witness: string;
  reason: string;
}

export interface LoopStepView {
  id: string;
  stepIndex: number;
  stage: LoopStageName;
  status: "passed" | "failed" | "decomposed" | "running";
  durationMs: number;
  formalOutput: string;
  plainTitle: string;
  plainExplanation: string;
  mirrorAnalogy: string;
  countermodelWitness?: string;
  goalBefore?: string;
  goalAfter?: string;
}

export interface LoopRunMeta {
  status: "running" | "passed" | "failed" | "decomposed";
  sandboxMode: "daytona" | "simulated";
  orchestratorMode: "mastra-live" | "mastra-local";
  summary: string;
}
