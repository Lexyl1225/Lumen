import { notFound, redirect } from "next/navigation";
import { findBook, getTranslation } from "@/server/bible/queries";

export const runtime = "nodejs";

export default async function BookIndex({ params }: { params: Promise<{ translation: string; book: string }> }) {
  const p = await params;
  const t = await getTranslation(p.translation);
  const book = t ? await findBook(t.slug, p.book) : null;
  if (!t || !book) notFound();
  redirect(`/read/${t.slug}/${book.osis}/1`);
}
