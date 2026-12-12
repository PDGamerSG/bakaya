"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { cn } from "cn";

const MAX_SECONDS = 30;
const BARS = 28;

type MicError = "denied" | "no-mic" | "unsupported" | "failed";

const MIC_MESSAGE: Record<MicError, string> = {
  denied: "The browser blocked the microphone. Allow it in the address bar's site settings, or type the sale instead.",
  "no-mic": "No microphone was found on this device. Plug one in, or type the sale instead.",
  unsupported: "This browser cannot record audio here. Type the sale instead.",
  failed: "The recording could not start. Try again, or type the sale instead.",
};

function pickMime() {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"]) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return undefined;
}

/**
 * Records a voice note with MediaRecorder. Shows a live level meter and a timer,
 * stops itself at 30 seconds, and hands back the audio blob.
 */
export function Recorder({
  onRecorded,
  onUseTyping,
  busy,
}: {
  onRecorded: (audio: Blob) => void;
  onUseTyping: () => void;
  busy?: boolean;
}) {
  const [state, setState] = useState<"idle" | "requesting" | "recording">("idle");
  const [error, setError] = useState<MicError | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const raf = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const bars = useRef<HTMLDivElement>(null);
  const started = useRef(0);

  const cleanup = useCallback(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    if (timer.current) clearInterval(timer.current);
    raf.current = null;
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    audioCtx.current?.close().catch(() => {});
    audioCtx.current = null;
    bars.current?.querySelectorAll<HTMLElement>("[data-bar]").forEach((b) => (b.style.transform = "scaleY(0.08)"));
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const stop = useCallback(() => {
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
  }, []);

  const start = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("unsupported");
      return;
    }
    setState("requesting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      stream.current = s;
      const mime = pickMime();
      const rec = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        cleanup();
        setState("idle");
        const blob = new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" });
        if (blob.size > 0) onRecorded(blob);
      };
      recorder.current = rec;

      // Live level meter from an analyser node. Writes styles directly to avoid re-rendering each frame.
      const ctx = new AudioContext();
      audioCtx.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      ctx.createMediaStreamSource(s).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const els = Array.from(bars.current?.querySelectorAll<HTMLElement>("[data-bar]") ?? []);
      const draw = () => {
        analyser.getByteFrequencyData(data);
        els.forEach((el, i) => {
          const v = data[Math.min(data.length - 1, 2 + i)] / 255;
          el.style.transform = `scaleY(${Math.max(0.08, v)})`;
        });
        raf.current = requestAnimationFrame(draw);
      };
      draw();

      rec.start(250);
      started.current = Date.now();
      setElapsed(0);
      setState("recording");
      timer.current = setInterval(() => {
        const secs = (Date.now() - started.current) / 1000;
        setElapsed(secs);
        if (secs >= MAX_SECONDS) stop();
      }, 100);
    } catch (e) {
      cleanup();
      setState("idle");
      const name = (e as DOMException)?.name;
      setError(
        name === "NotAllowedError" || name === "SecurityError"
          ? "denied"
          : name === "NotFoundError" || name === "OverconstrainedError"
            ? "no-mic"
            : "failed",
      );
    }
  };

  const recording = state === "recording";
  const left = Math.max(0, MAX_SECONDS - elapsed);

  return (
    <div className="flex flex-col items-center gap-5 py-4 text-center">
      <button
        type="button"
        onClick={recording ? stop : start}
        disabled={busy || state === "requesting"}
        aria-label={recording ? "Stop recording" : "Start recording"}
        className={cn(
          "relative flex size-24 items-center justify-center rounded-full text-[#fbf6f2] shadow-[inset_0_-3px_0_rgb(0_0_0/0.2),0_18px_36px_-18px_rgb(155_28_31/0.8)] transition-[background-color,transform] active:scale-[0.96] disabled:opacity-60",
          recording ? "bg-ink" : "bg-khata hover:bg-khata-deep",
        )}
      >
        {recording && (
          <span aria-hidden className="absolute inset-0 rounded-full border-2 border-khata motion-safe:animate-ping" />
        )}
        {recording ? <Square className="size-7 fill-current" /> : <Mic className="size-9" />}
      </button>

      <div ref={bars} aria-hidden className="flex h-10 items-center gap-[3px]">
        {Array.from({ length: BARS }, (_, i) => (
          <span
            key={i}
            data-bar
            className={cn("h-full w-[3px] origin-center rounded-full transition-transform duration-75", recording ? "bg-khata" : "bg-ink/15")}
            style={{ transform: "scaleY(0.08)" }}
          />
        ))}
      </div>

      <p className="min-h-[3rem] text-[14px] leading-[1.6] text-ink-soft" aria-live="polite">
        {state === "requesting" && "Waiting for microphone permission…"}
        {recording && (
          <>
            <span className="font-medium text-ink figures">0:{String(Math.floor(elapsed)).padStart(2, "0")}</span>
            {" · "}
            <span className="figures">{Math.ceil(left)} s left</span>. Tap the button when you are done.
          </>
        )}
        {state === "idle" && !busy && (
          <>
            Tap and say who bought, what, how many, at what rate, and when they will pay.
            <br />
            Up to 30 seconds.
          </>
        )}
        {state === "idle" && busy && "Reading your voice note…"}
      </p>

      {error && (
        <div role="alert" className="w-full max-w-[30rem] rounded-md border-l-2 border-khata bg-khata/[0.06] px-4 py-3 text-left text-[14px] leading-[1.55] text-ink">
          <p>{MIC_MESSAGE[error]}</p>
          <button type="button" onClick={onUseTyping} className="mt-2 font-medium text-khata underline underline-offset-4">
            Type the sale instead
          </button>
        </div>
      )}
    </div>
  );
}
