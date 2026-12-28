# FlowMath

A realtime **Lean 4 + Mathlib Proof-Loop Understanding IDE** built for [Build Break](https://buildbreak.sh) on **Convex**, **Mastra**, and **Daytona**.

FlowMath turns formal theorem proving into an inspectable, playable 4-stage loop—**Obstruction Atlas → `<5s` Micro-World Falsifier → Failure-Driven Stage Decomposer → Lean 4 + Mathlib Gate & Plain-English Mirror**—with an interactive **Līlā Modular Clock Board** that compiles visual clicks directly into `0 sorry` Lean 4 proofs and a built-in **Proof Reel** video exporter.

## Build Break Stack

- **Convex** (`convex/`): Realtime schema (`workspaces`, `claims`, `obstructions`, `loopRuns`, `loopSteps`), reactive `useQuery`/`useMutation`/`useAction` client hooks (`src/hooks/useWorkspaceStore.ts`), Node actions (`convex/runLoop.ts`), and Orchestrator HTTP Actions (`convex/http.ts`: `GET /orchestrator/state`, `POST /orchestrator/run`).
- **Mastra** (`@mastra/core/workflows`): 4-step proof-loop workflow (`proposeStep → falsifyStep → decomposeStep → leanGateStep`) registered on `new Mastra({ workflows: { proofLoopWorkflow } })` (`convex/lib/mastraLoop.ts`).
- **Daytona** (`@daytonaio/sdk`): Isolated cloud sandbox execution for Python `<5s` countermodel falsifiers with timeout enforcement (`convex/lib/daytonaRunner.ts`), plus deterministic simulator fallback when `DAYTONA_API_KEY` is unset.
- **Frontend**: Vite + React 19 + TypeScript + Tailwind CSS v4.

## 7 Verified Starter Loops (All Compile with Real Lean 4.37.1 / Mathlib, `0 sorry`)

1. **FLWM Showcase: Why $4k + 3 \neq a^2 + b^2$** (MDL mod-4 quotient discovery → Lean 4)
2. **Mathlib Tough: Sophie Germain, Cauchy–Schwarz & Euler 4-Square** (`Mathlib.Tactic.Ring` + `nlinarith`)
3. **Mathlib Deep: Pell Hyperbola & Brahmagupta** (`Mathlib.Tactic.Ring` non-linear algebra)
4. **Even/Odd Parity & Induction Loop** (Beginner)
5. **Irrationality of $\sqrt{2}$ (Parity Descent)** (Intermediate)
6. **Infinitude of Primes (Euclid's Trap)** (Intermediate)
7. **Verified List Insertion Invariant** (Applied)

## Local Development & Ground-Truth Evals

```bash
npm install
npm test        # 20 unit tests (Lean gate, Mastra workflow, FlowMath synthesizer & falsifier)
npm run eval    # 29 ground-truth evals against real Lean 4.37.1, Mathlib, and Python 3
npm run dev     # Launches IDE + local /api/verify & /api/repair Lean 4 / Mathlib endpoints
```

To connect a live Convex backend and Daytona sandboxes:

```bash
cp .env.example .env.local
npx convex dev
```
