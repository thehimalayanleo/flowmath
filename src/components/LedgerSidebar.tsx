import { useState } from "react";
import { CornerDownLeft, Plus, X } from "lucide-react";
import type { ClaimView, ObstructionView } from "../types/ide";

interface LedgerSidebarProps {
  claims: ClaimView[];
  obstructions: ObstructionView[];
  onTestIdea: (idea: string) => void;
  onAddObstruction: (obs: {
    title: string;
    pattern: string;
    witness: string;
    reason: string;
  }) => void;
}

const STATUS_META: Record<
  ClaimView["status"],
  { label: string; text: string }
> = {
  PROVED_LEAN: { label: "Proved · Lean", text: "text-verdigris" },
  DECOMPOSED: { label: "Decomposed", text: "text-iris" },
  FALSIFIED: { label: "Falsified", text: "text-vermilion" },
  OPEN: { label: "Open", text: "text-paper-mute" },
};

export function ClaimGlyph({
  status,
  className = "",
}: {
  status: ClaimView["status"];
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 12 12"
      className={`h-3 w-3 shrink-0 ${className}`}
      aria-hidden="true"
    >
      {status === "PROVED_LEAN" && (
        <>
          <circle cx="6" cy="6" r="5" fill="var(--color-verdigris)" />
          <path
            d="M3.6 6.1l1.6 1.6 3.2-3.3"
            fill="none"
            stroke="var(--color-ink-950)"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {status === "FALSIFIED" && (
        <>
          <circle
            cx="6"
            cy="6"
            r="4.6"
            fill="var(--color-ink-900)"
            stroke="var(--color-vermilion)"
            strokeWidth="1.2"
          />
          <path
            d="M4.2 4.2l3.6 3.6M7.8 4.2l-3.6 3.6"
            stroke="var(--color-vermilion)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </>
      )}
      {status === "DECOMPOSED" && (
        <path
          d="M6 1.2L10.8 6 6 10.8 1.2 6z"
          fill="var(--color-ink-900)"
          stroke="var(--color-iris)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
      {status === "OPEN" && (
        <circle
          cx="6"
          cy="6"
          r="4.6"
          fill="var(--color-ink-900)"
          stroke="var(--color-paper-mute)"
          strokeWidth="1.2"
          strokeDasharray="2 1.6"
        />
      )}
    </svg>
  );
}

function SectionHeading({
  numeral,
  title,
  count,
  action,
}: {
  numeral: string;
  title: string;
  count: number;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-2 border-b border-rule pb-2">
      <div className="flex items-baseline gap-2.5">
        <span className="font-mono text-[10px] text-brass">{numeral}</span>
        <h2 className="font-display text-[20px] leading-none text-paper">
          {title}
        </h2>
        <span className="font-mono text-[10px] text-paper-mute tabular-nums">
          {String(count).padStart(2, "0")}
        </span>
      </div>
      {action}
    </div>
  );
}

const fieldClass =
  "w-full border-0 border-b border-rule-strong bg-transparent px-0 py-1.5 text-[12px] text-paper placeholder:text-paper-faint focus:border-vermilion focus:outline-none";

export function LedgerSidebar({
  claims,
  obstructions,
  onTestIdea,
  onAddObstruction,
}: LedgerSidebarProps) {
  const [ideaInput, setIdeaInput] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [showTester, setShowTester] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newPattern, setNewPattern] = useState("");
  const [newWitness, setNewWitness] = useState("");
  const [newReason, setNewReason] = useState("");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddObstruction({
      title: newTitle,
      pattern: newPattern || newTitle,
      witness: newWitness || "Manual counterexample",
      reason: newReason || "Recorded in Obstruction Atlas.",
    });
    setNewTitle("");
    setNewPattern("");
    setNewWitness("");
    setNewReason("");
    setShowAddForm(false);
  };

  const provedCount = claims.filter((c) => c.status === "PROVED_LEAN").length;

  return (
    <aside className="flex h-full min-h-[420px] flex-col overflow-hidden border-r border-rule bg-ink-925">
      <div className="flex-1 overflow-y-auto px-5 pb-6 pt-5">
        {/* §I Claim Ledger */}
        <SectionHeading numeral="§ I" title="Claim Ledger" count={claims.length} />

        {claims.length > 0 && (
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-1 flex-1 overflow-hidden rounded-full bg-ink-800">
              {claims.map((c) => (
                <span
                  key={c.id}
                  className={`h-full flex-1 border-r border-ink-925 last:border-r-0 ${
                    c.status === "PROVED_LEAN"
                      ? "bg-verdigris"
                      : c.status === "FALSIFIED"
                        ? "bg-vermilion"
                        : c.status === "DECOMPOSED"
                          ? "bg-iris/70"
                          : "bg-transparent"
                  }`}
                />
              ))}
            </div>
            <span className="font-mono text-[10px] text-paper-mute tabular-nums">
              {provedCount}/{claims.length} proved
            </span>
          </div>
        )}

        <ol>
          {claims.map((claim, idx) => {
            const isChild = Boolean(claim.parentKey);
            const isFirst = idx === 0;
            const isLast = idx === claims.length - 1;
            const meta = STATUS_META[claim.status];
            return (
              <li key={claim.id} className="group relative flex">
                {/* Proof-flow rail */}
                <div className="relative w-4 shrink-0">
                  {!isFirst && (
                    <span className="absolute left-1/2 top-0 h-[11px] w-px -translate-x-1/2 bg-rule-strong" />
                  )}
                  {!isLast && (
                    <span className="absolute bottom-0 left-1/2 top-[11px] w-px -translate-x-1/2 bg-rule-strong" />
                  )}
                  {isChild ? (
                    <span className="absolute left-1/2 top-[11px] h-px w-[20px] bg-rule-strong" />
                  ) : (
                    <ClaimGlyph
                      status={claim.status}
                      className="absolute left-1/2 top-[5px] -translate-x-1/2"
                    />
                  )}
                </div>

                {isChild && (
                  <div className="relative ml-[10px] w-4 shrink-0">
                    <ClaimGlyph
                      status={claim.status}
                      className="absolute left-1/2 top-[5px] -translate-x-1/2"
                    />
                  </div>
                )}

                <div className="min-w-0 flex-1 rounded-sm px-2.5 pb-4 pt-0.5 transition group-hover:bg-ink-850/70">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-medium leading-snug text-paper">
                      {claim.title}
                    </span>
                  </div>
                  <div
                    className={`mt-1 font-mono text-[9.5px] uppercase tracking-[0.14em] ${meta.text}`}
                  >
                    {meta.label}
                  </div>
                  {claim.formalStatement && (
                    <code className="mt-1.5 line-clamp-2 block break-words text-[10.5px] leading-relaxed text-paper-mute">
                      {claim.formalStatement}
                    </code>
                  )}
                  <p className="mt-1.5 font-serif text-[13px] leading-snug text-paper-dim">
                    {claim.plainSummary}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>

        {/* §II Obstruction Atlas */}
        <div className="mt-6">
          <SectionHeading
            numeral="§ II"
            title="Obstruction Atlas"
            count={obstructions.length}
            action={
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-paper-mute transition hover:text-vermilion"
              >
                {showAddForm ? (
                  <X className="h-3 w-3" />
                ) : (
                  <Plus className="h-3 w-3" />
                )}
                Add
              </button>
            }
          />

          {showAddForm && (
            <form
              onSubmit={handleAdd}
              className="crop-marks mb-4 space-y-1 border border-rule bg-ink-900 p-3"
            >
              <div className="eyebrow mb-1 text-vermilion">Record a killed idea</div>
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Killed idea title..."
                className={fieldClass}
              />
              <input
                value={newPattern}
                onChange={(e) => setNewPattern(e.target.value)}
                placeholder="Trigger keywords (comma-separated)"
                className={fieldClass}
              />
              <input
                value={newWitness}
                onChange={(e) => setNewWitness(e.target.value)}
                placeholder="Countermodel witness (e.g. n = 6)"
                className={`${fieldClass} font-mono`}
              />
              <input
                value={newReason}
                onChange={(e) => setNewReason(e.target.value)}
                placeholder="Why it fails..."
                className={fieldClass}
              />
              <button
                type="submit"
                className="mt-2 w-full rounded-sm border border-vermilion/50 py-1.5 text-[12px] font-medium text-vermilion transition hover:bg-vermilion/10"
              >
                Record Killed Idea
              </button>
            </form>
          )}

          <div className="space-y-2.5">
            {obstructions.length === 0 ? (
              <p className="border border-dashed border-rule px-3 py-3 font-serif text-[13px] italic leading-snug text-paper-mute">
                No killed ideas recorded yet. When a shortcut breaks on a
                countermodel, log it here so future loops skip it in &lt;1s.
              </p>
            ) : (
              obstructions.map((obs) => (
                <article
                  key={obs.id}
                  className="relative border-l-2 border-vermilion/70 bg-ink-900 py-2.5 pl-3 pr-2.5"
                >
                  <div className="text-[13px] font-medium leading-snug text-paper line-through decoration-vermilion/60 decoration-1">
                    {obs.title}
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="eyebrow text-vermilion/80">Witness</span>
                    <code className="text-[11px] text-paper">{obs.witness}</code>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-paper-mute">
                    {obs.reason}
                  </p>
                </article>
              ))
            )}
          </div>

          {/* Trap tester, hidden until asked for */}
          <div className="mt-5">
            <button
              type="button"
              onClick={() => setShowTester((v) => !v)}
              aria-expanded={showTester}
              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-paper-mute transition hover:text-glacier"
            >
              {showTester ? <X className="h-3 w-3" /> : <span className="text-glacier">⊢</span>}
              Test idea
            </button>
            {showTester && (
            <div className="mt-2 flex items-center gap-2 border border-rule-strong bg-ink-950 pl-2.5 transition focus-within:border-glacier/70">
              <span className="font-mono text-[13px] text-glacier">⊢</span>
              <input
                value={ideaInput}
                onChange={(e) => setIdeaInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && ideaInput.trim()) {
                    onTestIdea(ideaInput.trim());
                  }
                }}
                autoFocus
                placeholder="e.g. try float approximation"
                className="min-w-0 flex-1 bg-transparent py-2 font-mono text-[11.5px] text-paper placeholder:text-paper-faint focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (ideaInput.trim()) onTestIdea(ideaInput.trim());
                }}
                className="inline-flex items-center gap-1 self-stretch border-l border-rule-strong px-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-paper-dim transition hover:bg-glacier/10 hover:text-glacier"
              >
                Test
                <CornerDownLeft className="h-3 w-3" />
              </button>
            </div>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
