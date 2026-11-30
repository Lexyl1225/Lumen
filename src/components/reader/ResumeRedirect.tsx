"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { RESUME_STORAGE_KEY } from "./ReadingTracker";

/** Signed-out resume: the last chapter read in this browser, else the fallback. */
export function ResumeRedirect({ fallback }: { fallback: string }) {
  const router = useRouter();
  useEffect(() => {
    let href = fallback;
    try {
      const r = JSON.parse(localStorage.getItem(RESUME_STORAGE_KEY) ?? "null");
      if (r && /^[a-z0-9-]+$/.test(r.translation) && /^[1-3]?[A-Za-z]+$/.test(r.osis) && Number.isInteger(r.chapter)) {
        href = `/read/${r.translation}/${r.osis}/${r.chapter}#v${Number(r.verse) || 1}`;
      }
    } catch {}
    router.replace(href);
  }, [fallback, router]);
  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center text-muted">
      <p>
        Opening your last chapter… <a href={fallback} className="underline">Start at Genesis 1</a>
      </p>
    </main>
  );
}
