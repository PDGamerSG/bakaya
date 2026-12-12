"use client";

import { useRef, useState } from "react";
import { Check, ScanLine, X } from "lucide-react";
import { api } from "@/lib/client";
import type { EinvoiceResult } from "@/lib/einvoice";
import { ActionButton, Section } from "./section";
import type { InvoiceDetail } from "./types";

type QrDetector = new (options: { formats: string[] }) => {
  detect(image: ImageBitmap): Promise<{ rawValue: string }[]>;
};

export function EinvoicePanel({ invoice, onSaved }: { invoice: InvoiceDetail["invoice"]; onSaved: () => Promise<void> }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"scan" | "check" | null>(null);
  const [result, setResult] = useState<EinvoiceResult | null>(null);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const Detector = typeof window !== "undefined" && "BarcodeDetector" in window ? window.BarcodeDetector as QrDetector : null;

  function edit(value: string) {
    setText(value);
    setResult(null);
    setError("");
  }

  async function scan(file: File) {
    if (!Detector) return;
    setBusy("scan");
    edit("");
    try {
      const image = await createImageBitmap(file);
      try {
        const codes = await new Detector({ formats: ["qr_code"] }).detect(image);
        if (codes.length === 1) setText(codes[0].rawValue);
        else setError("Choose an image with one QR code, or paste the QR text.");
      } finally {
        image.close();
      }
    } catch {
      setError("Couldn’t read this image. Try another image or paste the QR text.");
    } finally {
      setBusy(null);
    }
  }

  async function check() {
    setBusy("check");
    setResult(null);
    setError("");
    try {
      const response = await api<EinvoiceResult>(`/api/invoices/${invoice.id}/einvoice`, { body: { qr_text: text.trim() } });
      setResult(response);
      if (response.saved) {
        setText("");
        await onSaved();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Section title="E-invoice (IRN)" note="Check the QR details against this invoice. A match saves the IRN. If an IRP key is configured, the signature must also pass.">
      {invoice.irn && (
        <div className="mb-4 rounded-md bg-paper-2 px-3 py-2.5">
          <p className="text-[13px] text-ink-soft">Saved IRN{invoice.irn_date && ` · ${invoice.irn_date}`}</p>
          <p className="mt-1 break-all font-mono text-[13px] text-ink">{invoice.irn}</p>
        </div>
      )}
      <textarea
        aria-label="E-invoice QR text"
        placeholder="Paste the signed QR text"
        rows={3}
        spellCheck={false}
        disabled={!!busy}
        value={text}
        onChange={(e) => edit(e.target.value)}
        className="block w-full rounded-md border border-input bg-[#fbfcf7] px-3 py-2 font-mono text-[13px] text-ink outline-none focus-visible:border-carbon focus-visible:ring-2 focus-visible:ring-carbon/20"
      />
      <div className="mt-2 flex gap-2">
        <ActionButton onClick={check} disabled={!text.trim() || !!busy} busy={busy === "check"}>
          {busy === "check" ? "Checking…" : "Check"}
        </ActionButton>
        {Detector && (
          <>
            <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void scan(file);
            }} />
            <ActionButton tone="ghost" onClick={() => fileInput.current?.click()} disabled={!!busy} busy={busy === "scan"}>
              <ScanLine aria-hidden /> {busy === "scan" ? "Scanning…" : "Scan QR"}
            </ActionButton>
          </>
        )}
      </div>
      <div aria-live="polite">
        {error && <p className="mt-3 text-[14px] text-khata">{error}</p>}
        {result && (
          <div className="mt-4 text-[14px]">
            <p className="font-medium text-ink">{result.saved ? "IRN saved." : "IRN not saved."} Signature {result.signature}.</p>
            <ul className="mt-2 divide-y divide-ink/8">
              {result.checks.map(({ check, pass, detail }) => {
                const Mark = pass ? Check : X;
                return (
                  <li key={check} className="flex items-start gap-2 py-2">
                    <Mark aria-hidden className={`mt-0.5 size-4 shrink-0 ${pass ? "text-stamp" : "text-khata"}`} />
                    <span className="min-w-0 break-words text-ink">
                      <span className="sr-only">{pass ? "Passed" : "Failed"} </span>
                      {check} <span className="text-[13px] text-ink-soft">· {detail}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </Section>
  );
}
