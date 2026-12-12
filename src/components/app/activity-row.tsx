import Link from "next/link";
import { CalendarCheck, CircleAlert, FileText, IndianRupee, MessageCircle, Phone, Scale } from "lucide-react";
import { cn } from "cn";
import { eventTime, rupees, type Activity } from "@/lib/activity";

const icons = {
  Messages: MessageCircle, Calls: Phone, Payments: IndianRupee, Promises: CalendarCheck,
  Disputes: CircleAlert, Legal: Scale, Other: FileText,
};

export function ActivityRow({ entry, onNavigate }: { entry: Activity; onNavigate?: () => void }) {
  const Icon = icons[entry.kind];
  return (
    <div className="flex items-start gap-3 py-4 text-sm">
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-paper-2 text-ink-soft",
        entry.received > 0 && "bg-stamp/10 text-stamp",
        entry.kind === "Disputes" && "bg-haldi/10 text-haldi",
        ["Messages", "Calls", "Promises"].includes(entry.kind) && "bg-khata/8 text-khata")}>
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 wrap-anywhere">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="font-medium text-ink">{entry.line}</p>
          <time className="text-xs text-ink-soft figures" dateTime={entry.at}>{eventTime(entry.at)}</time>
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px] text-ink-soft">
          {entry.buyer_name && <span>{entry.buyer_name}</span>}
          {entry.invoice_id && (
            <Link href={`/app/invoices/${entry.invoice_id}`} onClick={onNavigate} className="font-mono text-xs text-carbon hover:underline">
              {entry.invoice_number}
            </Link>
          )}
          {entry.amount != null && <span className="font-medium text-ink figures">{rupees(entry.amount)}</span>}
        </div>
        {entry.excerpt && <p dir="auto" className="mt-2 text-[13px] leading-relaxed text-ink-soft">{entry.excerpt}</p>}
      </div>
    </div>
  );
}
