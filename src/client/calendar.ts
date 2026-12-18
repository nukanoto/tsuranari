// Pure helpers for the month grid. Dates are `YYYY-MM-DD` strings and every calculation
// goes through UTC, so the viewer's time zone never shifts a day.

// A month as `YYYY-MM`.
export const monthOf = (date: string) => date.slice(0, 7);

// The months that contain at least one candidate date, oldest first.
export function monthsOf(dates: readonly string[]): string[] {
  return [...new Set(dates.map(monthOf))].sort();
}

export function formatMonth(month: string): string {
  if (!month) return "";
  const [y, m] = month.split("-");
  return `${y}年${Number(m)}月`;
}

// One day cell of the grid. `date` is empty for padding before the 1st and after the last day.
// `selectable` is false for days that are not candidates of the event.
export type DayCell = { date: string; day: number; selectable: boolean } | null;

// Weeks of the month, seven cells each. The week starts on Sunday (`weekStart` 0) or Monday (1).
export function monthWeeks(
  month: string,
  dates: readonly string[],
  weekStart: 0 | 1 = 0,
): DayCell[][] {
  if (!month) return [];
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() - weekStart + 7) % 7;
  const candidates = new Set(dates);
  const cells: DayCell[] = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= length; day++) {
    const date = `${month}-${String(day).padStart(2, "0")}`;
    cells.push({ date, day, selectable: candidates.has(date) });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: DayCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

// Weekday names in column order, plus each column's weekday number (0 = Sunday).
export function weekdayHeads(weekStart: 0 | 1 = 0): { label: string; weekday: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const weekday = (i + weekStart) % 7;
    return { label: WEEKDAYS[weekday], weekday };
  });
}

// Day-granularity units get the month grid; hourly and class units keep the table.
export const usesCalendar = (unit: string) => unit === "day" || unit === "half";
