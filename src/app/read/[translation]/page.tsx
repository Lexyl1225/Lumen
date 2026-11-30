import { notFound, redirect } from "next/navigation";
import { getBooks, getTranslation } from "@/server/bible/queries";

export const runtime = "nodejs";

export default async function TranslationIndex({ params }: { params: Promise<{ translation: string }> }) {
  const t = await getTranslation((await params).translation);
  if (!t) notFound();
  const [first] = await getBooks(t.slug);
  redirect(`/read/${t.slug}/${first?.osis ?? "Gen"}/1`);
}
