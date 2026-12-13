"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";

const KEY = "bakaya:prev-path";

/**
 * Remembers the previous page inside the site, for BackLink. Client-side
 * navigation does not change document.referrer, so the root layout records it.
 */
export function NavTracker() {
  const path = usePathname();
  useEffect(() => {
    const save = () => {
      try { sessionStorage.setItem(KEY, path); } catch { /* Storage blocked. */ }
    };
    // Full page loads (plain <a> links, reloads) skip React cleanup, so save on pagehide too.
    addEventListener("pagehide", save);
    return () => {
      removeEventListener("pagehide", save);
      save();
    };
  }, [path]);
  return null;
}

/**
 * "Back" that returns to the page the visitor came from on this site (the app
 * or the homepage), and to `fallback` when they arrived from elsewhere.
 */
export function BackLink({ fallback = "/", label = "Back" }: { fallback?: string; label?: string }) {
  const router = useRouter();
  const path = usePathname();
  return (
    <Link
      href={fallback}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        let prev: string | null = null;
        try { prev = sessionStorage.getItem(KEY); } catch { /* Storage blocked. */ }
        if (prev && prev !== path && history.length > 1) {
          e.preventDefault();
          router.back();
        }
      }}
      className="inline-flex items-center gap-1.5 text-[14px] text-ink-soft hover:text-ink"
    >
      <ArrowLeft className="size-4" aria-hidden /> {label}
    </Link>
  );
}
