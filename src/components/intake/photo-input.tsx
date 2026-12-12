"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ImageUp } from "lucide-react";
import { cn } from "cn";
import { FieldLabel } from "./field";

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_BYTES = 5 * 1024 * 1024;

/** Pick or take a photo of a handwritten bill or delivery challan. */
export function PhotoInput({ onSubmit, busy }: { onSubmit: (image: File, note: string) => void; busy?: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const noteId = useId();

  const previewRef = useRef<string | null>(null);

  // Revoke the last preview URL when the component goes away.
  useEffect(() => () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
  }, []);

  const pick = (f: File | undefined) => {
    setError(null);
    if (!f) return;
    if (!TYPES.includes(f.type)) return setError("Use a JPEG, PNG, WebP or GIF photo.");
    if (f.size > MAX_BYTES) return setError("That photo is over 5 MB. Take it again at a lower resolution.");
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = URL.createObjectURL(f);
    setPreview(previewRef.current);
    setFile(f);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 py-2 sm:grid-cols-[220px_minmax(0,1fr)]">
      <label
        htmlFor={inputId}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "relative flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-dashed border-ink/20 bg-paper text-center text-[13px] text-ink-soft transition-colors hover:border-carbon hover:text-ink",
          "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-carbon",
        )}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- local blob preview
          <img src={preview} alt="Photo of the bill" className="absolute inset-0 size-full object-cover" />
        ) : (
          <>
            <ImageUp className="size-6" aria-hidden />
            <span className="px-4">Take or choose a photo of the bill</span>
          </>
        )}
        <input
          id={inputId}
          type="file"
          accept={TYPES.join(",")}
          capture="environment"
          className="sr-only"
          onChange={(e) => pick(e.target.files?.[0])}
        />
      </label>

      <div className="flex flex-col gap-4">
        <p className="text-[14px] leading-[1.6] text-ink-soft">
          A handwritten bill, a challan or a page from your bill book. Bakaya reads the buyer, items, rates and dates
          from it. You check everything before it is sent.
        </p>
        <div>
          <FieldLabel htmlFor={noteId}>Anything the photo does not show (optional)</FieldLabel>
          <textarea
            id={noteId}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="For example: payment agreed in 30 days"
            className="mt-1 w-full resize-none rounded-xl border border-border bg-surface px-3 py-2 text-[14px] text-ink outline-none focus:border-carbon focus-visible:outline-none"
          />
        </div>
        {error && (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        )}
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={!file || busy}
            onClick={() => file && onSubmit(file, note)}
            className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-[14px] font-medium text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97] disabled:opacity-50"
          >
            {busy ? "Reading the bill…" : "Read this bill"}
          </button>
          {file && !busy && (
            <span className="truncate text-[13px] text-ink-soft">
              {file.name} · {(file.size / 1024).toFixed(0)} KB
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
