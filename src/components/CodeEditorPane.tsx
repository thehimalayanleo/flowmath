import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";
import type { LeanAuditResult } from "../../convex/lib/leanGate";
import type { LoopPipelineConfig } from "../../convex/lib/starters";
import type { LoopStepView } from "../types/ide";
import { STAGE_LABEL } from "./LoopTimelineBar";

interface CodeEditorPaneProps {
  leanCode: string;
  falsifierCode: string;
  loopConfig: LoopPipelineConfig;
  leanAudit: LeanAuditResult;
  isRunning: boolean;
  activeStep?: LoopStepView | null;
  onChangeLeanCode: (code: string) => void;
  onChangeFalsifierCode: (code: string) => void;
  onUpdateLoopConfig: (patch: Partial<LoopPipelineConfig>) => void;
  onFlowMathSubmit: (prompt: string) => void;
}

type EditorTab = "lean" | "falsifier" | "trace" | "loop";
type Lang = "lean" | "python";

const cssVars = (vars: Record<string, string>) => vars as CSSProperties;

/* ── A small, dependency-free highlighter for Lean 4 and Python ── */

const LEAN_DECL = new Set([
  "theorem", "lemma", "def", "example", "axiom", "inductive", "structure",
  "instance", "class", "namespace", "section", "end", "open", "import",
  "variable", "where", "abbrev", "noncomputable", "private", "protected",
  "universe", "set_option", "mutual", "deriving", "attribute",
]);
const LEAN_TACTIC = new Set([
  "by", "fun", "have", "show", "from", "intro", "intros", "exact", "apply",
  "rfl", "simp", "simp_all", "induction", "cases", "rcases", "with", "at",
  "calc", "rw", "rwa", "omega", "decide", "norm_num", "ring", "ring_nf",
  "linarith", "nlinarith", "positivity", "constructor", "refine", "use",
  "obtain", "let", "in", "match", "if", "then", "else", "do", "return",
  "exists", "contradiction", "exfalso", "assumption", "trivial", "unfold",
  "specialize", "generalize", "aesop", "field_simp", "push_neg", "by_contra",
  "left", "right", "split", "next", "case", "all_goals", "any_goals", "first",
  "repeat", "try", "gcongr", "subst", "ext", "funext", "congr", "conv",
]);
const PY_DECL = new Set([
  "def", "class", "return", "import", "from", "as", "for", "in", "while",
  "if", "elif", "else", "assert", "lambda", "and", "or", "not", "is", "with",
  "try", "except", "finally", "raise", "pass", "break", "continue", "yield",
  "global", "nonlocal", "True", "False", "None",
]);
const PY_BUILTIN = new Set([
  "print", "range", "len", "all", "any", "sum", "min", "max", "int", "abs",
  "float", "str", "list", "dict", "set", "tuple", "enumerate", "zip", "map",
  "filter", "sorted", "pow", "round", "isinstance",
]);

const SYM =
  "[→←↔↦∀∃λ≤≥≠∧∨¬⟨⟩ℕℤℝℚℂ∣⊢∘×·∑∏∈∉⊆⊂∪∩∞≈≡⁻¹²]|:=|->|<-|=>|==|<=|>=|!=|\\*\\*";

const LEAN_RE = new RegExp(
  `(--.*$)|("(?:[^"\\\\]|\\\\.)*")|(\\b\\d+(?:\\.\\d+)?\\b)|([A-Za-z_\\u0370-\\u03FF][A-Za-z0-9_'!?.\\u0370-\\u03FF\\u2080-\\u2089]*)|(${SYM})`,
  "gu",
);
const PY_RE = new RegExp(
  `(#.*$)|("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*')|(\\b\\d+(?:\\.\\d+)?\\b)|([A-Za-z_][A-Za-z0-9_]*)|(${SYM})`,
  "gu",
);

function classifyWord(word: string, lang: Lang): string | null {
  if (word === "sorry" || word === "admit") return "tok-hole";
  if (lang === "lean") {
    if (LEAN_DECL.has(word)) return "tok-decl";
    if (LEAN_TACTIC.has(word)) return "tok-tactic";
    if (/^[A-Z]/.test(word)) return "tok-type";
    return null;
  }
  if (PY_DECL.has(word)) return "tok-decl";
  if (PY_BUILTIN.has(word)) return "tok-tactic";
  if (/^[A-Z]/.test(word)) return "tok-type";
  return null;
}

function highlightLine(line: string, lang: Lang): ReactNode[] {
  const re = lang === "lean" ? LEAN_RE : PY_RE;
  re.lastIndex = 0;
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(line)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    if (m.index > last) out.push(line.slice(last, m.index));
    let cls: string | null = null;
    if (m[1]) cls = "tok-comment";
    else if (m[2]) cls = "tok-str";
    else if (m[3]) cls = "tok-num";
    else if (m[4]) cls = classifyWord(m[4], lang);
    else if (m[5]) cls = "tok-sym";
    out.push(
      cls ? (
        <span key={k++} className={cls}>
          {m[0]}
        </span>
      ) : (
        m[0]
      ),
    );
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

/* ── Pipeline stage definitions for the Loop Builder ── */

const STAGES = [
  {
    key: "enableObstructionFilter" as const,
    step: "01",
    title: "Obstruction Atlas Filter",
    budget: "<1s",
    desc: "Instantly blocks ideas that match previously killed mechanisms and countermodels.",
  },
  {
    key: "enablePythonFalsifier" as const,
    step: "02",
    title: "Micro-World Python Falsifier",
    budget: "Daytona",
    desc: "Tests small concrete cases before burning Lean tactic effort.",
  },
  {
    key: "enableAutoDecompose" as const,
    step: "03",
    title: "Failure-Driven Stage Decomposer",
    budget: "Mastra",
    desc: "When sorry/admit or a countermodel appears, splits the goal into smaller sub-lemmas.",
  },
  {
    key: "enableLeanGate" as const,
    step: "04",
    title: "Lean 4 Gate + Plain-English Mirror",
    budget: "Gate",
    desc: "Enforces zero sorry, zero admit, standard axioms only, and translates the result.",
  },
];

const TABS: { id: EditorTab; label: string }[] = [
  { id: "lean", label: "Lean 4" },
  { id: "falsifier", label: "Python" },
  { id: "trace", label: "Trace" },
  { id: "loop", label: "Loop" },
];

const STATUS_TEXT: Record<LoopStepView["status"], string> = {
  passed: "text-verdigris",
  failed: "text-vermilion",
  decomposed: "text-iris",
  running: "text-brass",
};

const SEVERITY_TONE = {
  error: { border: "border-vermilion", text: "text-vermilion" },
  warning: { border: "border-brass", text: "text-brass" },
  info: { border: "border-glacier", text: "text-glacier" },
} as const;

function TraceView({
  step,
  leanAudit,
}: {
  step: LoopStepView | null;
  leanAudit: LeanAuditResult;
}) {
  const checks = [
    { label: "sorry", ok: !leanAudit.hasSorry, value: leanAudit.hasSorry ? "found" : "0" },
    { label: "admit", ok: !leanAudit.hasAdmit, value: leanAudit.hasAdmit ? "found" : "0" },
    { label: "axioms", ok: leanAudit.customAxioms.length === 0, value: String(leanAudit.customAxioms.length) },
    { label: "theorems", ok: leanAudit.theorems.length > 0, value: String(leanAudit.theorems.length) },
  ];

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[680px] space-y-8 px-7 py-7">
        {step ? (
          <section key={step.id} className="space-y-4">
            <p className="font-mono text-[11px] text-paper-faint">
              Step {step.stepIndex + 1} · {STAGE_LABEL[step.stage]} ·{" "}
              <span className={STATUS_TEXT[step.status]}>{step.status}</span> · {step.durationMs}ms
            </p>
            <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-ink-900 p-4 font-mono text-[12.5px] leading-7 text-verdigris">
              {step.formalOutput}
            </pre>

            {step.countermodelWitness && (
              <p className="font-mono text-[12.5px]">
                <span className="text-vermilion">witness </span>
                <span className="text-paper">{step.countermodelWitness}</span>
              </p>
            )}

            {(step.goalBefore || step.goalAfter) && (
              <div className="space-y-1 font-mono text-[12.5px] leading-7">
                {step.goalBefore && (
                  <p className="text-paper-mute">
                    <span className="text-iris">⊢ </span>
                    {step.goalBefore}
                  </p>
                )}
                {step.goalBefore && step.goalAfter && (
                  <ArrowDown className="h-3.5 w-3.5 text-paper-faint" strokeWidth={1.5} />
                )}
                {step.goalAfter && (
                  <p className="text-verdigris">
                    <span className="text-iris">⊢ </span>
                    {step.goalAfter}
                  </p>
                )}
              </div>
            )}
          </section>
        ) : (
          <p className="font-serif text-[15px] italic text-paper-mute">
            No trace yet. Press Run Loop, then pick a step on the timeline.
          </p>
        )}

        <section className="space-y-3">
          <p className="text-[11px] uppercase tracking-[0.14em] text-paper-mute">
            Lean gate ·{" "}
            <span className={leanAudit.passed ? "text-verdigris" : "text-vermilion"}>
              {leanAudit.passed ? "open" : "blocked"}
            </span>
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-[12px]">
            {checks.map((c) => (
              <span key={c.label} className="text-paper-mute">
                {c.label}{" "}
                <span className={c.ok ? "text-verdigris" : "text-vermilion"}>{c.value}</span>
              </span>
            ))}
          </div>
          {leanAudit.diagnostics.length === 0 ? (
            <p className="font-mono text-[12px] text-verdigris">✓ {leanAudit.summary}</p>
          ) : (
            <ul className="space-y-2">
              {leanAudit.diagnostics.map((d, idx) => {
                const tone = SEVERITY_TONE[d.severity] ?? SEVERITY_TONE.info;
                return (
                  <li
                    key={`${d.code}-${idx}`}
                    className={`border-l-2 pl-3 font-mono text-[12px] leading-relaxed ${tone.border}`}
                  >
                    <span className="text-paper-faint">L{d.line}</span>{" "}
                    <span className={tone.text}>{d.code}</span>
                    <div className="text-paper-dim">{d.message}</div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export function CodeEditorPane({
  leanCode,
  falsifierCode,
  loopConfig,
  leanAudit,
  isRunning,
  activeStep = null,
  onChangeLeanCode,
  onChangeFalsifierCode,
  onUpdateLoopConfig,
  onFlowMathSubmit,
}: CodeEditorPaneProps) {
  const [tab, setTab] = useState<EditorTab>("lean");
  const [flowInput, setFlowInput] = useState("");
  const source = (tab === "lean" ? leanCode : falsifierCode).replace(/\r\n/g, "\n");
  const lang: Lang = tab === "lean" ? "lean" : "python";
  const lines = useMemo(() => source.split("\n"), [source]);
  const lineCount = lines.length;

  const highlighted = useMemo(
    () => lines.map((l) => highlightLine(l, lang)),
    [lines, lang],
  );

  const diagByLine = useMemo(() => {
    const map = new Map<number, LeanAuditResult["diagnostics"][number]>();
    if (tab !== "lean") return map;
    for (const d of leanAudit.diagnostics) {
      const prev = map.get(d.line);
      if (!prev || prev.severity !== "error") map.set(d.line, d);
    }
    return map;
  }, [leanAudit.diagnostics, tab]);

  const gutterRows = Math.max(lineCount, 24);
  const enabledCount = STAGES.filter((s) => loopConfig[s.key]).length;
  const gateLabel = leanAudit.passed
    ? "0 sorry"
    : leanAudit.hasSorry
      ? "sorry"
      : leanAudit.customAxioms.length > 0
        ? "axiom"
        : "blocked";

  return (
    <section className="flex h-full min-h-[520px] flex-col overflow-hidden bg-ink-950">
      {/* Tab strip */}
      <div className="flex items-center justify-between gap-4 border-b border-rule px-6">
        <div className="flex items-center gap-5" role="tablist" aria-label="Code views">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`relative py-3 text-[12.5px] transition ${
                  active ? "text-paper" : "text-paper-mute hover:text-paper-dim"
                }`}
              >
                {t.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-px h-[2px] bg-brass" />
                )}
              </button>
            );
          })}
        </div>
        <span
          title={leanAudit.summary}
          className={`rounded-full px-2.5 py-0.5 font-mono text-[10.5px] ${
            leanAudit.passed
              ? "bg-verdigris/10 text-verdigris"
              : "bg-vermilion/10 text-vermilion"
          }`}
        >
          {gateLabel}
        </span>
      </div>

      {/* Body */}
      {tab === "trace" ? (
        <TraceView step={activeStep} leanAudit={leanAudit} />
      ) : tab === "loop" ? (
        <div className="graph-field flex-1 overflow-y-auto px-6 py-8">
          <div className="mx-auto max-w-[620px]">
            <div className="eyebrow text-glacier">Loop Builder</div>
            <h2 className="mt-1.5 font-display text-[30px] leading-none text-paper">
              Visual Proof-Loop Pipeline
            </h2>
            <p className="mt-3 max-w-[52ch] font-serif text-[15px] leading-relaxed text-paper-dim">
              Toggle the stages that run each time you press{" "}
              <span className="text-brass">Run Loop</span>. Assemble a
              disciplined research loop without hand-coding agent glue.
            </p>

            <div className="mt-2 font-mono text-[10.5px] text-paper-mute">
              {enabledCount} of {STAGES.length} stages armed
            </div>

            {/* Pipeline schematic */}
            <ol className="relative mt-7">
              {STAGES.map((item, idx) => {
                const enabled = loopConfig[item.key];
                const nextEnabled =
                  idx < STAGES.length - 1 && loopConfig[STAGES[idx + 1].key];
                return (
                  <li key={item.key} className="relative flex gap-4 pb-3 last:pb-0">
                    {/* Rail */}
                    <div className="relative w-7 shrink-0">
                      {idx < STAGES.length - 1 && (
                        <span
                          className={`absolute bottom-[-12px] left-1/2 top-9 w-px -translate-x-1/2 ${
                            enabled && nextEnabled ? "rail-flow" : "bg-rule-strong"
                          }`}
                        />
                      )}
                      <span
                        className={`relative z-10 mt-3 flex h-7 w-7 items-center justify-center rounded-full border font-mono text-[10px] transition ${
                          enabled
                            ? "border-brass bg-ink-950 text-brass shadow-[0_0_0_4px_var(--color-ink-950),0_0_14px_-2px_var(--color-brass)]"
                            : "border-rule-strong bg-ink-950 text-paper-faint shadow-[0_0_0_4px_var(--color-ink-950)]"
                        }`}
                      >
                        {item.step}
                      </span>
                    </div>

                    <label
                      className={`group flex flex-1 cursor-pointer items-start justify-between gap-5 border p-4 transition ${
                        enabled
                          ? "border-rule-strong bg-ink-900"
                          : "border-rule bg-ink-925/60 hover:border-rule-strong"
                      }`}
                    >
                      <div className={enabled ? "" : "opacity-55"}>
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                          <span className="text-[13.5px] font-medium text-paper">
                            {item.title}
                          </span>
                          <span className="font-mono text-[10px] text-paper-mute">
                            [{item.budget}]
                          </span>
                        </div>
                        <p className="mt-1.5 text-[12px] leading-relaxed text-paper-mute">
                          {item.desc}
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) =>
                          onUpdateLoopConfig({ [item.key]: e.target.checked })
                        }
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={`relative mt-0.5 h-[18px] w-8 shrink-0 rounded-full border transition peer-focus-visible:outline peer-focus-visible:outline-1 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brass ${
                          enabled ? "border-brass bg-brass/20" : "border-rule-strong bg-ink-950"
                        }`}
                      >
                        <span
                          className={`absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full transition-all ${
                            enabled ? "left-[15px] bg-brass" : "left-[2px] bg-paper-faint"
                          }`}
                        />
                      </span>
                    </label>
                  </li>
                );
              })}
            </ol>

            {/* Dials */}
            <div className="mt-8 grid grid-cols-1 gap-px border border-rule bg-rule sm:grid-cols-2">
              <div className="bg-ink-900 p-4">
                <div className="flex items-baseline justify-between">
                  <span className="eyebrow">Falsifier timeout</span>
                  <span className="font-display text-[26px] leading-none text-brass tabular-nums">
                    {loopConfig.falsifierTimeoutSec}
                    <span className="ml-0.5 font-mono text-[11px] text-paper-mute">s</span>
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={15}
                  value={loopConfig.falsifierTimeoutSec}
                  onChange={(e) =>
                    onUpdateLoopConfig({
                      falsifierTimeoutSec: Number(e.target.value),
                    })
                  }
                  style={cssVars({
                    "--fill": `${((loopConfig.falsifierTimeoutSec - 1) / 14) * 100}%`,
                  })}
                  className="dial mt-3"
                />
                <div className="mt-1 flex justify-between font-mono text-[9px] text-paper-faint">
                  <span>1s</span>
                  <span>15s</span>
                </div>
              </div>

              <div className="bg-ink-900 p-4">
                <div className="flex items-baseline justify-between">
                  <span className="eyebrow">Max decompose depth</span>
                  <span className="font-display text-[26px] leading-none text-iris tabular-nums">
                    {loopConfig.maxDecomposeDepth}
                    <span className="ml-1 font-mono text-[11px] text-paper-mute">rungs</span>
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={loopConfig.maxDecomposeDepth}
                  onChange={(e) =>
                    onUpdateLoopConfig({
                      maxDecomposeDepth: Number(e.target.value),
                    })
                  }
                  style={cssVars({
                    "--fill": `${((loopConfig.maxDecomposeDepth - 1) / 4) * 100}%`,
                    "--dial-color": "var(--color-iris)",
                  })}
                  className="dial mt-3"
                />
                <div className="mt-1 flex justify-between font-mono text-[9px] text-paper-faint">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span key={n}>{n}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative min-h-0 flex-1 overflow-auto bg-ink-950">
          <div className="flex min-h-full w-max min-w-full">
            {/* Gutter */}
            <div
              aria-hidden="true"
              className="code-layer sticky left-0 z-10 select-none bg-ink-950 py-5 pl-6 pr-3 text-right text-[13px] leading-7 text-paper-faint"
            >
              {Array.from({ length: gutterRows }, (_, idx) => {
                const diag = diagByLine.get(idx + 1);
                return (
                  <div
                    key={idx}
                    title={diag ? `${diag.code}: ${diag.message}` : undefined}
                    className="relative flex items-center justify-end gap-2"
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        diag
                          ? diag.severity === "error"
                            ? "bg-vermilion"
                            : diag.severity === "warning"
                              ? "bg-brass"
                              : "bg-glacier"
                          : "bg-transparent"
                      }`}
                    />
                    <span
                      className={`min-w-[2ch] tabular-nums ${
                        diag ? "text-vermilion" : idx < lineCount ? "" : "opacity-40"
                      }`}
                    >
                      {idx + 1}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Code surface */}
            <div className="relative min-w-0 flex-1">
              <pre
                aria-hidden="true"
                className="code-layer pointer-events-none m-0 min-w-full py-5 pl-5 pr-12 text-[13px] leading-7 text-[#e4ded1]"
              >
                {highlighted.map((nodes, idx) => (
                  <div
                    key={idx}
                    className={
                      diagByLine.has(idx + 1)
                        ? "-ml-5 -mr-12 bg-vermilion/[0.07] pl-5 pr-12 shadow-[inset_2px_0_0_var(--color-vermilion)]"
                        : undefined
                    }
                  >
                    {nodes.length > 0 ? nodes : " "}
                  </div>
                ))}
              </pre>
              <textarea
                aria-label={
                  tab === "lean" ? "Lean 4 source editor" : "Python falsifier editor"
                }
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                wrap="off"
                value={source}
                onChange={(e) =>
                  tab === "lean"
                    ? onChangeLeanCode(e.target.value)
                    : onChangeFalsifierCode(e.target.value)
                }
                onScroll={(e) => {
                  // The outer pane owns scrolling; the textarea is sized to the
                  // full highlighted content, so any internal scroll (e.g. caret
                  // at a line end) would desync it from the overlay. Pin it.
                  const el = e.currentTarget;
                  if (el.scrollLeft !== 0) el.scrollLeft = 0;
                  if (el.scrollTop !== 0) el.scrollTop = 0;
                }}
                className="code-layer code-input absolute inset-0 h-full w-full resize-none overflow-hidden border-0 bg-transparent py-5 pl-5 pr-12 text-[13px] leading-7 focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* Claim / move input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!flowInput.trim() || isRunning) return;
          onFlowMathSubmit(flowInput.trim());
          setFlowInput("");
        }}
        className="flex items-center gap-3 border-t border-rule px-6 py-3"
      >
        <input
          value={flowInput}
          onChange={(e) => setFlowInput(e.target.value)}
          disabled={isRunning}
          placeholder="Try a claim or move: e.g. 2*(a+b) = 2*a+2*b, mod 8, kill Euler..."
          aria-label="Try a claim or move"
          className="min-w-0 flex-1 bg-transparent py-1 text-[13px] text-paper placeholder:text-paper-faint focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={isRunning || !flowInput.trim()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-sm px-2.5 py-1 text-[12.5px] text-brass-bright transition hover:bg-brass/10 disabled:opacity-30"
        >
          Run
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} />
        </button>
      </form>
    </section>
  );
}
