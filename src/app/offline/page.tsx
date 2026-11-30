import type { Metadata } from "next";
import { OfflineLastChapter } from "@/components/site/OfflineLastChapter";

export const metadata: Metadata = { title: "Offline · Lumen", robots: { index: false } };
export const dynamic = "force-static";

/** Served by the service worker when a page is requested offline. */
export default function OfflinePage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="font-serif text-3xl font-semibold">You’re offline</h1>
      <p className="mt-3 text-muted">
        Lumenous keeps only the last chapter you opened for offline reading. Search, the study aid, and other chapters need a
        connection.
      </p>
      <OfflineLastChapter />
    </main>
  );
}
