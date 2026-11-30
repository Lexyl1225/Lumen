"use client";

import { useEffect, useState } from "react";

export function OfflineLastChapter() {
  const [href, setHref] = useState<string | null>(null);
  useEffect(() => {
    if (!("caches" in window)) return;
    caches
      .open("lumen-last-chapter")
      .then((c) => c.keys())
      .then((keys) => {
        const url = keys[0] ? new URL(keys[0].url) : null;
        if (url && url.pathname.startsWith("/read/")) setHref(url.pathname);
      })
      .catch(() => {});
  }, []);
  if (!href) return null;
  return (
    <a href={href} className="mt-6 inline-flex min-h-11 items-center rounded-md bg-accent px-4 font-semibold text-accent-ink">
      Open your last chapter
    </a>
  );
}
