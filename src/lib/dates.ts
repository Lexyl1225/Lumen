/**
 * Local-date helpers. Streaks and plans are computed in the user's timezone
 * (default Asia/Manila), never the server's.
 */

export const DEFAULT_TIMEZONE = "Asia/Manila";

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** "YYYY-MM-DD" for an instant in a timezone. */
export function localDate(at: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** Adds days to a "YYYY-MM-DD" string (calendar arithmetic, no timezone). */
export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + delta));
  return t.toISOString().slice(0, 10);
}

/** Whole days from a to b ("YYYY-MM-DD"). */
export function daysBetween(a: string, b: string): number {
  const toUtc = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

/** Monday of the week containing `day`. */
export function startOfWeek(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
}

/**
 * Consecutive local dates with at least one chapter marked read, ending today
 * — or yesterday, so a streak is not lost before today's reading.
 */
export function computeStreak(readDates: Iterable<string>, today: string): number {
  const set = new Set(readDates);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (set.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** Plan day for a given local date. Missed days stay missed: the day number only follows the calendar. */
export function planDayFor(startedOn: string, today: string): number {
  return daysBetween(startedOn, today) + 1;
}
