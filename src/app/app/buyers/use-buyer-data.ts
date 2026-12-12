import { useEffect, useState } from "react";
import { useShell } from "@/components/app/shell";
import { api } from "@/lib/client";

export function useBuyerData<T>(path: string) {
  const { version, refresh } = useShell();
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    api<T>(path, { signal: controller.signal })
      .then((data) => setResult({ path, data }))
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ path, error: error.message });
      });
    return () => controller.abort();
  }, [path, version]);
  return { ...(result?.path === path ? result : {}), refresh };
}
