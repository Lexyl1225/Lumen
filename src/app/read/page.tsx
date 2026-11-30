import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth";
import { getReadingPosition } from "@/server/progress/queries";
import { ResumeRedirect } from "@/components/reader/ResumeRedirect";

export const runtime = "nodejs";

/** /read resumes where the reader left off (account, else this browser), or opens Genesis 1. */
export default async function ReadIndex() {
  const user = await getSessionUser();
  if (user) {
    const pos = await getReadingPosition(user.id);
    if (pos) redirect(`/read/${pos.translationId}/${pos.osis}/${pos.chapter}?resume=1#v${pos.verse}`);
  }
  return <ResumeRedirect fallback="/read/kjv/Gen/1" />;
}
