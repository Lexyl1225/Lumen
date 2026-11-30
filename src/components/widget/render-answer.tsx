import { Fragment, type ReactNode } from "react";
import { verseLabel } from "@/lib/verse-id";
import { CitationChip } from "./CitationChip";
import type { AllowedRef } from "./use-chat";

const TOKEN = /\[\[cite:([a-z0-9-]{2,32}):([1-3]?[A-Za-z]{2,8}):(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?\]\]/g;

/**
 * Renders a model answer as React nodes — never as HTML. Supports a small
 * markdown subset (paragraphs, lists, bold, italic, quotes). A citation token
 * becomes a chip only if every verse it covers is in this turn's allowed set.
 */
export function renderAnswer(content: string, allowed: AllowedRef[]): ReactNode {
  const allowedIds = new Map(allowed.map((a) => [a.id, a]));
  const blocks = content
    .replace(/\r/g, "")
    .replace(/^\s*([-*_]\s*){3,}$/gm, "") // horizontal rules
    .replace(/^#{1,6}\s+(.*)$/gm, "**$1**") // headings become bold lines
    .split(/\n{2,}/);
  return blocks.map((block, bi) => {
    const lines = block.split("\n").filter((l) => l.trim());
    if (!lines.length) return null;
    if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) {
      return (
        <ul key={bi}>
          {lines.map((l, i) => (
            <li key={i}>{inline(l.replace(/^\s*[-*•]\s+/, ""), allowedIds)}</li>
          ))}
        </ul>
      );
    }
    if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
      return (
        <ol key={bi}>
          {lines.map((l, i) => (
            <li key={i}>{inline(l.replace(/^\s*\d+[.)]\s+/, ""), allowedIds)}</li>
          ))}
        </ol>
      );
    }
    if (lines.every((l) => l.startsWith(">"))) {
      return <blockquote key={bi}>{inline(lines.map((l) => l.replace(/^>\s?/, "")).join(" "), allowedIds)}</blockquote>;
    }
    return (
      <p key={bi}>
        {lines.map((l, i) => (
          <Fragment key={i}>
            {i > 0 ? <br /> : null}
            {inline(l, allowedIds)}
          </Fragment>
        ))}
      </p>
    );
  });
}

function inline(text: string, allowed: Map<string, AllowedRef>): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index! > last) out.push(...emphasis(text.slice(last, m.index), k++));
    const [, t, osis, ch, vs, ve] = m;
    const start = Number(vs);
    const end = ve ? Number(ve) : start;
    const ids: string[] = [];
    for (let v = start; v <= end; v++) ids.push(`${t}:${osis}:${ch}:${v}`);
    const first = allowed.get(ids[0]);
    if (first && end >= start && ids.every((id) => allowed.has(id))) {
      const href = end > start ? first.href.replace(/#v\d+$/, `#v${start}-${end}`) : first.href;
      out.push(<CitationChip key={`c${k++}`} label={verseLabel(osis, Number(ch), start, end)} href={href} />);
    }
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(...emphasis(text.slice(last), k++));
  return out;
}

function emphasis(text: string, key: number): ReactNode[] {
  // **bold** and *italic*; anything else stays literal text.
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g);
  return parts.map((p, i) => {
    if (/^\*\*[^*]+\*\*$/.test(p)) return <strong key={`${key}-${i}`}>{p.slice(2, -2)}</strong>;
    if (/^\*[^*\s][^*]*\*$/.test(p)) return <em key={`${key}-${i}`}>{p.slice(1, -1)}</em>;
    return <Fragment key={`${key}-${i}`}>{p}</Fragment>;
  });
}
