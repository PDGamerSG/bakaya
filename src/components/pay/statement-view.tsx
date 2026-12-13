"use client";

import { useId, useState } from "react";
import { toast } from "sonner";
import { Stamp } from "@/components/brand/stamp";
import { api, inr } from "@/lib/client";
import type { publicStatement } from "@/lib/statements";
import { useBuyerText } from "./buyer-frame";

type Statement = Awaited<ReturnType<typeof publicStatement>>;

export function StatementView({ token, data }: { token: string; data: Statement }) {
  const { text, date } = useBuyerText();
  const [response, setResponse] = useState<Statement | null>(null);
  const st = response ?? data;
  const answered = !!(st.confirmed_at || st.disputed_note);

  return (
    <>
      <p className="text-sm text-ink-soft">
        {text("statement")} · <span className="text-ink">{st.supplier}</span>
        {st.supplier_gstin && ` · GSTIN ${st.supplier_gstin}`}
      </p>
      <p className="mt-3 text-sm text-ink-soft">{st.buyer} · {text("asOf", { date: date(st.as_of) })}</p>
      <h1 className="mt-2 text-[28px] leading-tight font-medium text-ink md:text-[34px]">
        {text("principal")} · {inr(st.balance)}
      </h1>
      {!answered && <p className="mt-4 max-w-[34rem] text-[15px] leading-[1.6] text-ink-soft">{text("review")}</p>}

      <div tabIndex={0} className="mt-8 overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full min-w-[560px] text-left text-[14px]">
          <thead>
            <tr className="border-b border-border text-[12px] text-ink-soft">
              <th className="px-4 py-3 font-normal">{text("invoice")}</th>
              <th className="px-4 py-3 font-normal">{text("date")}</th>
              <th className="px-4 py-3 font-normal">{text("due")}</th>
              <th className="px-4 py-3 text-right font-normal">{text("late")}</th>
              <th className="px-4 py-3 text-right font-normal">{text("principal")}</th>
              <th className="px-4 py-3 text-right font-normal">{text("interest")}</th>
            </tr>
          </thead>
          <tbody className="figures">
            {st.lines.map((l) => (
              <tr key={l.invoice} className="border-b border-border last:border-0">
                <td className="px-4 py-3 font-mono text-[13px] text-ink">{l.invoice}</td>
                <td className="px-4 py-3 text-ink-soft">{date(l.invoice_date)}</td>
                <td className="px-4 py-3 text-ink-soft">{date(l.due_date)}</td>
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
                {text("principal")} · {text("interest")}
              </td>
              <td className="px-4 py-3 text-right text-[15px] font-medium text-ink">{inr(st.balance)}</td>
              <td className="px-4 py-3 text-right text-[15px] font-medium text-danger">{inr(st.interest_so_far, 2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {answered ? <Answered st={st} /> : <RespondForm token={token} supplier={st.supplier} onDone={setResponse} />}
    </>
  );
}

function Answered({ st }: { st: Statement }) {
  const { text, date } = useBuyerText();
  const disputed = !!st.disputed_note;
  return (
    <section className="mt-6 flex flex-col items-start gap-4 rounded-2xl border border-border bg-surface p-5 md:p-6" role="status">
      <Stamp tone={disputed ? "waiting" : "paid"} slam className="px-3 py-1 text-[14px]">
        {text(disputed ? "disputed" : "confirmed")}
      </Stamp>
      <p className="text-[15px] leading-[1.6] text-ink">
        {st.confirmed_by ?? text("buyer")}{st.confirmed_at && ` · ${date(st.confirmed_at, true)}`}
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
  const { text } = useBuyerText();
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
      toast.success(text(mode === "confirm" ? "confirmed" : "disputed"));
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (status === 409) {
        toast.message(text("answered"));
        api<Statement>(`/api/statement/${token}`).then(onDone).catch(() => {});
      } else {
        toast.error(text("error"));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6 max-w-[34rem] rounded-2xl border border-border bg-surface p-5 md:p-6">
      <h2 className="text-[15px] font-medium text-ink">{text("answer")}</h2>
      <fieldset className="mt-5">
        <legend className="sr-only">{text("answer")}</legend>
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
              {text(m)}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-6">
        <label htmlFor={nameId} className="text-[13px] text-ink-soft">
          {text("name")}
        </label>
        <input
          id={nameId}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          autoComplete="name"
          className="mt-1 h-10 w-full rounded-xl border border-border bg-surface px-3 text-[14px] text-ink outline-none focus:border-carbon"
        />
      </div>

      {mode === "dispute" && (
        <div className="mt-6">
          <label htmlFor={noteId} className="text-[13px] text-ink-soft">
            {text("details")}
          </label>
          <textarea
            id={noteId}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={4}
            maxLength={1000}
            className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-[14px] leading-[1.6] text-ink outline-none focus:border-carbon"
          />
        </div>
      )}

      <button
        type="submit"
        disabled={!valid || busy}
        className="mt-6 inline-flex min-h-11 py-2 items-center rounded-full bg-ink px-6 text-[15px] font-medium text-white transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.98] disabled:opacity-50"
      >
        {text(mode === "confirm" ? "confirmBalance" : "send")}{busy && "…"}
      </button>
      <p className="mt-3 text-[13px] text-ink-soft">{text("once", { supplier })}</p>
    </form>
  );
}
