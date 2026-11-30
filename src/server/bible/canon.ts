import "server-only";
import { isDeuterocanonical } from "@/lib/canon";
import { getBooks, type BookInfo } from "./queries";

export interface ChapterLink {
  osis: string;
  name: string;
  chapter: number;
}

/** Previous and next chapter across book boundaries, within the active translation. */
export async function adjacentChapters(
  translationId: string,
  osis: string,
  chapter: number,
): Promise<{ prev: ChapterLink | null; next: ChapterLink | null }> {
  const books = await getBooks(translationId);
  const i = books.findIndex((b) => b.osis === osis);
  if (i < 0) return { prev: null, next: null };
  const current = books[i];

  let prev: ChapterLink | null = null;
  if (chapter > 1) prev = { osis, name: current.name, chapter: chapter - 1 };
  else if (i > 0) prev = { osis: books[i - 1].osis, name: books[i - 1].name, chapter: books[i - 1].chapterCount };

  let next: ChapterLink | null = null;
  if (chapter < current.chapterCount) next = { osis, name: current.name, chapter: chapter + 1 };
  else if (i < books.length - 1) next = { osis: books[i + 1].osis, name: books[i + 1].name, chapter: 1 };

  return { prev, next };
}

export interface DrawerBook {
  osis: string;
  name: string;
  chapterCount: number;
  /** Chapters that are deuterocanonical portions inside this book (e.g. Daniel 13–14 in the DRA). */
  deuteroChapters: number[];
}

export interface DrawerGroup {
  testament: "OT" | "DC" | "NT";
  label: string;
  books: DrawerBook[];
}

/**
 * Books grouped by testament for the drawer. The deuterocanon group exists
 * only when the translation actually contains such books.
 */
export function groupBooks(books: BookInfo[]): DrawerGroup[] {
  const toDrawer = (b: BookInfo): DrawerBook => ({
    osis: b.osis,
    name: b.name,
    chapterCount: b.chapterCount,
    deuteroChapters: Array.from({ length: b.chapterCount }, (_, i) => i + 1).filter(
      (ch) => b.testament !== "DC" && isDeuterocanonical(b.osis, ch),
    ),
  });
  const groups: DrawerGroup[] = [
    { testament: "OT", label: "Old Testament", books: books.filter((b) => b.testament === "OT").map(toDrawer) },
    { testament: "DC", label: "Deuterocanon", books: books.filter((b) => b.testament === "DC").map(toDrawer) },
    { testament: "NT", label: "New Testament", books: books.filter((b) => b.testament === "NT").map(toDrawer) },
  ];
  return groups.filter((g) => g.books.length > 0);
}
