"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ScriptureWidget } from "./ScriptureWidget";

/**
 * Client island for the widget. Nothing about the thread is server-rendered:
 * the widget mounts after hydration.
 */
export function ScriptureWidgetMount({
  signedIn,
  aiEnabled,
  tradition,
}: {
  signedIn: boolean;
  aiEnabled: boolean;
  tradition: string | null;
}) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }));
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (tradition) {
      try {
        localStorage.setItem("lumen:tradition", tradition);
      } catch {}
    }
  }, [tradition]);

  if (!mounted) return null;
  return (
    <QueryClientProvider client={client}>
      <ScriptureWidget signedIn={signedIn} aiEnabled={aiEnabled} />
    </QueryClientProvider>
  );
}
