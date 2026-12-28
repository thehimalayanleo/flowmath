# Hackathon log

- **Project:** FlowMath
- **Event:** Build Break
- **What it does:** Realtime Lean 4 and proof-loop IDE with a plain-English understanding mirror, micro-world falsification, and failure-driven stage decomposition.
- **Live app:** https://www.ajinkyamulay.com/flowmath/
- **Repo:** https://github.com/thehimalayanleo/flowmath
- **Frontend:** https://www.ajinkyamulay.com/flowmath/ (GitHub Pages)
- **Convex deployment:** https://tame-reindeer-195.convex.cloud (HTTP Actions: https://tame-reindeer-195.convex.site)
- **Components:** none
- **Partner stack:** convex, daytona, mastra
- **Convex features:** schema, tables, indexes, queries, mutations, internal mutations, actions, HTTP actions, realtime queries
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-25T00:15:00Z
- **Last updated:** 2026-12-28T02:00:00Z

## Partner evidence

- **Convex:** schema, indexes, queries, mutations, internal mutations, Node action, HTTP actions (`GET /orchestrator/state`, `POST /orchestrator/run`), and live `useQuery`/`useMutation`/`useAction` client hooks (`convex/schema.ts`, `convex/workspaces.ts`, `convex/loopEngine.ts`, `convex/runLoop.ts`, `convex/http.ts`, `src/hooks/useWorkspaceStore.ts`, `src/main.tsx`)
- **Daytona:** Python `<5s` micro-world falsifier runner via `@daytonaio/sdk` with timeout enforcement and deterministic simulator fallback when `DAYTONA_API_KEY` is unset (`convex/lib/daytonaRunner.ts`, `convex/runLoop.ts`)
- **Mastra:** 4-step `@mastra/core/workflows` proof-loop workflow (`proposeStep -> falsifyStep -> decomposeStep -> leanGateStep`) registered on `Mastra` and executed via `createRunAsync().start()` (`convex/lib/mastraLoop.ts`, `convex/runLoop.ts`)

## Log

### 2026-12-25 - 171ba11
Built the initial FlowMath web IDE for constructing and understanding Lean 4 proof loops across verified starter theorems (FLWM mod-4 showcase, Mathlib Pell/Brahmagupta, Parity & Induction, Irrationality of sqrt(2), Infinitude of Primes, and Verified List Insertion Invariant) plus a custom loop builder. Added a deterministic zero-sorry/zero-admit Lean 4 gate, Obstruction Atlas trap filter, split IDE with plain-English mirror, scrubbable loop timeline, Līlā modular clock board, and Proof Reel canvas exporter (`src/App.tsx`, `src/components/`, `convex/lib/leanGate.ts`, `convex/lib/starters.ts`, `tests/`). Wired Convex schema and functions (`convex/schema.ts`, `convex/workspaces.ts`, `convex/loopEngine.ts`, `convex/runLoop.ts`) with Mastra (`convex/lib/mastraLoop.ts`) and Daytona (`convex/lib/daytonaRunner.ts`); Convex features: schema, tables, indexes, queries, mutations, internal mutations, actions.

### 2026-12-27 - 0ceba4c
Wired live Convex `useQuery`/`useMutation`/`useAction` hooks with automatic offline local fallback (`src/hooks/useWorkspaceStore.ts`), added Orchestrator HTTP Actions (`convex/http.ts`: `GET /orchestrator/state`, `POST /orchestrator/run`), replaced the Mastra stub with a 4-step `@mastra/core/workflows` workflow (`convex/lib/mastraLoop.ts`), and wired Daytona `timeoutSec` (`convex/lib/daytonaRunner.ts`). Added Dead-End Hunt + shareable streak card (`src/components/LilaPlayBoard.tsx`), tougher Mathlib proofs (`sophie_germain`, `cauchy_schwarz_2d`, `euler_four_square`), follow-up proof coach & 3-agent parallel fleet (`convex/lib/proofCoach.ts`), and redesigned the UI into a calm Timeline-First layout (`src/App.tsx`, `src/components/`). Convex features: realtime queries, mutations, actions, HTTP actions.

### 2026-12-28 - working tree
Pre-submission reliability and security audit pass: replaced regex-only fallback falsifier with a safe arithmetic evaluator so simulated Daytona mode accurately verifies true custom claims and kills Euler's `n^2 + n + 41` at `n = 40` (`convex/lib/flowMath.ts`, `convex/lib/daytonaRunner.ts`, `src/hooks/useWorkspaceStore.ts`); added debounced editor drafts, proper workspace ordering, live Convex `runAgentFleet` & `autoRepairLean` feedback, and error handling across Convex mutations/actions (`convex/workspaces.ts`, `convex/runLoop.ts`, `src/hooks/useWorkspaceStore.ts`); added CORS preflight and strict slug/body validation to Orchestrator HTTP Actions (`convex/http.ts`); fixed false-positive local `/api/repair` when Lean is absent (`vite.config.ts`); and removed stale draft specs and hardcoded local paths (`evals/groundTruth.eval.test.ts`).
