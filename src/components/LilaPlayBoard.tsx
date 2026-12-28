import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Flame,
  Lock,
  ShieldAlert,
  Sparkles,
  Unlock,
} from "lucide-react";

interface LilaPlayBoardProps {
  isRunning: boolean;
  onCompileClockLock: (
    modulus: number,
    forbiddenResidue: number,
    numSquares: 2 | 3
  ) => void;
}

interface ResidueInfo {
  residue: number;
  reachable: boolean;
  witness: string | null;
}

interface DeadEndChallenge {
  id: string;
  tag: string;
  question: string;
  options: Array<{ label: string; correct: boolean; feedback: string }>;
  shareBadge: string;
}

const DEAD_END_CHALLENGES: DeadEndChallenge[] = [
  {
    id: "euler-41",
    tag: "COUNTERMODEL",
    question: "Euler's n² + n + 41 is prime for n = 0..39. Does it stay prime forever?",
    options: [
      {
        label: "Yes — 40 primes in a row proves it",
        correct: false,
        feedback: "Trap! Finite streaks never prove a universal claim. Check n = 40.",
      },
      {
        label: "Dead end — killed at n = 40 (1681 = 41²)",
        correct: true,
        feedback: "Killed in <1ms! At n = 40, 40² + 40 + 41 = 41 · 41.",
      },
    ],
    shareBadge: "🟥 Killed Euler n=40",
  },
  {
    id: "euclid-prod",
    tag: "COUNTERMODEL",
    question: "In Euclid's proof, is (p₁·p₂·…·pₖ + 1) always itself prime?",
    options: [
      {
        label: "Dead end — 2·3·5·7·11·13 + 1 = 30031 = 59 × 509",
        correct: true,
        feedback: "Direct hit! You only need ANY prime factor of N! + 1, not N! + 1 itself.",
      },
      {
        label: "Yes — adding 1 to a product of primes is always prime",
        correct: false,
        feedback: "Classic myth! Python kills it at k = 6: 30031 = 59 × 509.",
      },
    ],
    shareBadge: "🟥 Killed Euclid 30031",
  },
  {
    id: "mod-4-lock",
    tag: "MDL QUOTIENT",
    question: "What is the smallest modulus m where a² + b² cannot hit every residue?",
    options: [
      {
        label: "mod 2 or mod 3",
        correct: false,
        feedback: "Both escape: 1²+2²=5 hits 1 (mod 2), and {0,1,2} are all reachable mod 3.",
      },
      {
        label: "mod 4 — residue 3 is permanently unreachable",
        correct: true,
        feedback: "Locked! Squares mod 4 are only {0, 1}, so a² + b² never reaches 3.",
      },
    ],
    shareBadge: "🟨 Locked mod 4",
  },
  {
    id: "mathlib-ring",
    tag: "LEAN 4 TACTIC",
    question: "Which tactic closes non-linear identities like Sophie Germain & Euler 4-Square?",
    options: [
      {
        label: "omega (linear arithmetic)",
        correct: false,
        feedback: "Dead end! `omega` is linear Presburger arithmetic only — fails on degree 4.",
      },
      {
        label: "Mathlib `ring` / `nlinarith`",
        correct: true,
        feedback: "Sealed! Mathlib `ring` closes degree-4 polynomial identities with 0 sorry.",
      },
    ],
    shareBadge: "🟩 Mathlib ring (0 sorry)",
  },
];

function computeClockBoard(modulus: number, numSquares: 2 | 3): {
  squares: number[];
  residues: ResidueInfo[];
  forbidden: number[];
} {
  const squares = Array.from(
    new Set(Array.from({ length: modulus }, (_, x) => (x * x) % modulus))
  ).sort((a, b) => a - b);

  const witnesses = new Map<number, string>();
  if (numSquares === 2) {
    for (let a = 0; a < modulus; a += 1) {
      for (let b = a; b < modulus; b += 1) {
        const sum = (a * a + b * b) % modulus;
        if (!witnesses.has(sum)) {
          witnesses.set(
            sum,
            `${a}² + ${b}² = ${a * a + b * b} ≡ ${sum} (mod ${modulus})`
          );
        }
      }
    }
  } else {
    for (let a = 0; a < modulus; a += 1) {
      for (let b = a; b < modulus; b += 1) {
        for (let c = b; c < modulus; c += 1) {
          const sum = (a * a + b * b + c * c) % modulus;
          if (!witnesses.has(sum)) {
            witnesses.set(
              sum,
              `${a}² + ${b}² + ${c}² = ${a * a + b * b + c * c} ≡ ${sum} (mod ${modulus})`
            );
          }
        }
      }
    }
  }

  const residues: ResidueInfo[] = Array.from({ length: modulus }, (_, r) => ({
    residue: r,
    reachable: witnesses.has(r),
    witness: witnesses.get(r) ?? null,
  }));

  return {
    squares,
    residues,
    forbidden: residues.filter((x) => !x.reachable).map((x) => x.residue),
  };
}

export function LilaPlayBoard({
  isRunning,
  onCompileClockLock,
}: LilaPlayBoardProps) {
  const [boardTab, setBoardTab] = useState<"clock" | "streak">("streak");
  const [modulus, setModulus] = useState<number>(4);
  const [numSquares, setNumSquares] = useState<2 | 3>(2);
  const [selectedHour, setSelectedHour] = useState<number>(3);

  // Duolingo-style Dead-End Hunt state
  const [challengeIdx, setChallengeIdx] = useState<number>(0);
  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [lastFeedback, setLastFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const board = useMemo(
    () => computeClockBoard(modulus, numSquares),
    [modulus, numSquares]
  );

  const activeHour =
    selectedHour < modulus ? selectedHour : board.forbidden[0] ?? 0;
  const activeInfo = board.residues[activeHour] ?? board.residues[0];
  const hasLock = board.forbidden.length > 0;

  const currentChallenge = DEAD_END_CHALLENGES[challengeIdx];
  const streakCount = solvedIds.length;
  const xp = streakCount * 10;

  const handleAnswer = (opt: {
    label: string;
    correct: boolean;
    feedback: string;
  }) => {
    setLastFeedback({ ok: opt.correct, text: opt.feedback });
    if (opt.correct && !solvedIds.includes(currentChallenge.id)) {
      setSolvedIds((prev) => [...prev, currentChallenge.id]);
    }
  };

  const handleCopyShareCard = async () => {
    const badges = DEAD_END_CHALLENGES.map((c) =>
      solvedIds.includes(c.id) ? c.shareBadge : "⬜ Pending"
    ).join(" · ");
    const shareText = `FlowMath · Dead-End Hunt 🔥 ${streakCount}/${DEAD_END_CHALLENGES.length} (${xp} XP)\n${badges}\nBuilt with Lean 4 + Mathlib on Convex`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const CX = 140;
  const CY = 128;
  const R = 90;

  return (
    <div className="space-y-3">
      {/* Mode Switcher: Dead-End Streak (Duolingo-style) vs Modular Clock */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex border border-rule-strong bg-ink-950 p-0.5 font-mono text-[10.5px]">
          <button
            type="button"
            onClick={() => setBoardTab("streak")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 transition ${
              boardTab === "streak"
                ? "bg-brass font-semibold text-ink-950"
                : "text-paper-mute hover:text-paper"
            }`}
          >
            <Flame className="h-3 w-3" />
            Dead-End Hunt
          </button>
          <button
            type="button"
            onClick={() => setBoardTab("clock")}
            className={`px-2.5 py-1 transition ${
              boardTab === "clock"
                ? "bg-brass font-semibold text-ink-950"
                : "text-paper-mute hover:text-paper"
            }`}
          >
            Mod Clock
          </button>
        </div>

        <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-brass-bright">
          <Flame className="h-3.5 w-3.5 text-brass" />
          <span>
            {streakCount}/{DEAD_END_CHALLENGES.length} · {xp} XP
          </span>
        </div>
      </div>

      {boardTab === "streak" ? (
        <div className="rounded-sm border border-rule bg-ink-950/85 p-3.5">
          {/* Progress pips */}
          <div className="flex items-center justify-between gap-1.5">
            {DEAD_END_CHALLENGES.map((c, idx) => {
              const solved = solvedIds.includes(c.id);
              const active = idx === challengeIdx;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setChallengeIdx(idx);
                    setLastFeedback(null);
                  }}
                  className={`h-2 flex-1 rounded-full transition ${
                    solved
                      ? "bg-verdigris"
                      : active
                        ? "bg-brass"
                        : "bg-rule-strong hover:bg-paper-faint"
                  }`}
                  aria-label={`Challenge ${idx + 1}`}
                />
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between">
            <span className="eyebrow text-vermilion">
              {currentChallenge.tag} · {challengeIdx + 1}/{DEAD_END_CHALLENGES.length}
            </span>
            {solvedIds.includes(currentChallenge.id) && (
              <span className="font-mono text-[10px] text-verdigris">
                ✓ KILLED (+10 XP)
              </span>
            )}
          </div>

          <p className="mt-2 font-serif text-[15px] leading-snug text-paper">
            {currentChallenge.question}
          </p>

          <div className="mt-3 space-y-2">
            {currentChallenge.options.map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => handleAnswer(opt)}
                className="w-full rounded-sm border border-rule-strong bg-ink-900 px-3 py-2 text-left font-mono text-[11px] text-paper-dim transition hover:border-brass/70 hover:text-paper"
              >
                {opt.label}
              </button>
            ))}
          </div>

          {lastFeedback && (
            <div
              className={`mt-3 rounded-sm border p-2.5 font-mono text-[11px] ${
                lastFeedback.ok
                  ? "border-verdigris/40 bg-verdigris/[0.08] text-verdigris"
                  : "border-vermilion/40 bg-vermilion/[0.08] text-vermilion"
              }`}
            >
              {lastFeedback.text}
            </div>
          )}

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-rule pt-3">
            <button
              type="button"
              onClick={() => void handleCopyShareCard()}
              className="inline-flex items-center gap-1.5 rounded-sm border border-brass/50 bg-brass/10 px-2.5 py-1.5 font-mono text-[10.5px] font-medium text-brass-bright transition hover:bg-brass/20"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-verdigris" />
                  Copied Share Card!
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Share Streak Card
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setChallengeIdx((i) => (i + 1) % DEAD_END_CHALLENGES.length);
                setLastFeedback(null);
              }}
              className="rounded-sm border border-rule-strong px-2.5 py-1.5 font-mono text-[10.5px] text-paper-dim transition hover:border-paper-mute hover:text-paper"
            >
              Next →
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-sm border border-rule bg-ink-950/80 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="eyebrow text-brass">
              Līlā Play Board · Modular Clock
            </span>
            <div className="inline-flex border border-rule-strong bg-ink-900 p-0.5 font-mono text-[10px]">
              {([2, 3] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setNumSquares(k);
                    const next = computeClockBoard(modulus, k);
                    if (next.forbidden.length > 0) {
                      setSelectedHour(next.forbidden[0]);
                    }
                  }}
                  className={`px-2 py-0.5 transition ${
                    numSquares === k
                      ? "bg-brass font-semibold text-ink-950"
                      : "text-paper-mute hover:text-paper"
                  }`}
                >
                  {k === 2 ? "a² + b²" : "a² + b² + c²"}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-2 font-serif text-[13.5px] leading-snug text-paper-dim">
            Turn the clock modulus until an hour stays{" "}
            <span className="text-brass">dark &amp; locked</span>. Click any
            dark hour to trap the Boss Monster and compile a real{" "}
            <span className="font-mono text-[11px] text-verdigris">
              Lean 4.37.1
            </span>{" "}
            theorem.
          </p>

          <div className="mt-3 flex items-center gap-3">
            <span className="font-mono text-[11px] text-paper-mute">
              mod <strong className="text-paper">{modulus}</strong>
            </span>
            <input
              type="range"
              min={2}
              max={12}
              value={modulus}
              onChange={(e) => {
                const m = Number(e.target.value);
                setModulus(m);
                const next = computeClockBoard(m, numSquares);
                setSelectedHour(next.forbidden[0] ?? 0);
              }}
              className="flex-1 accent-brass"
              aria-label="Modular clock size"
            />
            <span
              className={`font-mono text-[10px] ${
                hasLock ? "text-verdigris" : "text-vermilion"
              }`}
            >
              {hasLock ? `${board.forbidden.length} locked` : "0 locked"}
            </span>
          </div>

          <div className="mt-2 flex justify-center">
            <svg
              viewBox="0 0 280 256"
              className="h-[210px] w-full max-w-[280px] select-none"
              role="img"
              aria-label={`Modular clock mod ${modulus}`}
            >
              <circle
                cx={CX}
                cy={CY}
                r={R}
                fill="none"
                stroke="var(--color-rule-strong)"
                strokeWidth="1.2"
                strokeDasharray="3 4"
              />
              <text
                x={CX}
                y={CY - 8}
                textAnchor="middle"
                fill="var(--color-paper-mute)"
                fontSize="10"
                fontFamily="var(--font-mono)"
              >
                SQUARES MOD {modulus}
              </text>
              <text
                x={CX}
                y={CY + 12}
                textAnchor="middle"
                fill="var(--color-brass)"
                fontSize="12"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {`{${board.squares.join(", ")}}`}
              </text>

              {board.residues.map((item) => {
                const angle =
                  (item.residue / modulus) * Math.PI * 2 - Math.PI / 2;
                const x = CX + R * Math.cos(angle);
                const y = CY + R * Math.sin(angle);
                const isSelected = item.residue === activeHour;
                const isLocked = !item.reachable;

                return (
                  <g
                    key={item.residue}
                    onClick={() => setSelectedHour(item.residue)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle
                        cx={x}
                        cy={y}
                        r={21}
                        fill="none"
                        stroke={
                          isLocked
                            ? "var(--color-brass)"
                            : "var(--color-vermilion)"
                        }
                        strokeWidth="1.5"
                        opacity="0.7"
                      />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={16}
                      fill={
                        isLocked
                          ? isSelected
                            ? "var(--color-brass)"
                            : "var(--color-ink-900)"
                          : "var(--color-ink-800)"
                      }
                      stroke={
                        isLocked
                          ? "var(--color-brass)"
                          : "var(--color-verdigris)"
                      }
                      strokeWidth={isSelected ? "2" : "1.2"}
                    />
                    <text
                      x={x}
                      y={y + 4}
                      textAnchor="middle"
                      fill={
                        isLocked && isSelected
                          ? "var(--color-ink-950)"
                          : isLocked
                            ? "var(--color-brass-bright)"
                            : "var(--color-paper)"
                      }
                      fontSize="12"
                      fontWeight="600"
                      fontFamily="var(--font-mono)"
                    >
                      {item.residue}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div
            className={`mt-2 rounded-sm border p-3 ${
              !activeInfo.reachable
                ? "border-brass/50 bg-brass/[0.07]"
                : "border-vermilion/40 bg-vermilion/[0.06]"
            }`}
          >
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold">
              {!activeInfo.reachable ? (
                <>
                  <Lock className="h-3.5 w-3.5 text-brass" />
                  <span className="text-brass-bright">
                    TRAPPED: {activeInfo.residue} (mod {modulus}) is UNREACHABLE
                  </span>
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5 text-vermilion" />
                  <span className="text-vermilion">
                    BOSS ESCAPES at {activeInfo.residue} (mod {modulus})
                  </span>
                </>
              )}
            </div>

            <p className="mt-1.5 font-mono text-[11px] text-paper-dim">
              {!activeInfo.reachable
                ? `No combination of ${numSquares} squares from {${board.squares.join(", ")}} can ever sum to ${activeInfo.residue} mod ${modulus}.`
                : `Escape witness: ${activeInfo.witness}`}
            </p>

            {!activeInfo.reachable ? (
              <button
                type="button"
                disabled={isRunning}
                onClick={() =>
                  onCompileClockLock(modulus, activeInfo.residue, numSquares)
                }
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-sm bg-brass px-3 py-2 font-mono text-[11px] font-semibold text-ink-950 transition hover:bg-brass-bright disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {isRunning
                  ? "Compiling in Lean 4.37.1..."
                  : `Compile "${numSquares === 2 ? "a²+b²" : "a²+b²+c²"} ≠ ${modulus}k + ${activeInfo.residue}" → Lean 4`}
              </button>
            ) : (
              <div className="mt-2 flex items-center gap-1.5 font-mono text-[10px] text-paper-mute">
                <ShieldAlert className="h-3 w-3 text-vermilion" />
                {hasLock
                  ? `Click a locked brass hour (${board.forbidden.join(", ")}) to trap the Boss.`
                  : `All hours reachable mod ${modulus}! Turn the dial (try mod 4, 8, or 12).`}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
