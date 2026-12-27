import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Code2, FlaskConical, Sliders, Sparkles } from "lucide-react";
import type { LeanAuditResult } from "../../convex/lib/leanGate";
import type { LoopPipelineConfig } from "../../convex/lib/starters";
import { FLOWMATH_PRESETS } from "../../convex/lib/flowMath";

interface CodeEditorPaneProps {
  leanCode: string;
  falsifierCode: string;
  loopConfig: LoopPipelineConfig;
  leanAudit: LeanAuditResult;
  isRunning: boolean;
  onChangeLeanCode: (code: string) => void;
  onChangeFalsifierCode: (code: string) => void;
  onUpdateLoopConfig: (patch: Partial<LoopPipelineConfig>) => void;
  onFlowMathSubmit: (prompt: string) => void;
}

type EditorTab = "lean" | "falsifier" | "loop";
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

const presetPrompt = (labelPrefix: string, fallback: string) =>
  FLOWMATH_PRESETS.find((p) => p.label.startsWith(labelPrefix))?.prompt ?? fallback;

const QUICK_CHIPS = [
  { label: "Mod 8", prompt: presetPrompt("Lift to 3 squares", "Scan mod 8 for three squares") },
  { label: "Kill Euler", prompt: presetPrompt("Kill Euler", "Test Euler's prime polynomial n^2 + n + 41") },
  { label: "Inject sorry", prompt: presetPrompt("Inject sorry", "Inject sorry to trigger auto-decomposition") },
];

const TABS: {
  id: EditorTab;
  label: string;
  file: string;
  icon: typeof Code2;
  accent: string;
}[] = [
  { id: "lean", label: "Lean 4", file: "Proof.lean", icon: Code2, accent: "var(--color-verdigris)" },
  { id: "falsifier", label: "Python Falsifier", file: "falsify.py", icon: FlaskConical, accent: "var(--color-brass)" },
  { id: "loop", label: "Loop Builder", file: "loop.pipeline", icon: Sliders, accent: "var(--color-glacier)" },
];

export function CodeEditorPane({
  leanCode,
  falsifierCode,
  loopConfig,
  leanAudit,
  isRunning,
  onChangeLeanCode,
  onChangeFalsifierCode,
  onUpdateLoopConfig,
  onFlowMathSubmit,
}: CodeEditorPaneProps) {
  const [tab, setTab] = useState<EditorTab>("lean");
  const [flowInput, setFlowInput] = useState("");
  const source = tab === "lean" ? leanCode : falsifierCode;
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

  return (
    <section className="flex h-full min-h-[480px] flex-col overflow-hidden bg-ink-950">
      {/* Tab strip + Lean Gate readout */}
      <div className="flex flex-wrap items-stretch justify-between border-b border-rule bg-ink-925">
        <div className="flex items-stretch" role="tablist">
          {TABS.map((t) => {
            const active = tab === t.id;
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                style={cssVars({ "--tab-accent": t.accent })}
                className={`relative flex items-center gap-2 border-r border-rule px-4 py-2.5 text-left transition ${
                  active ? "bg-ink-950 text-paper" : "text-paper-mute hover:bg-ink-900 hover:text-paper-dim"
                }`}
              >
                {active && (
                  <span className="absolute inset-x-0 top-0 h-[2px] bg-[var(--tab-accent)]" />
                )}
                {active && (
                  <span className="absolute inset-x-0 -bottom-px h-px bg-ink-950" />
                )}
                <Icon
                  className="h-3.5 w-3.5"
                  strokeWidth={1.6}
                  style={{ color: active ? t.accent : undefined }}
                />
                <span className="flex flex-col leading-tight">
                  <span className="text-[12px] font-medium">{t.label}</span>
                  <span className="font-mono text-[9.5px] text-paper-faint">{t.file}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 px-4 py-2">
          <span className="eyebrow">Lean Gate</span>
          <div
            className={`inline-flex items-center gap-2 border px-2.5 py-1 font-mono text-[11px] ${
              leanAudit.passed
                ? "border-verdigris/40 bg-verdigris/[0.07] text-verdigris"
                : "border-vermilion/40 bg-vermilion/[0.07] text-vermilion"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                leanAudit.passed ? "bg-verdigris" : "animate-pulse-soft bg-vermilion"
              }`}
            />
            {leanAudit.passed ? (
              <span>
                0 sorry · {leanAudit.theorems.length} theorem
                {leanAudit.theorems.length === 1 ? "" : "s"}
              </span>
            ) : (
              <span>
                {leanAudit.hasSorry
                  ? "sorry detected"
                  : leanAudit.customAxioms.length > 0
                    ? "custom axiom"
                    : "gate blocked"}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* FlowMath Interactive Play Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!flowInput.trim() || isRunning) return;
          onFlowMathSubmit(flowInput.trim());
          setFlowInput("");
        }}
        className="flex items-center gap-2.5 border-b border-rule bg-ink-925 px-4 py-1.5"
      >
        <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-brass">
          <Sparkles className="h-3 w-3" strokeWidth={1.6} />
          FlowMath
        </span>
        <input
          value={flowInput}
          onChange={(e) => setFlowInput(e.target.value)}
          disabled={isRunning}
          placeholder="Type a claim, e.g. 2*(a+b) = 2*a+2*b"
          aria-label="FlowMath claim"
          className="min-w-0 flex-1 bg-transparent py-1 font-mono text-[11.5px] text-paper placeholder:text-paper-faint focus:outline-none"
        />
        <button
          type="submit"
          disabled={isRunning || !flowInput.trim()}
          className="shrink-0 rounded-sm border border-brass/50 px-2.5 py-0.5 font-mono text-[10.5px] text-brass-bright transition hover:bg-brass/10 disabled:opacity-40"
        >
          Test
        </button>
        <span className="h-4 w-px shrink-0 bg-rule" />
        {QUICK_CHIPS.map((chip) => (
          <button
            key={chip.label}
            type="button"
            disabled={isRunning}
            onClick={() => onFlowMathSubmit(chip.prompt)}
            title={chip.prompt}
            className="shrink-0 whitespace-nowrap font-mono text-[10px] text-paper-mute transition hover:text-brass-bright disabled:opacity-40"
          >
            {chip.label}
          </button>
        ))}
      </form>

      {/* Body */}
      {tab === "loop" ? (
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
              className="code-layer sticky left-0 z-10 select-none border-r border-rule bg-ink-925 py-4 pl-3 pr-3 text-right text-paper-faint"
            >
              {Array.from({ length: gutterRows }, (_, idx) => {
                const diag = diagByLine.get(idx + 1);
                return (
                  <div key={idx} className="relative flex items-center justify-end gap-2">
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
                className="code-layer pointer-events-none m-0 min-w-full py-4 pl-5 pr-12 text-[#e4ded1]"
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
                className="code-layer code-input absolute inset-0 h-full w-full resize-none overflow-hidden border-0 bg-transparent py-4 pl-5 pr-12 focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* Status bar */}
      <div className="flex items-center justify-between gap-4 border-t border-rule bg-ink-925 px-4 py-1.5 text-[11px]">
        <span className="min-w-0 truncate text-paper-mute">
          <span className="mr-2 font-mono text-[10px] text-brass">tip</span>
          {tab === "lean"
            ? "Put `sorry` in a tactic, then Run Loop."
            : tab === "falsifier"
              ? "Falsifiers run in <5s to catch false claims."
              : "Toggle stages, then press Run Loop."}
        </span>
        <span className="hidden shrink-0 items-center gap-3 font-mono text-[10px] text-paper-faint md:flex">
          {tab !== "loop" && <span>{lineCount} ln</span>}
          <span className="hidden 2xl:inline">UTF-8</span>
          <span className="text-paper-mute">Lean 4 · Pure ZFC Gate</span>
        </span>
      </div>
    </section>
  );
}
