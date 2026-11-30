import "server-only";
import { z } from "zod";

export const translationSlug = z.string().regex(/^[a-z0-9-]{2,32}$/, "Unknown translation.");
export const osisId = z.string().regex(/^[1-3]?[A-Za-z]{2,8}$/, "Unknown book.");
export const chapterNo = z.int().min(1).max(200);
export const verseNo = z.int().min(1).max(200);

export const chapterRef = z.object({
  translation: translationSlug,
  osis: osisId,
  chapter: chapterNo,
});

export const verseRange = chapterRef
  .extend({ start: verseNo, end: verseNo })
  .refine((v) => v.end >= v.start && v.end - v.start < 200, { message: "Invalid verse range." });

export const highlightColor = z.enum(["amber", "sage", "sky", "rose"]);
export const tradition = z.enum(["textual", "protestant", "catholic"]);
export const uiLanguage = z.enum(["en"]);

export const readerPrefs = z.object({
  theme: z.enum(["paper", "sepia", "night"]),
  fontSize: z.int().min(15).max(30),
  lineHeight: z.number().min(1.3).max(2.2),
  measure: z.number().min(24).max(48),
});
