"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";

/**
 * Runs one mutation at a time with a busy key, a toast on success or failure,
 * and a refetch afterwards. `busy` holds the key of the running action.
 */
export function useAction(refetch: () => Promise<unknown> | void) {
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(
    async <T,>(key: string, fn: () => Promise<T>, success?: string | ((r: T) => string | null)) => {
      setBusy(key);
      try {
        const r = await fn();
        const msg = typeof success === "function" ? success(r) : success;
        if (msg) toast.success(msg);
        await refetch();
        return r;
      } catch (e) {
        toast.error((e as Error).message);
        return undefined;
      } finally {
        setBusy(null);
      }
    },
    [refetch],
  );
  return { busy, run };
}
