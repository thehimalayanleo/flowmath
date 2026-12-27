# Hackathon log

- **Project:** FlowMath
- **Event:** Build Break
- **What it does:** Realtime Lean 4 and proof-loop IDE with a plain-English understanding mirror, micro-world falsification, and failure-driven stage decomposition.
- **Live app:** not deployed
- **Repo:** https://github.com/thehimalayanleo/flowmath
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** none
- **Partner stack:** convex, daytona, mastra
- **Convex features:** schema, tables, indexes, queries, mutations, internal mutations, actions, HTTP actions, realtime queries
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-25T00:15:00Z
- **Last updated:** 2026-12-27T23:00:00Z

## Partner evidence

- **Convex:** schema, indexes, queries, mutations, internal mutations, Node action, HTTP actions (`GET /orchestrator/state`, `POST /orchestrator/run`), and live `useQuery`/`useMutation`/`useAction` client hooks (`convex/schema.ts`, `convex/workspaces.ts`, `convex/loopEngine.ts`, `convex/runLoop.ts`, `convex/http.ts`, `src/hooks/useWorkspaceStore.ts`, `src/main.tsx`)
- **Daytona:** Python `<5s` micro-world falsifier runner via `@daytonaio/sdk` with timeout enforcement and deterministic simulator fallback when `DAYTONA_API_KEY` is unset (`convex/lib/daytonaRunner.ts`, `convex/runLoop.ts`)
- **Mastra:** 4-step `@mastra/core/workflows` proof-loop workflow (`proposeStep -> falsifyStep -> decomposeStep -> leanGateStep`) registered on `Mastra` and executed via `createRunAsync().start()` (`convex/lib/mastraLoop.ts`, `convex/runLoop.ts`)

## Log

### 2026-12-25 - working tree
Built the initial ProofLoop Studio web IDE for constructing and understanding Lean 4 proof loops across four verified starter theorems (Even/Odd Parity & Induction, Irrationality of sqrt(2), Infinitude of Primes, and Verified List Insertion Invariant) plus a custom loop builder. Added a deterministic zero-sorry/zero-admit Lean 4 gate, Obstruction Atlas trap filter, 3-pane split IDE with plain-English mirror and scrubbable loop timeline, and 10 Vitest unit tests (`src/App.tsx`, `src/components/`, `convex/lib/leanGate.ts`, `convex/lib/starters.ts`, `tests/`). Wired Convex schema and functions (`convex/schema.ts`, `convex/workspaces.ts`, `convex/loopEngine.ts`, `convex/runLoop.ts`) with Mastra (`convex/lib/mastraLoop.ts`) and Daytona (`convex/lib/daytonaRunner.ts`); Convex features: schema, tables, indexes, queries, mutations, internal mutations, actions.

### 2026-12-27 - working tree
Closed all technical audit gaps before Week 2 submission: wired live Convex `useQuery`/`useMutation`/`useAction` hooks (`src/hooks/useWorkspaceStore.ts`) and added Orchestrator HTTP Actions (`convex/http.ts`: `GET /orchestrator/state`, `POST /orchestrator/run`); replaced the Mastra stub with a real 4-step `@mastra/core/workflows` workflow (`convex/lib/mastraLoop.ts`) and wired Daytona `timeoutSec` (`convex/lib/daytonaRunner.ts`); added Duolingo-style Dead-End Hunt + shareable streak card (`src/components/LilaPlayBoard.tsx`), tougher Mathlib proofs (`sophie_germain`, `cauchy_schwarz_2d`, `euler_four_square`), follow-up proof coach & 3-agent parallel fleet (`convex/lib/proofCoach.ts`), and simplified the entire UI into a calm Timeline-First layout (`src/App.tsx`, `src/components/`); verified `npm test` (15/15), `npm run build`, and `npx convex dev --once`. Convex features: realtime queries, mutations, actions, HTTP actions.
