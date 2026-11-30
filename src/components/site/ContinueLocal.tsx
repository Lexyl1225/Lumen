"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RESUME_STORAGE_KEY } from "@/components/reader/ReadingTracker";
import { bookName } from "@/lib/canon";

interface Resume {
  translation: string;
  osis: string;
  chapter: number;
  verse: number;
}

/** Signed-out "continue reading", from this browser's last position. */
export function ContinueLocal() {
  const [resume, setResume] = useState<Resume | null>(null);
  useEffect(() => {
    try {
      const r = JSON.parse(localStorage.getItem(RESUME_STORAGE_KEY) ?? "null");
      if (r && /^[a-z0-9-]+$/.test(r.translation) && /^[1-3]?[A-Za-z]+$/.test(r.osis) && Number.isInteger(r.chapter)) setResume(r);
    } catch {}
  }, []);

  if (!resume) {
    return (
      <p className="mt-3 text-muted">
        <Link href="/read/kjv/Gen/1" className="font-semibold text-accent underline underline-offset-2">
          Start at Genesis 1
        </Link>
        , or pick a passage below. This browser will remember your place.
      </p>
    );
  }
  return (
    <Link
      href={`/read/${resume.translation}/${resume.osis}/${resume.chapter}#v${resume.verse || 1}`}
      className="mt-3 flex items-center justify-between gap-3 rounded-md py-2 font-serif text-2xl font-semibold hover:text-accent"
    >
      {bookName(resume.osis)} {resume.chapter}:{resume.verse || 1}
      <span className="font-sans text-sm font-medium uppercase text-muted">{resume.translation}</span>
    </Link>
  );
}
