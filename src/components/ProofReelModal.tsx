import { useEffect, useRef, useState } from "react";
import { Download, Film, Pause, Play, RotateCcw, X } from "lucide-react";
import {
  REEL_DURATION_MS,
  renderProofReelFrame,
  type ReelAspect,
  type ReelSceneData,
} from "../lib/reelRenderer";

interface ProofReelModalProps {
  open: boolean;
  onClose: () => void;
  data: ReelSceneData;
}

export function ProofReelModal({ open, onClose, data }: ProofReelModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [aspect, setAspect] = useState<ReelAspect>("9:16");
  const [playing, setPlaying] = useState(true);
  const [tMs, setTMs] = useState(0);
  const [recording, setRecording] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const width = aspect === "9:16" ? 720 : 1280;
  const height = aspect === "9:16" ? 1280 : 720;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !recording) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, recording, onClose]);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    renderProofReelFrame(ctx, width, height, tMs, data);
  }, [open, width, height, tMs, data]);

  useEffect(() => {
    if (!open || !playing || recording) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      setTMs((prev) => (prev + dt) % REEL_DURATION_MS);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, playing, recording]);

  if (!open) return null;

  const handleExportVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (typeof MediaRecorder === "undefined" || !canvas.captureStream) {
      setStatusMsg("MediaRecorder not supported in this browser.");
      return;
    }

    setRecording(true);
    setPlaying(false);
    setStatusMsg("Recording 12s Proof Reel...");

    try {
      const stream = canvas.captureStream(30);
      const candidates = [
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm",
        "video/mp4",
      ];
      const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m));
      const recorder = new MediaRecorder(
        stream,
        mimeType
          ? { mimeType, videoBitsPerSecond: 4_500_000 }
          : { videoBitsPerSecond: 4_500_000 }
      );
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const resolvedType = mimeType ?? recorder.mimeType ?? "video/webm";
      const ext = resolvedType.includes("mp4") ? "mp4" : "webm";

      const done = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: resolvedType }));
      });

      recorder.start();
      const started = performance.now();

      await new Promise<void>((resolve) => {
        const step = (now: number) => {
          const elapsed = now - started;
          const clamped = Math.min(REEL_DURATION_MS, elapsed);
          setTMs(clamped);
          renderProofReelFrame(ctx, width, height, clamped, data);
          if (elapsed < REEL_DURATION_MS) {
            requestAnimationFrame(step);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(step);
      });

      recorder.stop();
      const blob = await done;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `flowmath-${data.workspace.slug}-${aspect.replace(":", "x")}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatusMsg(`Proof Reel downloaded (.${ext})!`);
    } catch (err) {
      setStatusMsg(
        `Export failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setRecording(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!recording) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-sm border border-rule-strong bg-ink-925 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-rule px-5 py-3">
          <div className="flex items-center gap-2.5">
            <Film className="h-4 w-4 text-brass" strokeWidth={1.6} />
            <div>
              <h2 className="font-display text-[20px] leading-none text-paper">
                FlowMath Proof Reel Exporter
              </h2>
              <p className="mt-1 font-mono text-[10px] text-paper-mute">
                Render your active Lean 4 proof loop into a shareable 12s animated video
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-sm border border-rule bg-ink-950 p-0.5 font-mono text-[11px]">
              {(["9:16", "16:9"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={recording}
                  onClick={() => setAspect(mode)}
                  className={`rounded-sm px-2.5 py-1 transition ${
                    aspect === mode
                      ? "bg-brass text-ink-950 font-semibold"
                      : "text-paper-mute hover:text-paper"
                  }`}
                >
                  {mode === "9:16" ? "9:16 Reel" : "16:9 Demo"}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={recording}
              onClick={onClose}
              className="rounded-sm p-1.5 text-paper-mute hover:bg-ink-800 hover:text-paper disabled:opacity-40"
              aria-label="Close reel modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Canvas Preview */}
        <div className="flex flex-1 items-center justify-center overflow-hidden bg-ink-950 p-5">
          <canvas
            ref={canvasRef}
            width={width}
            height={height}
            className={`rounded-sm border border-rule shadow-2xl ${
              aspect === "9:16" ? "max-h-[58vh] w-auto" : "max-h-[54vh] w-auto max-w-full"
            }`}
          />
        </div>

        {/* Scrubber + Export Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule bg-ink-900 px-5 py-3">
          <div className="flex flex-1 items-center gap-2.5">
            <button
              type="button"
              disabled={recording}
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-rule-strong text-paper-dim hover:border-brass hover:text-paper disabled:opacity-40"
              aria-label={playing ? "Pause preview" : "Play preview"}
            >
              {playing ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
            </button>

            <button
              type="button"
              disabled={recording}
              onClick={() => setTMs(0)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-rule-strong text-paper-dim hover:border-brass hover:text-paper disabled:opacity-40"
              aria-label="Restart preview"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <input
              type="range"
              min={0}
              max={REEL_DURATION_MS}
              step={50}
              disabled={recording}
              value={Math.round(tMs)}
              onChange={(e) => {
                setPlaying(false);
                setTMs(Number(e.target.value));
              }}
              className="flex-1 accent-brass"
            />
            <span className="w-20 text-right font-mono text-[11px] text-paper-mute">
              {(tMs / 1000).toFixed(1)}s / 12.0s
            </span>
          </div>

          <div className="flex items-center gap-3">
            {statusMsg && (
              <span className="font-mono text-[11px] text-verdigris">
                {statusMsg}
              </span>
            )}
            <button
              type="button"
              disabled={recording}
              onClick={() => void handleExportVideo()}
              className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-brass px-3.5 text-xs font-semibold text-ink-950 transition hover:bg-brass-bright disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {recording ? "Recording..." : "Download .webm"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
