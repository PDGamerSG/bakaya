"use client";

import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { Stamp } from "@/components/brand/stamp";
import { api, fmtDate, fmtDateTime, inr } from "@/lib/client";

type Line = {
  invoice: string;
  invoice_date: string;
  due_date: string;
  amount: number;
  days_overdue: number;
  statutory_interest: number;
};

type Statement = {
  supplier: string;
  supplier_gstin: string | null;
  buyer: string;
  as_of: string;
  balance: number;
  lines: Line[];
  confirmed_at: string | null;
  confirmed_by: string | null;
  disputed_note: string | null;
};

export function StatementView({ token }: { token: string }) {
  const [st, setSt] = useState<Statement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Statement>(`/api/statement/${token}`)
      .then(setSt)
      .catch((e: Error & { status?: number }) =>
        setError(e.status === 404 ? "This statement link is not valid. Ask the supplier to send it again." : e.message),
      );
  }, [token]);

  if (error) {
    return (
      <Shell>
        <div className="py-20 text-center">
          <h1 className="text-[28px] font-medium tracking-[-0.04em] text-ink">Statement not found</h1>
          <p className="mx-auto mt-3 max-w-[24rem] text-[15px] leading-[1.6] text-ink-soft">{error}</p>
        </div>
      </Shell>
    );
  }
  if (!st) {
    return (
      <Shell>
        <div className="space-y-4 py-10" aria-busy="true" aria-label="Loading statement">
          <div className="h-8 w-2/3 animate-pulse rounded-full bg-paper-2" />
          <div className="h-48 animate-pulse rounded-2xl bg-paper-2" />
        </div>
      </Shell>
    );
  }

  const interest = st.lines.reduce((s, l) => s + (l.statutory_interest || 0), 0);
  const answered = !!(st.confirmed_at || st.disputed_note);

  return (
    <Shell>
      <p className="text-[14px] text-ink-soft">
        Statement of account from <span className="text-ink">{st.supplier}</span>
        {st.supplier_gstin ? ` · GSTIN ${st.supplier_gstin}` : ""}
      </p>
      <h1 className="mt-3 text-[28px] leading-[1.15] font-medium tracking-[-0.04em] text-ink md:text-[34px]">
        {st.buyer} owes {inr(st.balance)} as of {fmtDate(st.as_of)}.
      </h1>
      <p className="mt-4 max-w-[34rem] text-[15px] leading-[1.6] text-ink-soft">
        Please check the invoices below and confirm the balance, or tell {st.supplier} what you disagree with. Your
        answer is recorded with your name and the time.
      </p>

      <div className="mt-8 overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full min-w-[560px] text-left text-[14px]">
          <thead>
            <tr className="border-b border-border text-[12px] text-ink-soft">
              <th className="px-4 py-3 font-normal">Invoice</th>
              <th className="px-4 py-3 font-normal">Dated</th>
              <th className="px-4 py-3 font-normal">Due</th>
              <th className="px-4 py-3 text-right font-normal">Days late</th>
              <th className="px-4 py-3 text-right font-normal">Amount</th>
              <th className="px-4 py-3 text-right font-normal">Interest (s.16)</th>
            </tr>
          </thead>
          <tbody className="figures">
            {st.lines.map((l) => (
              <tr key={l.invoice} className="border-b border-border last:border-0">
                <td className="px-4 py-3 font-mono text-[13px] text-ink">{l.invoice}</td>
                <td className="px-4 py-3 text-ink-soft">{fmtDate(l.invoice_date)}</td>
                <td className="px-4 py-3 text-ink-soft">{fmtDate(l.due_date)}</td>
                <td className={`px-4 py-3 text-right ${l.days_overdue > 0 ? "text-danger" : "text-ink-soft"}`}>
                  {l.days_overdue > 0 ? l.days_overdue : "–"}
                </td>
                <td className="px-4 py-3 text-right text-ink">{inr(l.amount)}</td>
                <td className="px-4 py-3 text-right text-ink">{inr(l.statutory_interest, 2)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="figures">
            <tr className="border-t border-border bg-paper/60">
              <td colSpan={4} className="px-4 py-3 text-[13px] text-ink-soft">
                Balance (interest shown separately, as the law allows)
              </td>
              <td className="px-4 py-3 text-right text-[15px] font-medium text-ink">{inr(st.balance)}</td>
              <td className="px-4 py-3 text-right text-[15px] font-medium text-danger">{inr(interest, 2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {answered ? <Answered st={st} /> : <RespondForm token={token} supplier={st.supplier} onDone={setSt} />}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <main className="mx-auto w-full max-w-[52rem] flex-1 px-4 pt-8 pb-16 sm:px-5 sm:pt-16">{children}</main>
      <footer className="pb-8 text-center text-[12px] text-ink-soft/80">
        Balance confirmation by <span className="font-semibold tracking-[-0.03em] text-ink-soft">bakaya</span>, for the supplier
        named above.
      </footer>
    </div>
  );
}

function Answered({ st }: { st: Statement }) {
  const disputed = !!st.disputed_note;
  return (
    <section className="mt-6 flex flex-col items-start gap-4 rounded-2xl border border-border bg-surface p-5 md:p-6" role="status">
      <Stamp tone={disputed ? "waiting" : "paid"} slam className="px-3 py-1 text-[14px]">
        {disputed ? "Disputed" : "Balance confirmed"}
      </Stamp>
      <p className="text-[15px] leading-[1.6] text-ink">
        {disputed
          ? `${st.confirmed_by ?? "The buyer"} disputed this statement.`
          : `${st.confirmed_by ?? "The buyer"} confirmed this balance${st.confirmed_at ? ` on ${fmtDateTime(st.confirmed_at)}` : ""}.`}
      </p>
      {disputed && (
        <blockquote className="max-w-[36rem] rounded-xl border border-border bg-paper px-4 py-3 text-[14px] leading-[1.6] text-ink-soft">
          {st.disputed_note}
        </blockquote>
      )}
    </section>
  );
}

function RespondForm({
  token,
  supplier,
  onDone,
}: {
  token: string;
  supplier: string;
  onDone: (s: Statement) => void;
}) {
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"confirm" | "dispute">("confirm");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const nameId = useId();
  const noteId = useId();

  const valid = name.trim().length >= 2 && (mode === "confirm" || note.trim().length > 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    try {
      const r = await api<Statement>(`/api/statement/${token}`, {
        body: { action: mode, name: name.trim(), note: mode === "dispute" ? note.trim() : null },
      });
      onDone(r);
      toast.success(mode === "confirm" ? "Balance confirmed." : "Dispute sent.");
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (status === 409) {
        toast.message("This statement already has a response.");
        api<Statement>(`/api/statement/${token}`).then(onDone).catch(() => {});
      } else {
        toast.error((err as Error).message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6 max-w-[34rem] rounded-2xl border border-border bg-surface p-5 md:p-6">
      <h2 className="text-[15px] font-medium text-ink">Your answer</h2>
      <fieldset className="mt-5">
        <legend className="sr-only">Confirm or dispute</legend>
        <div className="inline-flex max-w-full rounded-full border border-border bg-paper p-0.5">
          {(["confirm", "dispute"] as const).map((m) => (
            <label
              key={m}
              className={`cursor-pointer rounded-full px-4 py-1.5 text-[14px] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-carbon ${
                mode === m ? "bg-ink text-white" : "text-ink-soft hover:text-ink"
              }`}
            >
              <input
                type="radio"
                name="mode"
                value={m}
                checked={mode === m}
                onChange={() => setMode(m)}
                className="sr-only"
              />
              {m === "confirm" ? "The balance is correct" : "I disagree"}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-6">
        <label htmlFor={nameId} className="text-[13px] text-ink-soft">
          Your name and role
        </label>
        <input
          id={nameId}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Full name, role (for example: accounts head)"
          autoComplete="name"
          className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-[14px] text-ink outline-none focus:border-carbon"
        />
      </div>

      {mode === "dispute" && (
        <div className="mt-6">
          <label htmlFor={noteId} className="text-[13px] text-ink-soft">
            What is wrong with the statement?
          </label>
          <textarea
            id={noteId}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="For example: invoice UHW/26-27/052 was paid by NEFT on 20 Nov."
            className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-[14px] leading-[1.6] text-ink outline-none focus:border-carbon"
          />
        </div>
      )}

      <button
        type="submit"
        disabled={!valid || busy}
        className="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-6 text-[15px] font-medium text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.98] disabled:opacity-50"
      >
        {busy ? "Sending…" : mode === "confirm" ? "Confirm balance" : "Send dispute"}
      </button>
      <p className="mt-3 text-[13px] text-ink-soft">{supplier} sees your answer. You can answer once.</p>
    </form>
  );
}
