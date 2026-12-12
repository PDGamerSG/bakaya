"use client";

import { useId, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { cn } from "cn";
import { Stamp } from "@/components/brand/stamp";
import { BuyerCredit } from "@/components/invoice/buyer-credit";
import { agreedDate } from "@/lib/credit";
import { fmtDate, inr } from "@/lib/client";
import { statutoryDueDate } from "@/lib/legal";
import { FieldLabel, handInput, NativeSelect } from "./field";
import { GST_RATES, LANG_OPTIONS, type Buyer, type Draft, type SecondOpinion } from "./types";

type Row = { key: number; description: string; qty: string; unit: string; rate: string };

export type CreatePayload = {
  buyer_id?: string;
  new_buyer?: {
    name: string;
    contact_name: string | null;
    phone: string | null;
    gstin: string | null;
    address: string | null;
    language: string | null;
  };
  items: { description: string; qty: number; unit: string; rate: number }[];
  gst_rate: number;
  acceptance_date: string;
  agreed_due_date: string | null;
};

const num = (s: string) => {
  const n = Number(String(s).replace(/,/g, ""));
  return Number.isFinite(n) ? n : NaN;
};
const round2 = (n: number) => Math.round(n * 100) / 100;

const BADGE: Record<"high" | "check" | "low", { tone: "paid" | "waiting" | "overdue"; label: string; note: string }> = {
  high: { tone: "paid", label: "Second check agrees", note: "A second model read the same note and got the same invoice." },
  check: { tone: "waiting", label: "Check marked fields", note: "A second model read some fields differently. They are marked in yellow." },
  low: { tone: "overdue", label: "Models disagree", note: "A second model read this note quite differently. Check every marked field." },
};

/**
 * The draft invoice as an editable card. Every field is editable;
 * totals and the s.15 due date update as the owner types.
 */
export function DraftForm({
  draft,
  issues,
  question,
  secondOpinion,
  buyers,
  business,
  busy,
  onSubmit,
}: {
  draft: Draft;
  issues: string[];
  question: string | null;
  secondOpinion: SecondOpinion | undefined;
  buyers: Buyer[];
  business: { name: string; gstin: string | null; city?: string };
  busy: boolean;
  onSubmit: (p: CreatePayload) => void;
}) {
  const ids = {
    buyer: useId(),
    nbName: useId(),
    nbContact: useId(),
    nbPhone: useId(),
    nbGstin: useId(),
    nbAddress: useId(),
    nbLang: useId(),
    gst: useId(),
    acceptance: useId(),
    agreed: useId(),
  };
  const flags = new Set(secondOpinion?.mismatches ?? []);
  const hasGstin = !!business.gstin;

  const [mode, setMode] = useState<"existing" | "new">(
    draft.buyer_id ? "existing" : draft.new_buyer?.name || !buyers.length ? "new" : "existing",
  );
  const [buyerId, setBuyerId] = useState(draft.buyer_id ?? "");
  const [nb, setNb] = useState({
    name: draft.new_buyer?.name ?? "",
    contact_name: draft.new_buyer?.contact_name ?? "",
    phone: "",
    gstin: "",
    address: "",
    language: (draft.new_buyer?.language ?? "hi-IN") as string,
  });
  const [rows, setRows] = useState<Row[]>(() =>
    (draft.items.length ? draft.items : [{ description: "", qty: 1, unit: "pcs", rate: 0 }]).map((it, i) => ({
      key: i,
      description: it.description,
      qty: String(it.qty || ""),
      unit: it.unit || "pcs",
      rate: it.rate ? String(it.rate) : "",
    })),
  );
  const [nextKey, setNextKey] = useState(draft.items.length + 1);
  const [gst, setGst] = useState(hasGstin ? draft.gst_rate : 0);
  const [acceptance, setAcceptance] = useState(draft.acceptance_date);
  const [agreed, setAgreed] = useState(draft.agreed_due_date ?? "");
  const [errors, setErrors] = useState<string[]>([]);

  const amounts = rows.map((r) => {
    const q = num(r.qty);
    const rate = num(r.rate);
    return Number.isFinite(q) && Number.isFinite(rate) ? round2(q * rate) : 0;
  });
  const subtotal = round2(amounts.reduce((s, a) => s + a, 0));
  const gstAmount = Math.round(subtotal * gst) / 100;
  const total = round2(subtotal + gstAmount);
  const selectedBuyer = mode === "existing" ? buyers.find((b) => b.id === buyerId) : undefined;
  const creditDays = selectedBuyer?.credit_days ?? null;
  const due = useMemo(
    () => (/^\d{4}-\d{2}-\d{2}$/.test(acceptance) ? statutoryDueDate(acceptance, agreedDate(acceptance, agreed || null, creditDays)) : null),
    [acceptance, agreed, creditDays],
  );

  const updateRow = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () => {
    setRows((rs) => [...rs, { key: nextKey, description: "", qty: "", unit: "pcs", rate: "" }]);
    setNextKey((k) => k + 1);
  };
  const removeRow = (key: number) => setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== key) : rs));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: string[] = [];
    if (mode === "existing" && !buyerId) errs.push("Choose the buyer, or add a new one.");
    if (mode === "new" && nb.name.trim().length < 2) errs.push("Write the buyer's business name.");
    const items = rows
      .filter((r) => r.description.trim() || r.qty || r.rate)
      .map((r) => ({ description: r.description.trim(), qty: num(r.qty), unit: r.unit.trim() || "pcs", rate: num(r.rate) }));
    if (!items.length) errs.push("Add at least one item.");
    items.forEach((it, i) => {
      if (!it.description) errs.push(`Item ${i + 1} needs a description.`);
      if (!(it.qty > 0)) errs.push(`Item ${i + 1} needs a quantity above zero.`);
      if (!(it.rate >= 0)) errs.push(`Item ${i + 1} needs a rate.`);
    });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(acceptance)) errs.push("Set the date the buyer accepted the goods.");
    if (agreed && agreed < acceptance) errs.push("The agreed due date is before the acceptance date.");
    setErrors(errs);
    if (errs.length) return;

    const blank = (s: string) => (s.trim() ? s.trim() : null);
    onSubmit({
      ...(mode === "existing"
        ? { buyer_id: buyerId }
        : {
            new_buyer: {
              name: nb.name.trim(),
              contact_name: blank(nb.contact_name),
              phone: blank(nb.phone),
              gstin: blank(nb.gstin)?.toUpperCase() ?? null,
              address: blank(nb.address),
              language: nb.language || null,
            },
          }),
      items,
      gst_rate: gst,
      acceptance_date: acceptance,
      agreed_due_date: agreed || null,
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      {(issues.length > 0 || question) && (
        <div role="status" className="rounded-2xl border border-haldi/30 bg-haldi/[0.06] px-5 py-4 text-[14px] leading-[1.6] text-ink">
          <p className="font-medium">Check these before you send</p>
          {question && <p className="mt-1">{question}</p>}
          {issues.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {issues.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-border bg-surface p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div className="min-w-0">
            <p className="eyebrow">Draft invoice</p>
            <p className="mt-1.5 text-[15px] font-medium text-ink">{business.name}</p>
            <p className="text-[12px] text-ink-soft">
              {hasGstin ? `Tax invoice · GSTIN ${business.gstin}` : "Bill of supply · no GSTIN on file"}
            </p>
          </div>
          {secondOpinion && (
            <div className="flex flex-col items-end gap-1.5 text-right">
              <Stamp tone={BADGE[secondOpinion.badge].tone}>{BADGE[secondOpinion.badge].label}</Stamp>
              <p className="max-w-[16rem] text-[12px] leading-snug text-ink-soft">
                {BADGE[secondOpinion.badge].note} <span className="figures">{secondOpinion.agreement}%</span> match.
              </p>
            </div>
          )}
        </div>

        {/* Buyer */}
        <fieldset className={cn("mt-6 rounded-xl", flags.has("buyer") && "bg-haldi/[0.08] p-3 -m-3 mt-3")}>
          <legend className="sr-only">Bill to</legend>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p aria-hidden className="text-[15px] font-medium text-ink">Bill to</p>
            <div className="flex gap-1 rounded-full border border-border bg-paper p-0.5 text-[13px]" role="radiogroup" aria-label="Buyer">
              {(["existing", "new"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => setMode(m)}
                  disabled={m === "existing" && !buyers.length}
                  className={cn(
                    "rounded-full px-3 py-1 transition-colors disabled:opacity-40",
                    mode === m ? "bg-surface text-ink shadow-[0_1px_2px_rgb(13_16_23/0.08)]" : "text-ink-soft hover:text-ink",
                  )}
                >
                  {m === "existing" ? "A buyer I have" : "A new buyer"}
                </button>
              ))}
            </div>
          </div>

          {mode === "existing" ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <FieldLabel htmlFor={ids.buyer} className="sr-only">
                Buyer
              </FieldLabel>
              <NativeSelect
                id={ids.buyer}
                value={buyerId}
                onChange={(e) => setBuyerId(e.target.value)}
                flag={flags.has("buyer")}
                className="w-full min-w-0 sm:w-auto sm:min-w-[16rem]"
              >
                <option value="">Choose a buyer…</option>
                {buyers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </NativeSelect>
              {selectedBuyer && (
                <p className="text-[13px] text-ink-soft">
                  {[selectedBuyer.contact_name, selectedBuyer.address].filter(Boolean).join(", ")}
                  {selectedBuyer.language && ` · reminders in ${LANG_OPTIONS.find((l) => l.code === selectedBuyer.language)?.name ?? selectedBuyer.language}`}
                </p>
              )}
              {draft.new_buyer?.name && !draft.buyer_id && (
                <p className="w-full text-[13px] text-ink-soft">
                  The note named &ldquo;{draft.new_buyer.name}&rdquo;, which is not in your buyer list.
                </p>
              )}
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-x-5 gap-y-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FieldLabel htmlFor={ids.nbName}>Business name</FieldLabel>
                <input id={ids.nbName} className={handInput(flags.has("buyer"))} value={nb.name} onChange={(e) => setNb({ ...nb, name: e.target.value })} autoComplete="off" />
              </div>
              <div>
                <FieldLabel htmlFor={ids.nbContact}>Contact person</FieldLabel>
                <input id={ids.nbContact} className={handInput()} value={nb.contact_name} onChange={(e) => setNb({ ...nb, contact_name: e.target.value })} autoComplete="off" />
              </div>
              <div>
                <FieldLabel htmlFor={ids.nbPhone}>WhatsApp number</FieldLabel>
                <input id={ids.nbPhone} type="tel" inputMode="tel" className={handInput()} value={nb.phone} onChange={(e) => setNb({ ...nb, phone: e.target.value })} placeholder="+91" autoComplete="off" />
              </div>
              <div>
                <FieldLabel htmlFor={ids.nbGstin}>GSTIN (optional)</FieldLabel>
                <input id={ids.nbGstin} className={cn(handInput(), "uppercase")} value={nb.gstin} maxLength={15} onChange={(e) => setNb({ ...nb, gstin: e.target.value })} autoComplete="off" />
              </div>
              <div>
                <FieldLabel htmlFor={ids.nbLang}>Send reminders in</FieldLabel>
                <NativeSelect id={ids.nbLang} value={nb.language} onChange={(e) => setNb({ ...nb, language: e.target.value })} className="mt-1 w-full">
                  {LANG_OPTIONS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor={ids.nbAddress}>Address</FieldLabel>
                <input id={ids.nbAddress} className={handInput()} value={nb.address} onChange={(e) => setNb({ ...nb, address: e.target.value })} autoComplete="off" />
              </div>
            </div>
          )}
        </fieldset>

        {/* Items */}
        <div className="mt-8 -mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[620px] border-collapse text-left">
            <caption className="sr-only">Items</caption>
            <thead>
              <tr className="border-b border-border text-[12px] text-ink-soft">
                <th scope="col" className="pb-2 font-normal">Item</th>
                <th scope="col" className={cn("w-[84px] pb-2 font-normal", flags.has("quantities") && "text-haldi")}>Qty</th>
                <th scope="col" className="w-[72px] pb-2 font-normal">Unit</th>
                <th scope="col" className={cn("w-[112px] pb-2 font-normal", flags.has("rates") && "text-haldi")}>Rate (₹)</th>
                <th scope="col" className="w-[120px] pb-2 text-right font-normal">Amount</th>
                <th scope="col" className="w-9 pb-2"><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key} className="border-b border-border align-middle">
                  <td className="py-2 pr-3">
                    <input aria-label={`Item ${i + 1} description`} className={handInput()} value={r.description} onChange={(e) => updateRow(r.key, { description: e.target.value })} placeholder="What was sold" />
                  </td>
                  <td className="pr-3">
                    <input aria-label={`Item ${i + 1} quantity`} inputMode="decimal" className={cn(handInput(flags.has("quantities")), "figures")} value={r.qty} onChange={(e) => updateRow(r.key, { qty: e.target.value })} />
                  </td>
                  <td className="pr-3">
                    <input aria-label={`Item ${i + 1} unit`} className={handInput()} value={r.unit} onChange={(e) => updateRow(r.key, { unit: e.target.value })} />
                  </td>
                  <td className="pr-3">
                    <input aria-label={`Item ${i + 1} rate in rupees`} inputMode="decimal" className={cn(handInput(flags.has("rates")), "figures")} value={r.rate} onChange={(e) => updateRow(r.key, { rate: e.target.value })} />
                  </td>
                  <td className="py-2 text-right text-[14px] text-ink figures">{inr(amounts[i], 2)}</td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => removeRow(r.key)}
                      disabled={rows.length === 1}
                      aria-label={`Remove item ${i + 1}`}
                      className="inline-flex size-7 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-danger/[0.08] hover:text-danger disabled:opacity-30"
                    >
                      <X className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" onClick={addRow} className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[13px] text-ink transition-colors hover:border-ink/25">
          <Plus className="size-4" /> Add an item
        </button>

        {/* Dates and totals */}
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 border-t border-border pt-6 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-x-5 gap-y-5 sm:grid-cols-2">
            <div className={cn(flags.has("delivery_date") && "rounded-xl bg-haldi/[0.08] p-2 -m-2")}>
              <FieldLabel htmlFor={ids.acceptance}>Goods accepted on</FieldLabel>
              <input id={ids.acceptance} type="date" className={cn(handInput(flags.has("delivery_date")), "figures")} value={acceptance} onChange={(e) => setAcceptance(e.target.value)} />
            </div>
            <div className={cn(flags.has("credit") && "rounded-xl bg-haldi/[0.08] p-2 -m-2")}>
              <FieldLabel htmlFor={ids.agreed}>Payment date agreed in writing (optional)</FieldLabel>
              <input id={ids.agreed} type="date" min={acceptance} className={cn(handInput(flags.has("credit")), "figures")} value={agreed} onChange={(e) => setAgreed(e.target.value)} />
            </div>
            <p className="text-[13px] leading-[1.6] text-ink-soft sm:col-span-2">
              {creditDays == null
                ? "Leave the date blank if nothing was agreed in writing. Payment is then due 15 days after acceptance."
                : `A blank date uses this buyer’s saved terms of ${creditDays} days from acceptance.`}{" "}
              The maximum is 45 days from acceptance (s.15).
            </p>
            {due && (
              <div className="rounded-xl border border-border bg-paper px-4 py-3 sm:col-span-2">
                <p className="eyebrow">Due date under s.15</p>
                <p className="mt-1 text-[22px] leading-tight font-medium tracking-[-0.03em] text-ink figures">{fmtDate(due.dueDate)}</p>
                <p className={cn("mt-1 text-[13px]", due.capped ? "text-haldi" : "text-ink-soft")}>{due.rule}</p>
              </div>
            )}
          </div>

          <dl className="min-w-0 text-[14px] figures md:min-w-[240px]">
            <div className="flex justify-between gap-6 py-1.5">
              <dt className="text-ink-soft">Subtotal</dt>
              <dd className="text-ink">{inr(subtotal, 2)}</dd>
            </div>
            <div className="flex items-center justify-between gap-6 py-1.5">
              <dt>
                <label htmlFor={ids.gst} className="text-ink-soft">
                  GST
                </label>{" "}
                <NativeSelect
                  id={ids.gst}
                  value={gst}
                  disabled={!hasGstin}
                  flag={flags.has("gst")}
                  onChange={(e) => setGst(Number(e.target.value))}
                  className="ml-1 h-8 rounded-lg px-2 text-[13px]"
                >
                  {GST_RATES.map((g) => (
                    <option key={g} value={g}>
                      {g}%
                    </option>
                  ))}
                </NativeSelect>
              </dt>
              <dd className="text-ink">{inr(gstAmount, 2)}</dd>
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-6 border-t border-border pt-3">
              <dt className="text-ink">Total</dt>
              <dd className="text-[30px] leading-none font-medium tracking-[-0.04em] text-ink">{inr(total, 2)}</dd>
            </div>
            {!hasGstin && <p className="mt-2 max-w-[15rem] text-[12px] text-ink-soft">No GST is charged on a bill of supply.</p>}
          </dl>
        </div>
      </div>

      {selectedBuyer && total >= 0 && (
        <BuyerCredit key={`${buyerId}/${total}`} buyerId={buyerId} amount={total} />
      )}

      {errors.length > 0 && (
        <div role="alert" className="rounded-2xl border border-danger/25 bg-danger/[0.05] px-5 py-3 text-[14px] text-ink">
          <ul className="list-disc space-y-0.5 pl-5">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[30rem] text-[13px] leading-[1.6] text-ink-soft">
          Sending creates the invoice with a UPI payment link and sends the first message to the buyer. The reminder
          ladder starts from the due date.
        </p>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-11 items-center rounded-full bg-ink px-6 text-[15px] font-medium text-white figures transition-[background-color,transform] hover:bg-khata-deep active:scale-[0.97] disabled:opacity-60"
        >
          {busy ? "Sending…" : `Create and send · ${inr(total)}`}
        </button>
      </div>
    </form>
  );
}
