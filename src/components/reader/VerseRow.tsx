/**
 * One verse as a button. Server Component: the verse text is in the first
 * HTML response and is rendered as text (React escapes it; it is data, not HTML).
 * Selection is handled by ChapterSelection through event delegation.
 */
export function VerseRow({
  number,
  text,
  highlight,
  bookmarked,
  hasNote,
}: {
  number: number;
  text: string;
  highlight?: string;
  bookmarked?: boolean;
  hasNote?: boolean;
}) {
  return (
    <button
      type="button"
      id={`v${number}`}
      className="verse"
      data-verse={number}
      data-hl={highlight}
      data-bm={bookmarked ? "1" : undefined}
      aria-pressed="false"
    >
      <span className="verse-num" aria-hidden>
        {number}
      </span>
      <span className="sr-only">Verse {number}. </span>
      <span className="verse-text">{text}</span>
      {bookmarked ? <span className="sr-only"> (bookmarked)</span> : null}
      {hasNote ? (
        <>
          <span className="verse-note-mark" aria-hidden />
          <span className="sr-only"> (has a note)</span>
        </>
      ) : null}
    </button>
  );
}
