# ProofLoop Studio — Design Spec

**Date:** 2026-12-24  
**Event:** Build Break (https://buildbreak.sh)  
**Target Directory:** `/Users/ajinkyamulay/.gemini/antigravity/scratch/proofloop-studio`

## 1. Intent & Why

Formal theorem proving in Lean 4 is powerful and machine-checkable, but opaque to newcomers and tedious to iterate on. Meanwhile, modern proof-search harnesses (active `<5s` falsification, obstruction atlases, failure-driven stage decomposition, and plain-English mirrors) live in CLI scripts that regular builders never see.

**ProofLoop Studio** is a realtime web IDE built on **Convex + Mastra + Daytona** that lets anyone create, run, and inspect formal math/Lean 4 proof loops—and actually *understand what is happening* at every step.

## 2. Goals, Non-Goals, Anti-Goals

### Goals
- **3-Pane Split Proof-Loop IDE:**
  1. **Left Pane (Claim Ledger & Obstruction Atlas):** Hierarchical stage tree (`OPEN`, `FALSIFIED`, `DECOMPOSED`, `PROVED_LEAN`) and live list of killed ideas with countermodel witnesses.
  2. **Center Pane (Lean 4 + Falsifier + Loop Builder Editor):** Editable Lean 4 source, Python `<5s` countermodel falsifier script, and visual Loop Pipeline configurator (`Propose → Falsify → Decompose → Lean Gate → Mirror`).
  3. **Right Pane ("What's Happening" Plain-English Mirror):** Step-by-step plain-English explanation (Līlā-style) synced to the active loop step, with a **Formal ↔ Plain** goal-state toggle and visual countermodel breakdown.
  4. **Bottom Strip (Live Loop Timeline):** Interactive 4-stage pipeline strip (`Propose → Falsify <5s → Decompose → Lean Gate`) with step scrubbing and status badges (`0 sorry`, axiom check, execution runtime).
- **Clean Starter Loops (Zero Erdős Content):**
  1. *Even/Odd Parity & Induction* (fast beginner loop)
  2. *Irrationality of $\sqrt{2}$* (classic infinite-descent + parity countermodel)
  3. *Infinitude of Primes* (Euclid construction + finite-list falsifier)
  4. *Insertion-Sort Loop Invariant* (verified program invariant in Lean 4)
  5. *Blank Custom Loop* (user-authored conjecture, falsifier, and Lean goal)
- **Real Build Break Partner Stack:**
  - **Convex:** Realtime database (`projects`, `claims`, `obstructions`, `loopRuns`, `loopSteps`), reactive queries (`useQuery`), mutations, and Node actions.
  - **Mastra (`@mastra/core`):** Structured multi-step proof-loop workflow & agent definitions (`Proposer`, `FalsifierAnalyzer`, `StageDecomposer`, `PlainEnglishMirror`) wired into Convex Node actions.
  - **Daytona (`@daytonaio/sdk`):** Isolated cloud sandbox runner for executing Python `<5s` countermodel checks and Lean 4 compilation/gate checks (`0 sorry`, no custom axioms), with a deterministic built-in sandbox-simulation fallback when `DAYTONA_API_KEY` is not yet configured so the app is always interactive out of the box.
- **Build Break Compliance:**
  - `.agents/skills/buildbreak/` checked into the repo.
  - Evidence-based `hackathon.md` at project root reflecting only verified files, Convex features, and partner usage.
  - Never commit or push automatically.

### Non-Goals
- No Erdős problem data, conjecture tables, or domain-specific number-theory research files.
- No multi-user auth requirement for v1 (single-click interactive playground so Build Break judges can test immediately).
- No full Language Server Protocol (LSP) streaming over WebSockets for v1; targeted compiler-gate diagnostics per run/step are sufficient and cleaner.

### Anti-Goals
- Never fake a "PROVED" badge when `sorry` or `admit` is present in Lean code. The Lean gate must deterministically reject `sorry`, `admit`, and non-standard axioms.
- Never hide *why* a loop step failed; every falsification must surface the concrete countermodel witness and plain-English explanation.

## 3. Approaches Considered

1. **Approach A — ProofLoop Studio (`Convex + Mastra + Daytona`) [Selected]**
   - Real Convex realtime state + Mastra loop orchestration + Daytona sandboxed execution (with built-in replay/local fallback when API keys are absent).
   - *Why selected:* Strongest technical depth and Build Break partner fit; actually runs real proof-loop mechanics while staying instantly usable for judges.
2. **Approach B — LeanMirror Workbench (`Convex + Mastra + Supermemory`)**
   - Pure TS/LLM loop builder with cross-session memory, no sandbox runner.
   - *Tradeoff:* Faster to deploy but lacks real sandboxed Python/Lean execution.
3. **Approach C — LeanPlay Sandbox (`Convex + Daytona + Sentry`)**
   - Code-first runner without agentic loop orchestration.
   - *Tradeoff:* Simpler, but weaker on the "helps build basic loops for folks" goal.

## 4. Technical Architecture

- **Frontend:** Vite + React 19 + TypeScript + Tailwind CSS v4, dark high-contrast IDE aesthetic (`#0B0E14` canvas, `#131822` panels, crisp monospace code pane, emerald/amber/rose status tokens).
- **Backend (`convex/`):**
  - `convex/schema.ts`: Tables `workspaces`, `claims`, `obstructions`, `loopRuns`, `loopSteps` with indexes.
  - `convex/workspaces.ts`: Queries/mutations to list/load/seed starter workspaces and create custom loops, plus update Lean/Falsifier/Loop config.
  - `convex/loopEngine.ts`: Queries/mutations to read/write loop runs, steps, claims, and obstructions.
  - `convex/runLoop.ts` (`"use node"`): Convex action orchestrating **Mastra** (`@mastra/core`) agents/workflow + **Daytona** (`@daytonaio/sdk`) sandbox execution for Python falsification & Lean 4 verification, with a deterministic built-in verification engine when `DAYTONA_API_KEY` / LLM keys are unset.
- **Core Domain Modules (`src/lib/` & `convex/lib/`):**
  - `leanGate.ts`: Deterministic static & compiler-output verifier (`0 sorry`, `0 admit`, axiom whitelist check, structured diagnostics).
  - `starters.ts`: The 4 clean starter proof-loop projects (zero Erdős content).
  - `mastraLoop.ts`: Mastra (`@mastra/core`) workflow & agents for Propose → Falsify → Decompose → Plain-English Mirror.
  - `daytonaRunner.ts`: Daytona (`@daytonaio/sdk`) sandbox wrapper for Python `<5s` falsifier and Lean 4 execution, plus transparent fallback mode indicator.
- **Testing:** Vitest unit tests covering `leanGate`, starter templates, obstruction filtering, and loop-step state transitions, plus `npm run build` typecheck/bundle verification.
