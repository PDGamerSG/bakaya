"use client";

import { useEffect, useState } from "react";
import { cn } from "cn";
import { ActivityRow } from "@/components/app/activity-row";
import { useShell } from "@/components/app/shell";
import { filters, indiaDay, type Activity } from "@/lib/activity";
import { api, fmtDate } from "@/lib/client";

type Page = { activity: Activity[]; more: boolean };
type Buyer = { id: string; name: string };

export default function ActivityPage() {
  const { version } = useShell();
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [buyer, setBuyer] = useState("");
  const [kind, setKind] = useState("All");
  const [failed, setFailed] = useState(false);
  const query = new URLSearchParams();
  if (buyer) query.set("buyer", buyer);
  if (kind !== "All") query.set("kind", kind);

  useEffect(() => {
    const controller = new AbortController();
    api<{ buyers: Buyer[] }>("/api/buyers", { signal: controller.signal })
      .then(({ buyers }) => { setBuyers(buyers); setFailed(false); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [version]);

  return (
    <div className="mx-auto max-w-3xl">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-medium tracking-[-0.045em] text-ink md:text-[40px]">Activity</h1>
          <p className="text-sm text-ink-soft">Newest first · Times shown in India Standard Time</p>
        </div>
        <select aria-label="Filter by buyer" value={buyer} onChange={(e) => setBuyer(e.target.value)}
          className="h-10 w-full max-w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-carbon sm:w-60">
          <option value="">All buyers</option>
          {buyers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </header>
      {failed && <p role="alert" className="mt-2 text-sm text-danger">Couldn’t load the buyer filter.</p>}
      <div className="my-6 flex flex-wrap gap-2" role="group" aria-label="Filter by activity">
        {["All", ...filters].map((label) => (
          <button type="button" key={label} aria-pressed={kind === label} onClick={() => setKind(label)}
            className={cn("rounded-full border px-3 py-2 text-[13px] transition-colors",
              kind === label ? "border-ink bg-ink text-white" : "border-border bg-surface text-ink-soft hover:border-ink/25")}>
            {label}
          </button>
        ))}
      </div>
      <Feed key={`${version}:${query}`} query={query.toString()} />
    </div>
  );
}

function Feed({ query }: { query: string }) {
  const [rows, setRows] = useState<Activity[]>([]);
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState<"loading" | "more" | "done" | "error">("loading");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api<Page>(`/api/activity?offset=${offset}&${query}`, { signal: controller.signal })
      .then(({ activity, more }) => {
        setRows((prev) => [...prev, ...activity]);
        setStatus(more ? "more" : "done");
      })
      .catch(() => { if (!controller.signal.aborted) setStatus("error"); });
    return () => controller.abort();
  }, [query, offset, retry]);

  const days = Map.groupBy(rows, (entry) => indiaDay(entry.at));
  return (
    <div className="space-y-6">
      {[...days].map(([day, entries]) => (
        <section key={day}>
          <h2 className="eyebrow mb-2">{fmtDate(day)}</h2>
          <div className="divide-y divide-border rounded-[20px] border border-border bg-surface px-4 sm:px-5">
            {entries.map((entry) => <ActivityRow key={entry.id} entry={entry} />)}
          </div>
        </section>
      ))}
      <div role="status" className="text-center text-sm text-ink-soft">
        {status === "loading" && "Loading activity…"}
        {status === "done" && !rows.length && "No activity matches these filters."}
        {status === "error" && "Couldn’t load activity. "}
        {(status === "more" || status === "error") && (
          <button className="rounded-full border border-border bg-surface px-4 py-2 text-ink hover:border-ink/25" onClick={() => {
            setStatus("loading");
            if (status === "error") setRetry((n) => n + 1);
            else setOffset(rows.length);
          }}>{status === "error" ? "Try again" : "Load older activity"}</button>
        )}
      </div>
    </div>
  );
}
