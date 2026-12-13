"use client";

import { Calculator } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { fmtDate, inr, type InvoiceRow } from "@/lib/client";

const GITHUB = "https://github.com/PDGamerSG/bakaya/blob/main/src/lib/legal.ts";

/** "Show the working" for the s.16 interest total: every invoice, the formula, the code and the evals. */
export function ShowWorking({ invoices, total, bankRatePct = 6.25, light }: { invoices: InvoiceRow[]; total: number; bankRatePct?: number; light?: boolean }) {
  const rows = invoices.filter((i) => i.status !== "paid" && i.interest_accrued > 0).sort((a, b) => b.interest_accrued - a.interest_accrued);
  const sum = Math.round(rows.reduce((s, i) => s + i.interest_accrued, 0) * 100) / 100;
  return (
    <Dialog>
      <DialogTrigger className={light ? "mt-2 inline-flex items-center gap-1 text-[12px] text-white/80 underline underline-offset-2 hover:text-white" : "mt-2 inline-flex items-center gap-1 text-[12px] text-ink-soft underline underline-offset-2 hover:text-ink"}>
        <Calculator className="size-3" /> Show the working
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>How {inr(total, 2)} of interest is worked out</DialogTitle>
          <DialogDescription>Computed by code from your ledger, never by a model.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-[14px]">
          <div className="rounded-xl bg-paper p-3 text-[13px] leading-[1.6] text-ink">
            <p><span className="font-medium">MSMED Act s.16:</span> compound interest with monthly rests at three times the RBI bank rate, from the day after the s.15 due date.</p>
            <p className="mt-1 font-mono text-[12px]">A = P × (1 + 3r/12)^m, plus a pro-rata share for days after the last monthly rest</p>
            <p className="mt-1">r = {bankRatePct}% (bank rate), so 3r = {Math.round(bankRatePct * 3 * 100) / 100}% a year. Part payments stop interest on the part paid from the day it was paid. One configured rate is used for the whole period.</p>
          </div>
          <table className="w-full text-[13px]">
            <thead className="text-left text-ink-soft">
              <tr className="border-b border-border">
                <th className="py-2 pr-3 font-normal">Invoice</th>
                <th className="py-2 pr-3 font-normal">Due</th>
                <th className="py-2 pr-3 text-right font-normal">Days late</th>
                <th className="py-2 pr-3 text-right font-normal">Principal now</th>
                <th className="py-2 text-right font-normal">Interest</th>
              </tr>
            </thead>
            <tbody className="figures">
              {rows.map((i) => (
                <tr key={i.id} className="border-b border-border last:border-0">
                  <td className="py-2 pr-3"><span className="font-mono text-[12px] text-ink">{i.number}</span><span className="block text-[12px] text-ink-soft">{i.buyer_name}</span></td>
                  <td className="py-2 pr-3 text-ink-soft">{fmtDate(i.due_date)}</td>
                  <td className="py-2 pr-3 text-right">{i.days_overdue}</td>
                  <td className="py-2 pr-3 text-right">{inr(i.balance)}</td>
                  <td className="py-2 text-right text-ink">{inr(i.interest_accrued, 2)}</td>
                </tr>
              ))}
              <tr>
                <td className="pt-2 font-medium text-ink" colSpan={4}>Total</td>
                <td className="pt-2 text-right font-medium text-ink">{inr(sum, 2)}</td>
              </tr>
            </tbody>
          </table>
          <p className="text-[12px] leading-[1.6] text-ink-soft">
            Code: <a className="underline underline-offset-2" href={GITHUB} target="_blank" rel="noreferrer">src/lib/legal.ts</a> (statutoryInterest, interestWithPayments). Checked against hand-worked values in the{" "}
            <a className="underline underline-offset-2" href="/api/evals" target="_blank" rel="noreferrer">public legal evals</a>.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
