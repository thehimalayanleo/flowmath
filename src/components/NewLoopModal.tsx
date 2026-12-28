import { useEffect, useState } from "react";
import { X } from "lucide-react";

interface NewLoopModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (draft: {
    title: string;
    domain: string;
    goalPlain: string;
    leanCode: string;
    falsifierCode: string;
  }) => void;
}

const DEFAULT_LEAN = `-- Custom FlowMath Theorem
theorem add_zero_right (n : Nat) : n + 0 = n := by
  rfl
`;

const DEFAULT_FALSIFIER = `# <5s Micro-World Falsifier
for n in range(100):
    assert n + 0 == n
print("SURVIVED: 100 cases checked.")
`;

const labelClass = "eyebrow mb-1.5 block";
const inputClass =
  "w-full border-0 border-b border-rule-strong bg-transparent px-0 py-1.5 text-[14px] text-paper placeholder:text-paper-faint transition focus:border-brass focus:outline-none";
const codeClass =
  "w-full resize-y border border-rule bg-ink-950 p-3 font-mono text-[12px] leading-[1.6] text-paper transition focus:border-brass/60 focus:outline-none";

export function NewLoopModal({ open, onClose, onCreate }: NewLoopModalProps) {
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState("Algebra & Induction");
  const [goalPlain, setGoalPlain] = useState("");
  const [leanCode, setLeanCode] = useState(DEFAULT_LEAN);
  const [falsifierCode, setFalsifierCode] = useState(DEFAULT_FALSIFIER);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreate({ title, domain, goalPlain, leanCode, falsifierCode });
    setTitle("");
    setDomain("Algebra & Induction");
    setGoalPlain("");
    setLeanCode(DEFAULT_LEAN);
    setFalsifierCode(DEFAULT_FALSIFIER);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/80 p-4 backdrop-blur-[3px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-loop-title"
        className="crop-marks max-h-[92vh] w-full max-w-xl overflow-y-auto border border-rule-strong bg-ink-900 shadow-[0_40px_120px_-20px_rgb(0_0_0/0.8)]"
      >
        <div className="flex items-start justify-between border-b border-rule px-6 pb-4 pt-5">
          <div>
            <div className="eyebrow text-brass">New specimen</div>
            <h2
              id="new-loop-title"
              className="mt-1 font-display text-[28px] leading-none text-paper"
            >
              Create Custom Proof Loop
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 p-1 text-paper-mute transition hover:text-paper"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 px-6 py-5">
          <div>
            <label className={labelClass}>Loop Title</label>
            <input
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Triangular Number Formula"
              className={`${inputClass} font-display text-[20px]`}
            />
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Domain</label>
              <input
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Goal (Plain English)</label>
              <input
                value={goalPlain}
                onChange={(e) => setGoalPlain(e.target.value)}
                placeholder="What are we proving?"
                className={`${inputClass} font-serif italic`}
              />
            </div>
          </div>

          <div>
            <label className={`${labelClass} flex items-center justify-between`}>
              <span>Initial Lean 4 Code</span>
              <span className="normal-case tracking-normal text-paper-faint">Proof.lean</span>
            </label>
            <textarea
              rows={5}
              spellCheck={false}
              value={leanCode}
              onChange={(e) => setLeanCode(e.target.value)}
              className={codeClass}
            />
          </div>

          <div>
            <label className={`${labelClass} flex items-center justify-between`}>
              <span>&lt;5s Python Falsifier</span>
              <span className="normal-case tracking-normal text-paper-faint">falsify.py</span>
            </label>
            <textarea
              rows={4}
              spellCheck={false}
              value={falsifierCode}
              onChange={(e) => setFalsifierCode(e.target.value)}
              className={codeClass}
            />
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-rule pt-4">
            <span className="hidden font-mono text-[10px] text-paper-faint sm:block">
              esc to close
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-8 border border-rule-strong px-3.5 text-[12px] font-medium text-paper-dim transition hover:border-paper-mute hover:text-paper"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-8 rounded-sm bg-brass px-4 text-[12px] font-semibold text-ink-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] transition hover:bg-brass-bright"
              >
                Create &amp; Open Loop
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
