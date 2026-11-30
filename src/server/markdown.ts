import "server-only";
import { marked } from "marked";
import sanitizeHtml from "sanitize-html";

/**
 * Renders a reader's private markdown note. Raw HTML in the note is never
 * trusted: marked's output goes through a strict allowlist sanitizer.
 */
export function renderNoteMarkdown(md: string): string {
  const html = marked.parse(md, { async: false, gfm: true, breaks: true }) as string;
  return sanitizeHtml(html, {
    allowedTags: ["p", "br", "strong", "em", "del", "ul", "ol", "li", "blockquote", "code", "pre", "a", "h1", "h2", "h3", "hr"],
    allowedAttributes: { a: ["href", "title"] },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer nofollow", target: "_blank" }),
    },
    disallowedTagsMode: "escape",
  });
}
