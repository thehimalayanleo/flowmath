# ProofLoop Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build ProofLoop Studio—a realtime Lean 4 + proof-loop IDE with live plain-English understanding—on Convex, Mastra (`@mastra/core`), and Daytona (`@daytonaio/sdk`), complete with Build Break skill files and `hackathon.md`.

**Architecture:** Vite + React + TypeScript + Tailwind frontend subscribed to Convex realtime tables (`workspaces`, `claims`, `obstructions`, `loopRuns`, `loopSteps`). A Convex Node action (`convex/runLoop.ts`) executes the 4-stage proof loop via Mastra (`Propose → Falsify → Decompose → Lean Gate + Mirror`) and runs Python/Lean verification via Daytona (`@daytonaio/sdk`), falling back cleanly to a deterministic local verifier when external API keys are unset so the IDE is immediately interactive.

**Tech Stack:** Vite, React 19, TypeScript, Tailwind CSS v4, Convex (`convex`), Mastra (`@mastra/core`), Daytona (`@daytonaio/sdk`), Lucide React, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-24-proofloop-studio-design.md`

## Global Constraints

- Zero Erdős content anywhere in code, starters, docs, or tests.
- Never open `.env` files or write secrets/emails into `hackathon.md`.
- Never run `git commit` or `git push`.
- Lean Gate must deterministically reject `sorry`, `admit`, and non-standard axioms (never fake `PROVED_LEAN`).
- Build Break skill files must exist at `.agents/skills/buildbreak/` (`SKILL.md`, `references/log-format.md`, `references/partners.md`).

## Review Focus

- `sorry` / `admit` hidden inside comments vs actual tactic code: Lean gate must ignore `--` line comments and `/- ... -/` block comments while catching real `sorry` / `admit`.
- Empty or malformed custom loop inputs (blank conjecture title, empty Lean code): UI and mutations must validate gracefully without crashing.
- Missing `DAYTONA_API_KEY` or LLM API keys: `runLoop` must transparently switch to deterministic built-in simulation mode and label the mode clearly (`sandbox: simulated` vs `sandbox: daytona`) rather than throwing unhandled 500s.
- Obstruction deduplication: Re-running a loop must not duplicate identical killed mechanisms in the Obstruction Atlas.
- Unconfigured Convex URL (`VITE_CONVEX_URL` missing during pure local preview): UI must still render an interactive local demo mode with a clear banner explaining how to connect `npx convex dev`.

---

### Task 1: Scaffold Project, Dependencies, and Build Break Skill Files

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/index.css`, `src/main.tsx`
- Create: `.agents/skills/buildbreak/SKILL.md`, `.agents/skills/buildbreak/references/log-format.md`, `.agents/skills/buildbreak/references/partners.md`
- Create: `.env.example`, `.gitignore`

**Interfaces:**
- Produces: Working Vite + React + Tailwind + Vitest + Convex + Mastra + Daytona project skeleton.

- [ ] **Step 1:** Initialize `package.json` with `react`, `react-dom`, `convex`, `@mastra/core`, `@daytonaio/sdk`, `lucide-react`, and devDeps `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `typescript`, `vitest`, `@types/react`, `@types/react-dom`.
- [ ] **Step 2:** Copy Build Break skill files into `.agents/skills/buildbreak/`.
- [ ] **Step 3:** Run `npm install` and verify `npx vitest --version` and `npx tsc --version` succeed.

---

### Task 2: Deterministic Lean Gate, Obstruction Filter, and Starter Templates

**Files:**
- Create: `convex/lib/leanGate.ts`
- Create: `convex/lib/starters.ts`
- Test: `tests/leanGate.test.ts`

**Interfaces:**
- Produces:
  - `auditLeanSource(source: string): LeanAuditResult` (`{ passed: boolean; hasSorry: boolean; hasAdmit: boolean; customAxioms: string[]; theorems: string[]; diagnostics: Diagnostic[] }`)
  - `matchesObstruction(idea: string, obstructions: ObstructionRecord[]): ObstructionRecord | null`
  - `STARTER_WORKSPACES: StarterWorkspace[]` (4 clean non-Erdős math/Lean starters: Parity & Induction, Irrationality of √2, Infinitude of Primes, Insertion-Sort Invariant)

- [ ] **Step 1:** Write failing unit tests in `tests/leanGate.test.ts` covering: real `sorry` rejection, `admit` rejection, commented-out `-- sorry` / `/- sorry -/` allowed, custom `axiom` detection, clean proof acceptance, obstruction matching, and asserting zero Erdős references in `STARTER_WORKSPACES`.
- [ ] **Step 2:** Run `npx vitest run tests/leanGate.test.ts` to confirm failure.
- [ ] **Step 3:** Implement `convex/lib/leanGate.ts` and `convex/lib/starters.ts`.
- [ ] **Step 4:** Run `npx vitest run tests/leanGate.test.ts` and confirm all tests pass.

---

### Task 3: Convex Schema, Queries, and Mutations

**Files:**
- Create: `convex/schema.ts`
- Create: `convex/workspaces.ts`
- Create: `convex/loopEngine.ts`
- Create: `convex/tsconfig.json`

**Interfaces:**
- Consumes: `STARTER_WORKSPACES` from `convex/lib/starters.ts`, `auditLeanSource` from `convex/lib/leanGate.ts`.
- Produces:
  - Convex tables: `workspaces`, `claims`, `obstructions`, `loopRuns`, `loopSteps`
  - Public queries: `workspaces.list`, `workspaces.getFull`
  - Public mutations: `workspaces.seedStarters`, `workspaces.createCustom`, `workspaces.updateCode`, `workspaces.addObstruction`, `loopEngine.recordStep`, `loopEngine.completeRun`

- [ ] **Step 1:** Implement `convex/schema.ts` with indexes on `workspaceId`, `runId`, and `slug`.
- [ ] **Step 2:** Implement `convex/workspaces.ts` (seed, list, getFull with claims/obstructions/runs/steps, createCustom, updateCode, addObstruction with deduplication).
- [ ] **Step 3:** Implement `convex/loopEngine.ts` (startRun, recordStep, completeRun, upsertClaim).
- [ ] **Step 4:** Verify TypeScript compilation (`npx tsc --noEmit`).

---

### Task 4: Mastra Proof-Loop Workflow & Daytona Sandbox Runner

**Files:**
- Create: `convex/lib/mastraLoop.ts`
- Create: `convex/lib/daytonaRunner.ts`
- Create: `convex/runLoop.ts` (`"use node"`)
- Test: `tests/loopPipeline.test.ts`

**Interfaces:**
- Consumes: `auditLeanSource`, `matchesObstruction` from `convex/lib/leanGate.ts`; `@mastra/core`; `@daytonaio/sdk`.
- Produces:
  - `buildProofLoopWorkflow()` using `@mastra/core` (`Agent` / structured loop steps)
  - `runInDaytonaSandbox(opts: SandboxRunInput): Promise<SandboxRunResult>` using `@daytonaio/sdk` with transparent deterministic fallback when `DAYTONA_API_KEY` is absent.
  - Convex Node action `runLoop.executeLoop` that runs all 4 stages (`Propose → Falsify <5s → Decompose → Lean Gate + Plain-English Mirror`) and persists each step in realtime to Convex.

- [ ] **Step 1:** Write unit tests in `tests/loopPipeline.test.ts` testing simulated Daytona execution, fallback labeling, and 4-stage loop execution output.
- [ ] **Step 2:** Implement `convex/lib/daytonaRunner.ts` with real `@daytonaio/sdk` integration + deterministic fallback.
- [ ] **Step 3:** Implement `convex/lib/mastraLoop.ts` with `@mastra/core` agent/step orchestration and plain-English Līlā mirror generator.
- [ ] **Step 4:** Implement `convex/runLoop.ts` (`"use node"`) Convex action wiring Mastra + Daytona + Convex mutations.
- [ ] **Step 5:** Run `npx vitest run` and verify all tests pass.

---

### Task 5: ProofLoop Studio 3-Pane IDE UI

**Files:**
- Create: `src/types/ide.ts`
- Create: `src/hooks/useWorkspaceStore.ts` (bridges live Convex `useQuery`/`useMutation`/`useAction` with an automatic local-demo fallback when `VITE_CONVEX_URL` is unset)
- Create: `src/components/TopBar.tsx`
- Create: `src/components/LedgerSidebar.tsx` (Stage Tree + Obstruction Atlas)
- Create: `src/components/CodeEditorPane.tsx` (Lean 4 / Python Falsifier / Visual Loop Pipeline tabs + live Lean Gate badge)
- Create: `src/components/UnderstandingMirrorPane.tsx` ("What's Happening" plain-English Līlā mirror + Formal ↔ Plain toggle + countermodel visualizer)
- Create: `src/components/LoopTimelineBar.tsx` (scrubbable 4-stage bottom strip)
- Create: `src/components/NewLoopModal.tsx` (create a custom loop in 10 seconds)
- Modify: `src/App.tsx`, `src/main.tsx`, `src/index.css`

**Interfaces:**
- Consumes: `STARTER_WORKSPACES`, `auditLeanSource`, Convex API (when configured).
- Produces: Full interactive 3-pane ProofLoop Studio web app.

- [ ] **Step 1:** Build shared types (`src/types/ide.ts`) and dual-mode Convex/local store hook (`src/hooks/useWorkspaceStore.ts`).
- [ ] **Step 2:** Build `TopBar`, `LedgerSidebar`, `CodeEditorPane`, `UnderstandingMirrorPane`, `LoopTimelineBar`, and `NewLoopModal`.
- [ ] **Step 3:** Wire `src/App.tsx` and `src/main.tsx` with `ConvexProvider` when `VITE_CONVEX_URL` is configured and clean dark IDE styling in `src/index.css`.
- [ ] **Step 4:** Run `npm run build` and `npx tsc --noEmit` to confirm zero build or type errors.

---

### Task 6: Verification & Build Break `hackathon.md`

**Files:**
- Create: `hackathon.md`
- Create: `README.md`

- [ ] **Step 1:** Run full test suite (`npx vitest run`) and production build (`npm run build`).
- [ ] **Step 2:** Run the Build Break skill workflow strictly: verify all partner signals (`convex`, `mastra`, `daytona`), run redaction scan (no emails, secrets, or Erdős info), and write `hackathon.md` at project root.
- [ ] **Step 3:** Confirm `git status` shows no unintended commits or pushes, and present `hackathon.md` to the user.
