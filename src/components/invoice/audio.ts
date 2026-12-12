"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type AudioOut = { audioBase64: string; mime: string; provider?: string } | null;

let current: HTMLAudioElement | null = null;

/** Play base64 audio from the API. Stops anything already playing. Resolves when playback ends. */
export function playAudio(a: AudioOut): Promise<void> {
  if (!a?.audioBase64) return Promise.resolve();
  current?.pause();
  const el = new Audio(`data:${a.mime};base64,${a.audioBase64}`);
  current = el;
  return new Promise((resolve) => {
    el.onended = () => resolve();
    el.onerror = () => resolve();
    el.play().catch(() => resolve());
  });
}

export function stopAudio() {
  current?.pause();
  current = null;
}

/** MediaRecorder wrapper. Caps clips at 25 s (the API takes up to 30 s). */
export function useRecorder() {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const resolver = useRef<((b: Blob | null) => void) | null>(null);
  const last = useRef<Blob | null>(null);

  const cleanup = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    rec.current?.stream.getTracks().forEach((t) => t.stop());
    rec.current = null;
    setRecording(false);
  };

  useEffect(() => () => cleanup(), []);

  const start = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mr = new MediaRecorder(stream);
    chunks.current = [];
    last.current = null;
    mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    mr.onstop = () => {
      const blob = chunks.current.length ? new Blob(chunks.current, { type: mr.mimeType || "audio/webm" }) : null;
      cleanup();
      if (resolver.current) {
        resolver.current(blob);
        resolver.current = null;
      } else {
        last.current = blob; // stopped by the 25 s cap; hand it over on the next stop()
      }
    };
    rec.current = mr;
    mr.start();
    setSeconds(0);
    setRecording(true);
    timer.current = setInterval(() => {
      setSeconds((s) => {
        if (s + 1 >= 25 && rec.current?.state === "recording") rec.current.stop();
        return s + 1;
      });
    }, 1000);
  }, []);

  /** Stop and get the clip. */
  const stop = useCallback(
    () =>
      new Promise<Blob | null>((resolve) => {
        if (!rec.current || rec.current.state !== "recording") {
          const b = last.current;
          last.current = null;
          return resolve(b);
        }
        resolver.current = resolve;
        rec.current.stop();
      }),
    [],
  );

  return { recording, seconds, start, stop };
}
