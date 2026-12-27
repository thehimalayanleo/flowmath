import type { LeanAuditResult } from "../../convex/lib/leanGate";
import type { LoopStepView, ObstructionView, WorkspaceView } from "../types/ide";

export type ReelAspect = "9:16" | "16:9";

export interface ReelSceneData {
  workspace: WorkspaceView;
  steps: LoopStepView[];
  obstructions: ObstructionView[];
  leanAudit: LeanAuditResult;
}

export const REEL_DURATION_MS = 12000;

/* ------------------------------------------------------------------ */
/* Palette, type, timing                                               */
/* ------------------------------------------------------------------ */

const PALETTE = {
  bg: "#0b0c0e",
  surface: "#12141a",
  surfaceHi: "#181b22",
  rule: "#24272e",
  paper: "#ebe5d8",
  paperDim: "#b3ad9f",
  paperMute: "#7d786d",
  brass: "#d6a85a",
  verdigris: "#6fbfa3",
  vermilion: "#e46a4c",
  iris: "#a99cf2",
};

const FONT = {
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  display: '"Instrument Serif", "Newsreader", Georgia, serif',
  body: '"Newsreader", "Iowan Old Style", Georgia, serif',
};

const SCENES = [
  { start: 0, end: 3000, chapter: "THESIS" },
  { start: 3000, end: 6500, chapter: "FALSIFY" },
  { start: 6500, end: 10000, chapter: "FORMALIZE" },
  { start: 10000, end: REEL_DURATION_MS, chapter: "MIRROR" },
] as const;

const FALSIFY_BUDGET_MS = 5000;

/* ------------------------------------------------------------------ */
/* Easing: real cubic-bezier solver (CSS timing-function semantics)    */
/* ------------------------------------------------------------------ */

type Ease = (x: number) => number;

function cubicBezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i += 1) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-5) return sampleY(t);
      const d = slopeX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 30; i += 1) {
      const v = sampleX(t);
      if (Math.abs(v - x) < 1e-5) break;
      if (v < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sampleY(t);
  };
}

const EASE = {
  /** expo-like settle, the "Apple" curve */
  out: cubicBezier(0.16, 1, 0.3, 1),
  /** symmetric, for travel between two states */
  inOut: cubicBezier(0.65, 0, 0.35, 1),
  /** material standard */
  std: cubicBezier(0.4, 0, 0.2, 1),
  /** accelerate away, for exits */
  in: cubicBezier(0.55, 0, 1, 0.45),
  /** small overshoot, for stamps and badges */
  back: cubicBezier(0.34, 1.56, 0.64, 1),
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const win = (t: number, start: number, dur: number) => clamp01((t - start) / dur);

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/* ------------------------------------------------------------------ */
/* Frame context + drawing helpers                                     */
/* ------------------------------------------------------------------ */

interface Frame {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** base-unit scale: 1 at 1280x720 / 720x1280 */
  k: number;
  isV: boolean;
  pad: number;
  /** top of the content area (below header) */
  top: number;
  /** bottom of the content area (above footer) */
  bottom: number;
  /** content width */
  cw: number;
  t: number;
  data: ReelSceneData;
}

function setFont(f: Frame, spec: string, size: number, family: string) {
  f.ctx.font = `${spec} ${size * f.k}px ${family}`;
}

function withAlpha(ctx: CanvasRenderingContext2D, a: number, fn: () => void) {
  if (a <= 0.001) return;
  ctx.save();
  ctx.globalAlpha *= clamp01(a);
  fn();
  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Letter-spaced text. Returns drawn width. */
function drawTracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number,
  align: "left" | "right" | "center" = "left"
): number {
  const chars = Array.from(text);
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total =
    widths.reduce((s, v) => s + v, 0) + tracking * Math.max(0, chars.length - 1);
  let cx = align === "right" ? x - total : align === "center" ? x - total / 2 : x;
  ctx.textAlign = "left";
  chars.forEach((c, i) => {
    ctx.fillText(c, cx, y);
    cx += widths[i] + tracking;
  });
  return total;
}

function trackedWidth(ctx: CanvasRenderingContext2D, text: string, tracking: number) {
  const chars = Array.from(text);
  return (
    chars.reduce((s, c) => s + ctx.measureText(c).width, 0) +
    tracking * Math.max(0, chars.length - 1)
  );
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${text.slice(0, mid).trimEnd()}…`).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return `${text.slice(0, lo).trimEnd()}…`;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function clampLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  max: number,
  maxW: number
): string[] {
  if (lines.length <= max) return lines;
  const out = lines.slice(0, max);
  out[max - 1] = fitText(ctx, `${out[max - 1]} ${lines[max]}`, maxW);
  if (!out[max - 1].endsWith("…")) out[max - 1] = `${out[max - 1]}…`;
  return out;
}

/** Arc progress ring with round caps and a glowing head. */
function drawRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  width: number,
  frac: number,
  color: string,
  track: string | null,
  glow = true
) {
  ctx.save();
  ctx.lineCap = "round";
  if (track) {
    ctx.strokeStyle = track;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  const f = clamp01(frac);
  if (f > 0.001) {
    const a0 = -Math.PI / 2;
    const a1 = a0 + Math.PI * 2 * f;
    if (glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = width * 2.2;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    ctx.stroke();
    if (glow) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, width * 0.95, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawCheck(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  p: number,
  color: string,
  lw: number
) {
  // two-segment check, drawn progressively
  const pts: [number, number][] = [
    [cx - s * 0.5, cy + s * 0.02],
    [cx - s * 0.14, cy + s * 0.36],
    [cx + s * 0.55, cy - s * 0.4],
  ];
  const l1 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
  const l2 = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]);
  const d = clamp01(p) * (l1 + l2);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  if (d <= l1) {
    const q = d / l1;
    ctx.lineTo(lerp(pts[0][0], pts[1][0], q), lerp(pts[0][1], pts[1][1], q));
  } else {
    ctx.lineTo(pts[1][0], pts[1][1]);
    const q = (d - l1) / l2;
    ctx.lineTo(lerp(pts[1][0], pts[2][0], q), lerp(pts[1][1], pts[2][1], q));
  }
  ctx.stroke();
  ctx.restore();
}

function drawCross(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  p: number,
  color: string,
  lw: number
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = "round";
  const a = clamp01(p * 2);
  const b = clamp01(p * 2 - 1);
  ctx.beginPath();
  ctx.moveTo(cx - s, cy - s);
  ctx.lineTo(cx - s + 2 * s * a, cy - s + 2 * s * a);
  if (b > 0) {
    ctx.moveTo(cx + s, cy - s);
    ctx.lineTo(cx + s - 2 * s * b, cy - s + 2 * s * b);
  }
  ctx.stroke();
  ctx.restore();
}

/** Pill-shaped status badge. Returns its width. */
function drawBadge(
  f: Frame,
  text: string,
  x: number,
  cy: number,
  color: string,
  opts: { align?: "left" | "right"; scale?: number; size?: number; filled?: boolean } = {}
): number {
  const { ctx, k } = f;
  const size = opts.size ?? 11.5;
  setFont(f, "600", size, FONT.mono);
  const tracking = 1.4 * k;
  const tw = trackedWidth(ctx, text, tracking);
  const padX = 11 * k;
  const bw = tw + padX * 2;
  const bh = (size + 13) * k;
  const bx = opts.align === "right" ? x - bw : x;
  const s = opts.scale ?? 1;
  ctx.save();
  ctx.translate(bx + bw / 2, cy);
  ctx.scale(s, s);
  roundRect(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2);
  ctx.fillStyle = opts.filled ? color : hexA(color, 0.12);
  ctx.fill();
  ctx.strokeStyle = hexA(color, 0.85);
  ctx.lineWidth = 1.2 * k;
  ctx.stroke();
  ctx.fillStyle = opts.filled ? PALETTE.bg : color;
  ctx.textBaseline = "middle";
  drawTracked(ctx, text, -tw / 2, 0.5 * k, tracking);
  ctx.restore();
  return bw;
}

/* ------------------------------------------------------------------ */
/* Backdrop + chrome                                                   */
/* ------------------------------------------------------------------ */

function drawBackdrop(f: Frame) {
  const { ctx, w, h, k, t, isV } = f;
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, w, h);

  // Drifting brass key light + cool iris fill
  const gx = w * (isV ? 0.55 : 0.7) + Math.sin(t / 2400) * w * 0.04;
  const gy = h * (isV ? 0.2 : 0.32) + Math.cos(t / 3100) * h * 0.03;
  const g1 = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(w, h) * 0.75);
  g1.addColorStop(0, hexA(PALETTE.brass, 0.13));
  g1.addColorStop(0.45, hexA(PALETTE.brass, 0.035));
  g1.addColorStop(1, hexA(PALETTE.bg, 0));
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);

  const ix = w * 0.08 + Math.cos(t / 2800) * w * 0.03;
  const iy = h * 0.92;
  const g2 = ctx.createRadialGradient(ix, iy, 0, ix, iy, Math.max(w, h) * 0.6);
  g2.addColorStop(0, hexA(PALETTE.iris, 0.07));
  g2.addColorStop(1, hexA(PALETTE.bg, 0));
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, w, h);

  // Measured grid: draws itself in during the title, then recedes
  const recede = 1 - 0.55 * EASE.inOut(win(t, 2700, 900));
  const step = 48 * k;
  const ox = (w % step) / 2;
  const oy = (h % step) / 2;
  ctx.save();
  ctx.lineWidth = 1;
  const cols = Math.ceil(w / step) + 1;
  const rows = Math.ceil(h / step) + 1;
  for (let i = 0; i < cols; i += 1) {
    const x = Math.round(ox + i * step) + 0.5;
    const len = h * EASE.out(win(t, 60 + i * 18, 1200));
    const major = i % 4 === 0;
    ctx.strokeStyle = hexA(PALETTE.paper, (major ? 0.06 : 0.032) * recede);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, len);
    ctx.stroke();
  }
  for (let j = 0; j < rows; j += 1) {
    const y = Math.round(oy + j * step) + 0.5;
    const len = w * EASE.out(win(t, 120 + j * 18, 1200));
    const major = j % 4 === 0;
    ctx.strokeStyle = hexA(PALETTE.paper, (major ? 0.06 : 0.032) * recede);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(len, y);
    ctx.stroke();
  }
  ctx.restore();

  // Orbital arcs: an astrolabe in the corner
  const acx = isV ? w * 0.9 : w * 0.82;
  const acy = isV ? h * 0.2 : h * 0.34;
  const arcIntensity = t < 3000 ? 1 : 0.45 + 0.1 * Math.sin(t / 900);
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < 6; i += 1) {
    const r = (96 + i * 62) * k;
    const dir = i % 2 === 0 ? 1 : -1;
    const a0 = -Math.PI * 0.95 + i * 0.41 + t * 0.00006 * dir;
    const sweep = (0.55 + 0.17 * i) * Math.PI * EASE.out(win(t, 150 + i * 110, 1700));
    ctx.strokeStyle = hexA(i === 2 ? PALETTE.iris : PALETTE.brass, (0.2 - i * 0.024) * arcIntensity);
    ctx.lineWidth = (i === 0 ? 1.6 : 1) * k;
    ctx.beginPath();
    ctx.arc(acx, acy, r, a0, a0 + sweep);
    ctx.stroke();
    if (i === 1 || i === 3) {
      const ta = a0 + sweep;
      ctx.fillStyle = hexA(PALETTE.brass, 0.75 * arcIntensity);
      ctx.shadowColor = PALETTE.brass;
      ctx.shadowBlur = 10 * k;
      ctx.beginPath();
      ctx.arc(acx + Math.cos(ta) * r, acy + Math.sin(ta) * r, 2.6 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  ctx.setLineDash([2 * k, 9 * k]);
  ctx.strokeStyle = hexA(PALETTE.paper, 0.09 * arcIntensity);
  ctx.lineWidth = 1 * k;
  ctx.beginPath();
  ctx.arc(acx, acy, 440 * k * EASE.out(win(t, 300, 1800)), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Vignette
  const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.78);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}

function drawLogoMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  p: number,
  lw: number
) {
  // An almost-closed loop with an arrowhead, and a check inside: the proof loop.
  const sweep = Math.PI * 1.65 * EASE.inOut(clamp01(p * 1.3));
  const a0 = -Math.PI * 0.35;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a0 + sweep);
  ctx.stroke();
  if (sweep > 0.2) {
    const ae = a0 + sweep;
    const ex = cx + Math.cos(ae) * r;
    const ey = cy + Math.sin(ae) * r;
    const tx = -Math.sin(ae);
    const ty = Math.cos(ae);
    const hs = r * 0.42;
    ctx.beginPath();
    ctx.moveTo(ex + tx * hs * 0.2 - Math.cos(ae) * hs * 0.55, ey + ty * hs * 0.2 - Math.sin(ae) * hs * 0.55);
    ctx.lineTo(ex + tx * hs * 0.75, ey + ty * hs * 0.75);
    ctx.lineTo(ex + tx * hs * 0.2 + Math.cos(ae) * hs * 0.55, ey + ty * hs * 0.2 + Math.sin(ae) * hs * 0.55);
    ctx.stroke();
  }
  ctx.restore();
  drawCheck(ctx, cx, cy, r * 0.62, clamp01(p * 1.6 - 0.6), PALETTE.verdigris, lw);
}

function drawChrome(f: Frame, sceneIdx: number) {
  const { ctx, w, h, k, pad, t, isV } = f;

  // Registration marks
  ctx.save();
  ctx.strokeStyle = hexA(PALETTE.paper, 0.22);
  ctx.lineWidth = 1 * k;
  const m = 20 * k;
  const L = 16 * k;
  const corners: [number, number, number, number][] = [
    [m, m, 1, 1],
    [w - m, m, -1, 1],
    [m, h - m, 1, -1],
    [w - m, h - m, -1, -1],
  ];
  for (const [x, y, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x, y + sy * L);
    ctx.lineTo(x, y);
    ctx.lineTo(x + sx * L, y);
    ctx.stroke();
  }
  ctx.restore();

  // Header
  const hy = pad + 8 * k;
  ctx.textBaseline = "middle";
  drawLogoMark(ctx, pad + 8 * k, hy, 7.5 * k, Math.max(0.999, EASE.out(win(t, 0, 900))), 1.6 * k);
  setFont(f, "600", isV ? 12 : 12.5, FONT.mono);
  ctx.fillStyle = PALETTE.brass;
  const lw = drawTracked(ctx, "FLOWMATH", pad + 26 * k, hy, 2.4 * k);
  ctx.fillStyle = PALETTE.paperDim;
  drawTracked(ctx, "  ·  PROOFLOOP STUDIO", pad + 26 * k + lw, hy, 2.4 * k);

  setFont(f, "500", isV ? 11.5 : 12, FONT.mono);
  ctx.fillStyle = PALETTE.paperMute;
  const chap = `${String(sceneIdx + 1).padStart(2, "0")} / 04  ·  ${SCENES[sceneIdx].chapter}`;
  drawTracked(ctx, chap, w - pad, hy, 2 * k, "right");

  // Header hairline with a brass progress filament
  const ry = pad + 30 * k;
  ctx.fillStyle = PALETTE.rule;
  ctx.fillRect(pad, ry, w - pad * 2, Math.max(1, 1 * k));
  const prog = clamp01(t / REEL_DURATION_MS);
  ctx.fillStyle = hexA(PALETTE.brass, 0.85);
  ctx.fillRect(pad, ry, (w - pad * 2) * prog, Math.max(1, 1 * k));

  // Footer: four chapter segments
  const fy = h - pad - 20 * k;
  const gap = 8 * k;
  const segW = (w - pad * 2 - gap * 3) / 4;
  SCENES.forEach((s, i) => {
    const x = pad + i * (segW + gap);
    const fill = EASE.inOut(win(t, s.start, s.end - s.start));
    ctx.fillStyle = PALETTE.rule;
    roundRect(ctx, x, fy, segW, 3 * k, 1.5 * k);
    ctx.fill();
    if (fill > 0) {
      ctx.fillStyle = i === sceneIdx ? PALETTE.brass : hexA(PALETTE.paperDim, 0.55);
      roundRect(ctx, x, fy, Math.max(3 * k, segW * fill), 3 * k, 1.5 * k);
      ctx.fill();
    }
  });

  const by = h - pad + 2 * k;
  setFont(f, "500", isV ? 10.5 : 11, FONT.mono);
  ctx.fillStyle = PALETTE.paperMute;
  drawTracked(ctx, "CONVEX + MASTRA + DAYTONA  ·  BUILD BREAK", pad, by, 1.6 * k);
  const secs = (Math.min(t, REEL_DURATION_MS) / 1000).toFixed(1).padStart(4, "0");
  drawTracked(ctx, `00:${secs} / 00:12.0`, w - pad, by, 1.6 * k, "right");
  ctx.textBaseline = "alphabetic";
}

function drawSectionLabel(f: Frame, lt: number, num: string, text: string) {
  const { ctx, k, pad, top } = f;
  const p = EASE.out(win(lt, 80, 700));
  withAlpha(ctx, p, () => {
    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(pad, top - 5 * k, 22 * k * p, 2 * k);
    setFont(f, "600", 12, FONT.mono);
    ctx.fillStyle = PALETTE.brass;
    const nw = drawTracked(ctx, num, pad + 32 * k, top, 2.2 * k);
    ctx.fillStyle = PALETTE.paperDim;
    drawTracked(ctx, `  ${text}`, pad + 32 * k + nw, top, 2.2 * k);
  });
}

/* ------------------------------------------------------------------ */
/* Scene 1: editorial title reveal                                     */
/* ------------------------------------------------------------------ */

function sceneThesis(f: Frame, lt: number) {
  const { ctx, k, isV, pad, top, cw, data } = f;

  // Eyebrow
  const e = EASE.out(win(lt, 120, 800));
  withAlpha(ctx, e, () => {
    const x = pad - (1 - e) * 24 * k;
    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(x, top - 5 * k, 22 * k, 2 * k);
    setFont(f, "600", 12, FONT.mono);
    const ew = drawTracked(ctx, "FLOWMATH", x + 32 * k, top, 2.6 * k);
    ctx.fillStyle = PALETTE.paperDim;
    drawTracked(
      ctx,
      isV ? "  ·  LEAN 4 + MATHLIB" : "  ·  A PROOF-LOOP IDE FOR LEAN 4 + MATHLIB",
      x + 32 * k + ew,
      top,
      2.6 * k
    );
  });

  // Title: masked line-by-line rise
  const lines = ["Steer formal math", "by intuition.", "Lock it in Lean 4."];
  const colW = isV ? cw : cw * 0.66;
  let size = isV ? 76 : 84;
  setFont(f, "italic 400", size, FONT.display);
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  if (widest > colW) size *= colW / widest;
  setFont(f, "italic 400", size, FONT.display);
  const lineH = size * 1.02 * k;
  const y0 = top + (isV ? 360 : 104) * k;

  lines.forEach((line, i) => {
    const p = EASE.out(win(lt, 300 + i * 170, 1000));
    if (p <= 0) return;
    const baseY = y0 + i * lineH;
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad - 20 * k, baseY - lineH * 0.98, colW + 60 * k, lineH * 1.24);
    ctx.clip();
    ctx.globalAlpha *= clamp01(p * 1.4);
    ctx.fillStyle = i === 2 ? PALETTE.brass : PALETTE.paper;
    if (i === 2) {
      ctx.shadowColor = hexA(PALETTE.brass, 0.45);
      ctx.shadowBlur = 24 * k;
    }
    ctx.fillText(line, pad, baseY + (1 - p) * lineH * 0.9);
    ctx.restore();
  });

  // Brass rule sweep
  const ruleY = y0 + 2 * lineH + 30 * k;
  const rp = EASE.inOut(win(lt, 1050, 900));
  const ruleW = (isV ? cw * 0.6 : cw * 0.3) * rp;
  if (rp > 0) {
    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(pad, ruleY, ruleW, 1.5 * k);
    ctx.save();
    ctx.translate(pad + ruleW, ruleY + 0.75 * k);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-3.5 * k, -3.5 * k, 7 * k, 7 * k);
    ctx.restore();
  }

  // Thesis paragraph
  setFont(f, "400", isV ? 25 : 22, FONT.body);
  const thesis =
    "FlowMath turns a hunch into a checked proof. Dead ends die in under five seconds; whatever survives is sealed by Lean 4 and Mathlib.";
  const tLines = wrapLines(ctx, thesis, isV ? cw : cw * 0.5);
  tLines.forEach((l, i) => {
    const p = EASE.out(win(lt, 1250 + i * 90, 750));
    withAlpha(ctx, p, () => {
      ctx.fillStyle = PALETTE.paperDim;
      ctx.fillText(l, pad, ruleY + (44 + i * (isV ? 36 : 32)) * k + (1 - p) * 14 * k);
    });
  });

  // "Now proving" pill
  const pp = EASE.out(win(lt, 1750, 800));
  withAlpha(ctx, pp, () => {
    const py = ruleY + (44 + tLines.length * (isV ? 36 : 32) + (isV ? 40 : 22)) * k;
    setFont(f, "600", 11, FONT.mono);
    const lbl = "NOW PROVING";
    const lblW = trackedWidth(ctx, lbl, 2 * k);
    setFont(f, "500", 13, FONT.mono);
    const maxTitle = (isV ? cw : cw * 0.5) - lblW - 70 * k;
    const ttl = fitText(ctx, `${data.workspace.title}  ·  ${data.workspace.domain}`, maxTitle);
    const titleW = ctx.measureText(ttl).width;
    const bw = lblW + titleW + 56 * k;
    const bh = 36 * k;
    const bx = pad + (1 - pp) * -20 * k;
    roundRect(ctx, bx, py - bh / 2, bw, bh, bh / 2);
    ctx.fillStyle = hexA(PALETTE.surface, 0.85);
    ctx.fill();
    ctx.strokeStyle = PALETTE.rule;
    ctx.lineWidth = 1 * k;
    ctx.stroke();
    ctx.fillStyle = PALETTE.verdigris;
    ctx.beginPath();
    ctx.arc(bx + 18 * k, py, 3.5 * k * (0.75 + 0.25 * Math.sin(lt / 160)), 0, Math.PI * 2);
    ctx.fill();
    ctx.textBaseline = "middle";
    setFont(f, "600", 11, FONT.mono);
    ctx.fillStyle = PALETTE.brass;
    drawTracked(ctx, lbl, bx + 32 * k, py + 0.5 * k, 2 * k);
    setFont(f, "500", 13, FONT.mono);
    ctx.fillStyle = PALETTE.paper;
    ctx.fillText(ttl, bx + 44 * k + lblW, py + 0.5 * k);
    ctx.textBaseline = "alphabetic";
  });
}

/* ------------------------------------------------------------------ */
/* Scene 2: falsifier clock + dead ends killed                         */
/* ------------------------------------------------------------------ */

interface DeadEnd {
  title: string;
  witness: string;
  ms: number;
}

const FALLBACK_DEAD_ENDS: Omit<DeadEnd, "ms">[] = [
  { title: "Euler: n² + n + 41 is always prime", witness: "n = 40 → 1681 = 41²" },
  { title: "Euclid: every p# + 1 is prime", witness: "2·3·5·7·11·13 + 1 = 59 · 509" },
  { title: "x² + y² hits every residue mod 4", witness: "3 mod 4 is never reached" },
];
const FALLBACK_MS = [840, 1370, 2060];

function deadEndsFor(data: ReelSceneData): DeadEnd[] {
  const failedMs = data.steps
    .filter((s) => s.status === "failed" && s.durationMs > 0)
    .map((s) => s.durationMs);
  const src: Omit<DeadEnd, "ms">[] =
    data.obstructions.length > 0
      ? data.obstructions.slice(0, 3).map((o) => ({ title: o.title, witness: o.witness }))
      : FALLBACK_DEAD_ENDS;
  return src.map((d, i) => ({ ...d, ms: failedMs[i] ?? FALLBACK_MS[i] ?? 1000 }));
}

function sceneFalsify(f: Frame, lt: number) {
  const { ctx, k, isV, pad, top, bottom, cw, w, data } = f;
  drawSectionLabel(f, lt, "02", isV ? "DEAD ENDS DIE IN < 5S" : "PROOF FLOW  ·  DEAD ENDS DIE IN < 5 SECONDS");

  const dead = deadEndsFor(data);
  const n = dead.length;
  const N = n + 1; // + survivor
  const killAt = (i: number) => 600 + i * 620;
  const surviveAt = killAt(n) - 60;
  const cum: number[] = [];
  dead.forEach((d, i) => cum.push((cum[i - 1] ?? 0) + d.ms));

  // --- Clock geometry
  const areaTop = top + 40 * k;
  const R = isV ? 168 * k : Math.min(178 * k, (bottom - areaTop) / 2 - 26 * k);
  const cx = isV ? w / 2 : pad + R + 30 * k;
  const cy = isV ? areaTop + R + 34 * k : (areaTop + bottom) / 2;

  const enter = EASE.out(win(lt, 100, 900));

  // Elapsed falsifier time, accumulating as each dead end dies
  let elapsed = 0;
  for (let i = 0; i < n; i += 1) {
    const p = EASE.inOut(win(lt, killAt(i) - 420, 420));
    elapsed = lerp(cum[i - 1] ?? 0, cum[i], p);
    if (lt < killAt(i)) break;
  }
  const survived = lt >= surviveAt;

  withAlpha(ctx, enter, () => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(lerp(0.92, 1, enter), lerp(0.92, 1, enter));
    ctx.translate(-cx, -cy);

    // Dial face
    const face = ctx.createRadialGradient(cx, cy - R * 0.4, R * 0.1, cx, cy, R * 1.05);
    face.addColorStop(0, hexA(PALETTE.surfaceHi, 0.95));
    face.addColorStop(1, hexA(PALETTE.bg, 0.95));
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.93, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.rule;
    ctx.lineWidth = 1 * k;
    ctx.stroke();

    // Ticks: 50 per budget, one major per second
    for (let i = 0; i < 50; i += 1) {
      const a = -Math.PI / 2 + (i / 50) * Math.PI * 2;
      const major = i % 10 === 0;
      const lit = i / 50 <= elapsed / FALSIFY_BUDGET_MS;
      const r0 = R + (major ? 10 : 13) * k;
      const r1 = R + 20 * k;
      ctx.strokeStyle = lit ? hexA(PALETTE.brass, major ? 0.95 : 0.6) : hexA(PALETTE.paper, major ? 0.35 : 0.14);
      ctx.lineWidth = (major ? 1.6 : 1) * k;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
      if (major) {
        setFont(f, "500", 10, FONT.mono);
        ctx.fillStyle = PALETTE.paperMute;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${i / 10}s`, cx + Math.cos(a) * (R + 34 * k), cy + Math.sin(a) * (R + 34 * k));
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
      }
    }

    // Budget progress ring
    drawRing(
      ctx,
      cx,
      cy,
      R,
      5 * k,
      elapsed / FALSIFY_BUDGET_MS,
      survived ? PALETTE.verdigris : PALETTE.brass,
      hexA(PALETTE.paper, 0.07)
    );

    // Spokes + nodes
    const nodeR = R * 0.6;
    const angleOf = (i: number) => -Math.PI / 2 + (i / N) * Math.PI * 2;
    for (let i = 0; i < N; i += 1) {
      const a = angleOf(i);
      ctx.strokeStyle = hexA(PALETTE.paper, 0.08);
      ctx.lineWidth = 1 * k;
      ctx.setLineDash([3 * k, 5 * k]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * nodeR, cy + Math.sin(a) * nodeR);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Hand
    let handA = angleOf(0) - (Math.PI * 2) / N / 2;
    for (let i = 0; i < N; i += 1) {
      const at = i < n ? killAt(i) : surviveAt;
      const from = i === 0 ? angleOf(0) - (Math.PI * 2) / N / 2 : angleOf(i - 1);
      handA = lerp(from, angleOf(i), EASE.inOut(win(lt, at - 420, 420)));
      if (lt < at) break;
    }
    const handCol = survived ? PALETTE.verdigris : PALETTE.brass;
    ctx.save();
    ctx.strokeStyle = handCol;
    ctx.lineWidth = 2 * k;
    ctx.lineCap = "round";
    ctx.shadowColor = handCol;
    ctx.shadowBlur = 8 * k;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(handA) * R * 0.26, cy + Math.sin(handA) * R * 0.26);
    ctx.lineTo(cx + Math.cos(handA) * (nodeR - 22 * k), cy + Math.sin(handA) * (nodeR - 22 * k));
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < N; i += 1) {
      const a = angleOf(i);
      const nx = cx + Math.cos(a) * nodeR;
      const ny = cy + Math.sin(a) * nodeR;
      const nr = 15 * k;
      const isSurvivor = i === n;
      const at = isSurvivor ? surviveAt : killAt(i);
      const hit = EASE.out(win(lt, at, 380));

      // pulse
      const pulse = win(lt, at, 650);
      if (pulse > 0 && pulse < 1) {
        ctx.strokeStyle = hexA(isSurvivor ? PALETTE.verdigris : PALETTE.vermilion, 0.6 * (1 - pulse));
        ctx.lineWidth = 2 * k;
        ctx.beginPath();
        ctx.arc(nx, ny, nr + 32 * k * EASE.out(pulse), 0, Math.PI * 2);
        ctx.stroke();
      }

      const col = isSurvivor ? PALETTE.verdigris : PALETTE.vermilion;
      ctx.save();
      if (hit > 0 && isSurvivor) {
        ctx.shadowColor = PALETTE.verdigris;
        ctx.shadowBlur = 18 * k * hit;
      }
      ctx.fillStyle = hit > 0 ? hexA(col, 0.18 * hit + 0.02) : PALETTE.bg;
      ctx.strokeStyle = hit > 0 ? col : hexA(PALETTE.paper, 0.3);
      ctx.lineWidth = 1.6 * k;
      ctx.beginPath();
      ctx.arc(nx, ny, nr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (hit > 0) {
        if (isSurvivor) drawCheck(ctx, nx, ny, nr * 0.62, hit, PALETTE.verdigris, 2.2 * k);
        else drawCross(ctx, nx, ny, nr * 0.38, hit, PALETTE.vermilion, 2.2 * k);
      } else {
        setFont(f, "600", 10, FONT.mono);
        ctx.fillStyle = PALETTE.paperMute;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(isSurvivor ? "✓" : String(i + 1), nx, ny + 0.5 * k);
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
      }
    }

    // Center readout
    ctx.textAlign = "center";
    setFont(f, "600", isV ? 38 : 36, FONT.mono);
    ctx.fillStyle = survived ? PALETTE.verdigris : PALETTE.paper;
    ctx.fillText(`${(elapsed / 1000).toFixed(2)}s`, cx, cy + 8 * k);
    setFont(f, "500", 9.5, FONT.mono);
    ctx.fillStyle = PALETTE.paperMute;
    drawTracked(ctx, survived ? "SURVIVOR FOUND" : "OF 5.00s BUDGET", cx, cy + 30 * k, 1.6 * k, "center");
    ctx.restore();
  });

  // --- Dead-end cards
  const cardsX = isV ? pad : pad + R * 2 + 110 * k;
  const cardsW = isV ? cw : f.w - pad - cardsX;
  const cardsTop = isV ? cy + R + 64 * k : areaTop + 8 * k;
  const gap = 12 * k;
  const cardH = Math.min(isV ? 104 * k : 96 * k, (bottom - 8 * k - cardsTop - gap * (N - 1)) / N);

  for (let i = 0; i < N; i += 1) {
    const isSurvivor = i === n;
    const y = cardsTop + i * (cardH + gap);
    const inP = EASE.out(win(lt, 220 + i * 140, 800));
    const at = isSurvivor ? surviveAt : killAt(i);
    const hit = EASE.out(win(lt, at, 420));
    const testing = !isSurvivor && lt >= at - 420 && lt < at;
    const accent = isSurvivor ? PALETTE.verdigris : PALETTE.vermilion;

    withAlpha(ctx, inP * (isSurvivor ? lerp(0.45, 1, hit) : 1), () => {
      const x = cardsX + (1 - inP) * 48 * k;
      roundRect(ctx, x, y, cardsW, cardH, 10 * k);
      ctx.fillStyle = hit > 0 ? hexA(accent, 0.07 * hit) : hexA(PALETTE.surface, 0.9);
      ctx.fill();
      ctx.fillStyle = hexA(PALETTE.surface, 0.75);
      ctx.fill();
      ctx.strokeStyle = hit > 0 ? hexA(accent, 0.35 + 0.5 * hit) : testing ? hexA(PALETTE.brass, 0.8) : PALETTE.rule;
      ctx.lineWidth = (hit > 0 || testing ? 1.5 : 1) * k;
      ctx.stroke();

      // accent spine
      ctx.fillStyle = hit > 0 ? accent : testing ? PALETTE.brass : PALETTE.rule;
      roundRect(ctx, x, y + 12 * k, 3 * k, cardH - 24 * k, 1.5 * k);
      ctx.fill();

      const tx = x + 22 * k;
      const row1 = y + cardH * 0.42;
      const row2 = y + cardH * 0.76;

      setFont(f, "600", 10.5, FONT.mono);
      ctx.fillStyle = hit > 0 ? accent : PALETTE.paperMute;
      const tag = isSurvivor ? "SURVIVOR" : `DEAD END 0${i + 1}`;
      const tagW = drawTracked(ctx, tag, tx, y + 22 * k, 1.8 * k);

      // status, top-right of tag line
      setFont(f, "500", 10.5, FONT.mono);
      ctx.fillStyle = PALETTE.paperMute;
      if (!isSurvivor && hit <= 0) {
        const dots = ".".repeat(1 + (Math.floor(lt / 160) % 3));
        drawTracked(ctx, testing ? `  FALSIFYING${dots}` : "  QUEUED", tx + tagW, y + 22 * k, 1.4 * k);
      }

      // Title + strike-through
      const badgeRoom = 150 * k;
      setFont(f, "400", isV ? 22 : 20, FONT.body);
      const title = isSurvivor
        ? fitText(ctx, `${data.workspace.title} → Lean 4 gate`, cardsW - 44 * k - badgeRoom)
        : fitText(ctx, dead[i].title, cardsW - 44 * k - badgeRoom);
      ctx.fillStyle = !isSurvivor && hit > 0 ? lerpColorDim(hit) : PALETTE.paper;
      ctx.fillText(title, tx, row1 + 6 * k);
      if (!isSurvivor && hit > 0) {
        const tw = ctx.measureText(title).width;
        const sy = row1 + 6 * k - (isV ? 22 : 20) * k * 0.3;
        ctx.save();
        ctx.strokeStyle = PALETTE.vermilion;
        ctx.lineWidth = 2.4 * k;
        ctx.lineCap = "round";
        ctx.shadowColor = hexA(PALETTE.vermilion, 0.7);
        ctx.shadowBlur = 6 * k;
        ctx.beginPath();
        ctx.moveTo(tx - 4 * k, sy);
        ctx.lineTo(tx - 4 * k + (tw + 8 * k) * EASE.out(win(lt, at, 360)), sy);
        ctx.stroke();
        ctx.restore();
      }

      // Witness line
      setFont(f, "500", isV ? 13 : 12.5, FONT.mono);
      if (isSurvivor) {
        withAlpha(ctx, hit, () => {
          ctx.fillStyle = PALETTE.verdigris;
          ctx.fillText(fitText(ctx, "no countermodel  ·  passes every check", cardsW - 44 * k), tx, row2 + 4 * k);
        });
      } else {
        const wp = EASE.out(win(lt, at + 140, 420));
        withAlpha(ctx, wp, () => {
          ctx.fillStyle = PALETTE.vermilion;
          const lead = "WITNESS ▸ ";
          ctx.fillText(lead, tx + (1 - wp) * 10 * k, row2 + 4 * k);
          ctx.fillStyle = PALETTE.paper;
          ctx.fillText(
            fitText(ctx, dead[i].witness, cardsW - 60 * k - ctx.measureText(lead).width - badgeRoom * 0.2),
            tx + ctx.measureText(lead).width + (1 - wp) * 10 * k,
            row2 + 4 * k
          );
        });
      }

      // Badge
      if (hit > 0) {
        const bs = lerp(1.5, 1, EASE.back(win(lt, at + 60, 460)));
        withAlpha(ctx, clamp01(win(lt, at + 60, 200)), () => {
          drawBadge(
            f,
            isSurvivor ? "✓ PROMOTED" : `✕ KILLED ${(dead[i].ms / 1000).toFixed(2)}s`,
            x + cardsW - 16 * k,
            y + 22 * k,
            accent,
            { align: "right", scale: bs, size: 10 }
          );
        });
      }
    });
  }
}

function lerpColorDim(p: number): string {
  // paper -> paperMute as the dead end is struck
  const a = [0xeb, 0xe5, 0xd8];
  const b = [0x7d, 0x78, 0x6d];
  const c = a.map((v, i) => Math.round(lerp(v, b[i], clamp01(p))));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/* ------------------------------------------------------------------ */
/* Scene 3: Lean typewriter + auto-repair + verification seal          */
/* ------------------------------------------------------------------ */

const LEAN_KEYWORDS = new Set([
  "theorem", "lemma", "def", "example", "by", "have", "show", "fun", "at", "with",
  "import", "open", "namespace", "end", "where", "calc", "let", "intro", "intros",
  "induction", "cases", "rcases", "obtain", "exact", "apply", "refine", "use", "constructor",
]);
const LEAN_TACTICS = new Set([
  "simp", "ring", "ring_nf", "omega", "decide", "rfl", "norm_num", "linarith", "nlinarith",
  "positivity", "aesop", "field_simp", "push_cast", "linear_combination", "gcongr", "trivial",
]);

function tokenColor(tok: string): string {
  if (tok.startsWith("--")) return PALETTE.paperMute;
  if (tok === "sorry" || tok === "admit") return PALETTE.vermilion;
  if (LEAN_KEYWORDS.has(tok)) return PALETTE.brass;
  if (LEAN_TACTICS.has(tok)) return PALETTE.verdigris;
  if (/^\d+$/.test(tok)) return PALETTE.iris;
  if (/^[ℕℤℚℝ]$/.test(tok) || /^(Nat|Int|Real|Prop|Type)$/.test(tok)) return PALETTE.iris;
  if (/^[:=<>≤≥≠→↔∀∃∧∨¬+\-*\/^|]+$/.test(tok)) return PALETTE.paperDim;
  return PALETTE.paper;
}

/** Draws the first `chars` characters of a Lean line with token colours. Returns caret x. */
function drawLeanLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
  chars: number
): number {
  const tokens = line.match(/--.*$|\s+|[A-Za-z_][\w.'!?₀-₉]*|\d+|:=|./gu) ?? [];
  let used = 0;
  let cx = x;
  for (const tok of tokens) {
    if (used >= chars) break;
    const part = tok.slice(0, Math.max(0, chars - used));
    used += tok.length;
    ctx.fillStyle = tokenColor(tok);
    ctx.fillText(part, cx, y);
    cx += ctx.measureText(part).width;
  }
  return cx;
}

interface RepairRound {
  tactic: string;
  note: string;
  ok: boolean;
}

function sceneFormalize(f: Frame, lt: number) {
  const { ctx, k, isV, pad, top, bottom, cw, data } = f;
  drawSectionLabel(f, lt, "03", isV ? "FORMALIZE  ·  LEAN 4" : "FORMALIZE  ·  LEAN 4 + MATHLIB  ·  AUTO-REPAIR");

  const passed = data.leanAudit.passed;
  const codeX = pad;
  const codeY = top + 36 * k;
  const codeW = isV ? cw : cw * 0.6;
  const fontSize = isV ? 17 : 14.5;
  const lineH = (isV ? 31 : 25) * k;
  const maxLines = isV ? 14 : 12;
  const chromeH = 40 * k;

  setFont(f, "400", fontSize, FONT.mono);
  const charW = ctx.measureText("M").width;
  const gutter = 46 * k;
  const maxChars = Math.max(10, Math.floor((codeW - gutter - 24 * k) / charW));
  const raw = data.workspace.leanCode.split("\n").filter((l) => l.trim().length > 0);
  const codeLines = raw
    .slice(0, maxLines)
    .map((l) => (l.length > maxChars ? `${l.slice(0, maxChars - 1)}…` : l));
  const codeH = chromeH + codeLines.length * lineH + 28 * k;

  // Card enter
  const cin = EASE.out(win(lt, 60, 700));
  withAlpha(ctx, cin, () => {
    const y = codeY + (1 - cin) * 22 * k;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 40 * k;
    ctx.shadowOffsetY = 18 * k;
    roundRect(ctx, codeX, y, codeW, codeH, 12 * k);
    ctx.fillStyle = hexA(PALETTE.surface, 0.96);
    ctx.fill();
    ctx.restore();
    roundRect(ctx, codeX, y, codeW, codeH, 12 * k);
    ctx.strokeStyle = PALETTE.rule;
    ctx.lineWidth = 1 * k;
    ctx.stroke();

    // Window chrome
    [PALETTE.vermilion, PALETTE.brass, PALETTE.verdigris].forEach((c, i) => {
      ctx.fillStyle = hexA(c, 0.75);
      ctx.beginPath();
      ctx.arc(codeX + (20 + i * 16) * k, y + chromeH / 2, 4.5 * k, 0, Math.PI * 2);
      ctx.fill();
    });
    setFont(f, "500", 11.5, FONT.mono);
    ctx.fillStyle = PALETTE.paperMute;
    ctx.textBaseline = "middle";
    ctx.fillText(`${data.workspace.slug}.lean`, codeX + 80 * k, y + chromeH / 2);
    setFont(f, "600", 10, FONT.mono);
    ctx.fillStyle = PALETTE.iris;
    drawTracked(ctx, "MATHLIB", codeX + codeW - 16 * k, y + chromeH / 2, 1.6 * k, "right");
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = PALETTE.rule;
    ctx.fillRect(codeX, y + chromeH, codeW, 1 * k);

    // Typewriter
    const totalChars = codeLines.reduce((s, l) => s + l.length, 0);
    const typed = Math.floor(totalChars * win(lt, 280, 1500));
    let remaining = typed;
    let caretX = codeX + gutter;
    let caretY = y + chromeH + 20 * k + lineH * 0.7;
    setFont(f, "400", fontSize, FONT.mono);
    for (let i = 0; i < codeLines.length; i += 1) {
      const ly = y + chromeH + 20 * k + i * lineH + lineH * 0.7;
      const show = Math.min(codeLines[i].length, remaining);
      ctx.fillStyle = hexA(PALETTE.paperMute, show > 0 || i === 0 ? 0.8 : 0.3);
      ctx.textAlign = "right";
      ctx.fillText(String(i + 1), codeX + gutter - 16 * k, ly);
      ctx.textAlign = "left";
      if (show > 0) {
        caretX = drawLeanLine(ctx, codeLines[i], codeX + gutter, ly, show);
        caretY = ly;
      }
      remaining -= codeLines[i].length;
    }
    const blink = typed >= totalChars ? (Math.floor(lt / 380) % 2 === 0 ? 1 : 0) : 1;
    if (blink) {
      ctx.fillStyle = PALETTE.brass;
      ctx.fillRect(caretX + 1 * k, caretY - fontSize * k * 0.82, 2 * k, fontSize * k * 1.05);
    }

    // Typed-progress filament at the bottom of the card
    ctx.fillStyle = hexA(PALETTE.brass, 0.6);
    ctx.fillRect(codeX + 12 * k, y + codeH - 2 * k, (codeW - 24 * k) * (typed / Math.max(1, totalChars)), 1.5 * k);
  });

  // Auto-repair ticker
  const rounds: RepairRound[] = [
    { tactic: "omega", note: "nonlinear goal", ok: false },
    { tactic: "simp", note: "no progress", ok: false },
    { tactic: "decide", note: "not decidable", ok: false },
    { tactic: passed ? "ring" : "nlinarith", note: passed ? "goals closed" : "diagnostics remain", ok: passed },
  ];
  const tickX = isV ? pad : codeX + codeW + 36 * k;
  const tickW = isV ? cw * 0.56 : f.w - pad - tickX;
  const tickY = isV ? codeY + codeH + 46 * k : codeY + 4 * k;
  const rowH = (isV ? 44 : 42) * k;
  const rowAt = (i: number) => 1150 + i * 290;

  const hp = EASE.out(win(lt, 950, 500));
  withAlpha(ctx, hp, () => {
    setFont(f, "600", 11, FONT.mono);
    ctx.fillStyle = PALETTE.brass;
    drawTracked(ctx, "AUTO-REPAIR LOOP", tickX, tickY, 2 * k);
    ctx.fillStyle = PALETTE.rule;
    ctx.fillRect(tickX, tickY + 12 * k, tickW, 1 * k);
  });

  rounds.forEach((r, i) => {
    const at = rowAt(i);
    const ip = EASE.out(win(lt, at, 420));
    const resolveAt = at + 230;
    const done = lt >= resolveAt;
    const y = tickY + 18 * k + i * rowH;
    withAlpha(ctx, ip, () => {
      const x = tickX + (1 - ip) * 26 * k;
      const mid = y + rowH / 2;
      ctx.textBaseline = "middle";
      setFont(f, "600", 11, FONT.mono);
      ctx.fillStyle = PALETTE.paperMute;
      ctx.fillText(`R${i + 1}`, x, mid);
      setFont(f, "500", isV ? 15 : 14, FONT.mono);
      ctx.fillStyle = done && !r.ok ? PALETTE.paperDim : PALETTE.paper;
      ctx.fillText("by ", x + 32 * k, mid);
      ctx.fillStyle = done ? (r.ok ? PALETTE.verdigris : PALETTE.paperDim) : PALETTE.verdigris;
      const byW = ctx.measureText("by ").width;
      ctx.fillText(r.tactic, x + 32 * k + byW, mid);
      const tacW = ctx.measureText(r.tactic).width;
      if (!isV || tickW > 300 * k) {
        withAlpha(ctx, EASE.out(win(lt, resolveAt, 300)), () => {
          setFont(f, "400", isV ? 15 : 14, FONT.body);
          ctx.fillStyle = PALETTE.paperMute;
          ctx.font = `italic ${(isV ? 15 : 14) * k}px ${FONT.body}`;
          ctx.fillText(r.note, x + 32 * k + byW + tacW + 12 * k, mid + 1 * k);
        });
      }
      // status: spinner ring, then verdict
      const sx = tickX + tickW - 12 * k;
      if (!done) {
        const spin = win(lt, at, 230);
        ctx.save();
        ctx.translate(sx, mid);
        ctx.rotate(lt / 90);
        drawRing(ctx, 0, 0, 7 * k, 2 * k, 0.3 + 0.5 * spin, PALETTE.brass, hexA(PALETTE.paper, 0.1), false);
        ctx.restore();
      } else {
        const vp = EASE.back(win(lt, resolveAt, 380));
        drawBadge(f, r.ok ? "PASS" : "FAIL", sx + 12 * k, mid, r.ok ? PALETTE.verdigris : PALETTE.vermilion, {
          align: "right",
          scale: lerp(0.6, 1, vp),
          size: 9.5,
          filled: r.ok,
        });
      }
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = hexA(PALETTE.paper, 0.05);
      ctx.fillRect(tickX, y + rowH, tickW, 1 * k);
    });
  });

  // Verification seal stamp
  const sealAt = rowAt(rounds.length - 1) + 380;
  const sp = win(lt, sealAt, 620);
  if (sp > 0) {
    const sr = (isV ? 104 : 92) * k;
    const scx = isV ? pad + cw - sr - 6 * k : tickX + tickW / 2;
    const scy = isV
      ? tickY + 18 * k + (rounds.length * rowH) / 2
      : Math.min(bottom - sr - 14 * k, tickY + 18 * k + rounds.length * rowH + sr + 34 * k);
    drawSeal(f, scx, scy, sr, sp, lt - sealAt, passed, data.leanAudit.theorems.length);
  }
}

function drawSeal(
  f: Frame,
  cx: number,
  cy: number,
  r: number,
  p: number,
  since: number,
  passed: boolean,
  theoremCount: number
) {
  const { ctx, k } = f;
  const color = passed ? PALETTE.verdigris : PALETTE.vermilion;
  const s = lerp(1.9, 1, EASE.back(p));
  const alpha = EASE.out(clamp01(p * 1.8));
  const rot = lerp(-0.55, -0.12, EASE.out(p));

  // Shockwave rings
  for (let j = 0; j < 2; j += 1) {
    const q = win(since, 180 + j * 140, 800);
    if (q > 0 && q < 1) {
      ctx.strokeStyle = hexA(color, 0.5 * (1 - q));
      ctx.lineWidth = (2.5 - j) * k;
      ctx.beginPath();
      ctx.arc(cx, cy, r * (1 + 0.75 * EASE.out(q)), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  withAlpha(ctx, alpha, () => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(s, s);

    ctx.save();
    ctx.shadowColor = hexA(color, 0.55);
    ctx.shadowBlur = 30 * k;
    ctx.fillStyle = hexA(PALETTE.bg, 0.92);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const fill = ctx.createRadialGradient(0, -r * 0.3, r * 0.1, 0, 0, r);
    fill.addColorStop(0, hexA(color, 0.2));
    fill.addColorStop(1, hexA(color, 0.05));
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5 * k;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1 * k;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
    ctx.stroke();

    // Knurled tick band, slowly turning
    const turn = since * 0.0004;
    for (let i = 0; i < 60; i += 1) {
      const a = turn + (i / 60) * Math.PI * 2;
      const major = i % 5 === 0;
      ctx.strokeStyle = hexA(color, major ? 0.9 : 0.45);
      ctx.lineWidth = (major ? 1.5 : 1) * k;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * (major ? 0.83 : 0.86), Math.sin(a) * r * (major ? 0.83 : 0.86));
      ctx.lineTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94);
      ctx.stroke();
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${r * 0.12}px ${FONT.mono}`;
    ctx.fillStyle = color;
    drawTracked(ctx, passed ? "LEAN 4.37.1" : "LEAN GATE", 0, -r * 0.42, r * 0.02, "center");
    ctx.font = `italic 400 ${r * 0.4}px ${FONT.display}`;
    ctx.fillStyle = PALETTE.paper;
    ctx.textAlign = "center";
    ctx.fillText(passed ? "0 sorry" : "blocked", 0, r * 0.02);
    ctx.font = `600 ${r * 0.1}px ${FONT.mono}`;
    ctx.fillStyle = color;
    const sub = passed
      ? `✓ VERIFIED · ${theoremCount} THM`
      : "FIX DIAGNOSTICS";
    drawTracked(ctx, sub, 0, r * 0.42, r * 0.015, "center");
    // star pips
    [-1, 1].forEach((d) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(d * r * 0.66, r * 0.02, r * 0.025, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  });
}

/* ------------------------------------------------------------------ */
/* Scene 4: Intuition Mirror + closing lockup                          */
/* ------------------------------------------------------------------ */

function sceneMirror(f: Frame, lt: number) {
  const { ctx, k, isV, pad, top, bottom, cw, w, data } = f;
  drawSectionLabel(f, lt, "04", "INTUITION MIRROR");

  const lastStep = data.steps[data.steps.length - 1];
  const quote =
    lastStep?.mirrorAnalogy ||
    "Every hunch is tested in seconds, split until it is small, and sealed by Lean 4 so it never has to be trusted again.";

  // Giant brass quotation mark
  const qm = EASE.out(win(lt, 60, 700));
  withAlpha(ctx, qm * 0.9, () => {
    ctx.font = `italic 400 ${(isV ? 180 : 170) * k}px ${FONT.display}`;
    ctx.fillStyle = PALETTE.brass;
    ctx.fillText("“", pad - 8 * k, top + (isV ? 220 : 140) * k + (1 - qm) * 30 * k);
  });

  // Quote words, staggered rise
  const qSize = isV ? 40 : 40;
  const qW = isV ? cw : cw * 0.8;
  ctx.font = `italic 400 ${qSize * k}px ${FONT.display}`;
  const qLines = clampLines(ctx, wrapLines(ctx, quote, qW), isV ? 6 : 3, qW);
  const wordCount = qLines.reduce((s, l) => s + l.split(" ").length, 0);
  const stagger = Math.min(32, 820 / Math.max(1, wordCount));
  const qx = pad + (isV ? 0 : 70 * k);
  const qy = top + (isV ? 250 : 96) * k;
  const qLineH = qSize * 1.22 * k;
  let wi = 0;
  qLines.forEach((line, li) => {
    let x = qx;
    line.split(" ").forEach((word) => {
      const p = EASE.out(win(lt, 180 + wi * stagger, 560));
      const ww = ctx.measureText(`${word} `).width;
      withAlpha(ctx, p, () => {
        ctx.fillStyle = PALETTE.paper;
        ctx.fillText(word, x, qy + li * qLineH + (1 - p) * 16 * k);
      });
      x += ww;
      wi += 1;
    });
  });

  const attrY = qy + qLines.length * qLineH + 6 * k;
  const ap = EASE.out(win(lt, 700, 600));
  withAlpha(ctx, ap, () => {
    setFont(f, "500", 11, FONT.mono);
    ctx.fillStyle = PALETTE.paperMute;
    drawTracked(
      ctx,
      fitText(ctx, `— PLAIN-ENGLISH MIRROR  ·  ${data.workspace.title.toUpperCase()}`, qW),
      qx,
      attrY,
      1.6 * k
    );
  });

  // Closing lockup
  const lockTop = isV ? bottom - 300 * k : bottom - 132 * k;
  const rp = EASE.inOut(win(lt, 820, 700));
  ctx.fillStyle = PALETTE.rule;
  ctx.fillRect(pad, lockTop, cw * rp, 1 * k);
  ctx.fillStyle = PALETTE.brass;
  ctx.fillRect(pad, lockTop, 60 * k * rp, 1.5 * k);

  const lp = win(lt, 900, 900);
  const lockIn = EASE.out(lp);
  const passed = data.leanAudit.passed;
  withAlpha(ctx, lockIn, () => {
    const markR = (isV ? 30 : 26) * k;
    const wordSize = isV ? 52 : 46;
    if (isV) {
      const cx = w / 2;
      const my = lockTop + 70 * k + (1 - lockIn) * 16 * k;
      drawLogoMark(ctx, cx, my, markR, lp, 3 * k);
      setFont(f, "600", 11.5, FONT.mono);
      ctx.fillStyle = PALETTE.brass;
      drawTracked(ctx, "FLOWMATH", cx, my + 60 * k, 3 * k, "center");
      ctx.font = `italic 400 ${wordSize * k}px ${FONT.display}`;
      ctx.fillStyle = PALETTE.paper;
      ctx.textAlign = "center";
      ctx.fillText("ProofLoop Studio", cx, my + 112 * k);
      ctx.textAlign = "left";
    } else {
      const mx = pad + markR + 2 * k;
      const my = lockTop + 62 * k + (1 - lockIn) * 14 * k;
      drawLogoMark(ctx, mx, my, markR, lp, 2.6 * k);
      setFont(f, "600", 11, FONT.mono);
      ctx.fillStyle = PALETTE.brass;
      drawTracked(ctx, "FLOWMATH", mx + markR + 22 * k, my - 22 * k, 3 * k);
      ctx.font = `italic 400 ${wordSize * k}px ${FONT.display}`;
      ctx.fillStyle = PALETTE.paper;
      ctx.fillText("ProofLoop Studio", mx + markR + 20 * k, my + 22 * k);
    }
  });

  // Partner pills
  const partners = ["Convex", "Mastra", "Daytona"];
  setFont(f, "500", 13, FONT.mono);
  const pillPad = 14 * k;
  const pillH = 32 * k;
  const plus = 22 * k;
  const pillWs = partners.map((p) => ctx.measureText(p).width + pillPad * 2);
  const rowW = pillWs.reduce((s, v) => s + v, 0) + plus * (partners.length - 1);
  const rowX = isV ? w / 2 - rowW / 2 : w - pad - rowW;
  const rowY = isV ? lockTop + 222 * k : lockTop + 50 * k;
  let px = rowX;
  partners.forEach((p, i) => {
    const pp = EASE.out(win(lt, 1150 + i * 120, 600));
    const pw = pillWs[i];
    withAlpha(ctx, pp, () => {
      const yy = rowY + (1 - pp) * 12 * k;
      roundRect(ctx, px, yy - pillH / 2, pw, pillH, pillH / 2);
      ctx.fillStyle = hexA(PALETTE.surface, 0.9);
      ctx.fill();
      ctx.strokeStyle = hexA(PALETTE.paper, 0.18);
      ctx.lineWidth = 1 * k;
      ctx.stroke();
      setFont(f, "500", 13, FONT.mono);
      ctx.fillStyle = PALETTE.paper;
      ctx.textBaseline = "middle";
      ctx.fillText(p, px + pillPad, yy + 0.5 * k);
      if (i < partners.length - 1) {
        ctx.fillStyle = PALETTE.brass;
        ctx.textAlign = "center";
        ctx.fillText("+", px + pw + plus / 2, yy + 0.5 * k);
        ctx.textAlign = "left";
      }
      ctx.textBaseline = "alphabetic";
    });
    px += pw + plus;
  });

  const vp = EASE.out(win(lt, 1450, 500));
  withAlpha(ctx, vp, () => {
    setFont(f, "600", 11, FONT.mono);
    ctx.fillStyle = passed ? PALETTE.iris : PALETTE.vermilion;
    const line = passed ? "LEAN 4.37.1  ·  MATHLIB  ·  0 SORRY" : "LEAN 4 GATE  ·  AWAITING REPAIR";
    drawTracked(ctx, line, isV ? w / 2 : w - pad, rowY + 40 * k, 2 * k, isV ? "center" : "right");
  });
}

/* ------------------------------------------------------------------ */
/* Entry point                                                         */
/* ------------------------------------------------------------------ */

export function renderProofReelFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  tMs: number,
  data: ReelSceneData
) {
  const isV = height > width;
  const k = isV ? width / 720 : width / 1280;
  const pad = (isV ? 52 : 56) * k;
  const t = Math.max(0, Math.min(REEL_DURATION_MS, tMs));
  const f: Frame = {
    ctx,
    w: width,
    h: height,
    k,
    isV,
    pad,
    top: pad + 74 * k,
    bottom: height - pad - 48 * k,
    cw: width - pad * 2,
    t,
    data,
  };

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.lineCap = "butt";
  ctx.setLineDash([]);

  drawBackdrop(f);

  let sceneIdx = SCENES.length - 1;
  for (let i = 0; i < SCENES.length; i += 1) {
    if (t < SCENES[i].end) {
      sceneIdx = i;
      break;
    }
  }
  const s = SCENES[sceneIdx];
  const last = sceneIdx === SCENES.length - 1;
  const enter = sceneIdx === 0 ? 1 : EASE.out(win(t, s.start, 520));
  const exit = last ? 0 : EASE.in(win(t, s.end - 300, 300));
  const lt = t - s.start;

  ctx.save();
  ctx.globalAlpha = enter * (1 - exit);
  ctx.translate(0, (1 - enter) * 22 * k - exit * 14 * k);
  if (sceneIdx === 0) sceneThesis(f, lt);
  else if (sceneIdx === 1) sceneFalsify(f, lt);
  else if (sceneIdx === 2) sceneFormalize(f, lt);
  else sceneMirror(f, lt);
  ctx.restore();

  drawChrome(f, sceneIdx);
  ctx.restore();
}
