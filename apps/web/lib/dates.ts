// Date helpers for the itinerary's trip start-date concept (UTC, calendar-day
// granularity). All dates are `yyyy-mm-dd` strings — no time-of-day, no TZ math,
// so adding days is stable regardless of the agent's local timezone.

/** Add `n` days to a `yyyy-mm-dd` date, returning `yyyy-mm-dd`. */
export function addDays(isoDate: string, n: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Calendar date for a day-slot: trip start + dayIndex days. */
export function slotDate(startDate: string, dayIndex: number): string {
  return addDays(startDate, dayIndex);
}

/** Tomorrow as `yyyy-mm-dd` — a sensible default trip start. */
export function tomorrowIso(now: Date = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
