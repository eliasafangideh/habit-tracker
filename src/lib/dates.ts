// Date helpers with no app dependencies (so tests can use them too).

// A calendar day in YOUR time zone, as "YYYY-MM-DD".
// (toISOString() would use UTC, which can be a different day at night.)
export function dateKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}
