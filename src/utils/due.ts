import { DEFAULT_ALL_DAY_MINUTES } from '../db/schema';

const DUE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DUE_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function isValidDueDate(value: unknown): value is string {
  return typeof value === 'string' && DUE_DATE_RE.test(value);
}

export function isValidDueTime(value: unknown): value is string {
  return typeof value === 'string' && DUE_TIME_RE.test(value);
}

/** Formats a local Date or timestamp (ms) into `'YYYY-MM-DD'`. */
export function formatDueDate(value: number | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Formats a local Date or timestamp (ms) into `'HH:MM'` (24-hour). */
export function formatDueTime(value: number | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Splits a timestamp (ms) into `{ dueDate, dueTime }`. */
export function splitDueTimestamp(
  ms: number,
  includeTime: boolean
): { dueDate: string; dueTime?: string } {
  const d = new Date(ms);
  return {
    dueDate: formatDueDate(d),
    dueTime: includeTime ? formatDueTime(d) : undefined,
  };
}

/**
 * Converts `(dueDate, dueTime)` to a local Unix timestamp (ms).
 * Date-only tasks (`dueTime` absent) resolve to local midnight (`00:00:00.000`).
 */
export function dueToTimestamp(
  dueDate?: string,
  dueTime?: string
): number | undefined {
  if (!dueDate || !isValidDueDate(dueDate)) return undefined;
  const [yearStr, monthStr, dayStr] = dueDate.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (dueTime && isValidDueTime(dueTime)) {
    const [hourStr, minStr] = dueTime.split(':');
    return new Date(year, month - 1, day, Number(hourStr), Number(minStr), 0, 0).getTime();
  }
  return new Date(year, month - 1, day, 0, 0, 0, 0).getTime();
}

/**
 * Converts `(dueDate, dueTime)` to the local alert fire timestamp (ms).
 * Date-only tasks resolve to `defaultAllDayMinutes` on `dueDate`.
 */
export function dueToAlertTimestamp(
  dueDate?: string,
  dueTime?: string,
  defaultAllDayMinutes: number = DEFAULT_ALL_DAY_MINUTES
): number | undefined {
  if (!dueDate || !isValidDueDate(dueDate)) return undefined;
  if (dueTime && isValidDueTime(dueTime)) {
    return dueToTimestamp(dueDate, dueTime);
  }
  const [yearStr, monthStr, dayStr] = dueDate.split('-');
  const hours = Math.floor(defaultAllDayMinutes / 60);
  const mins = defaultAllDayMinutes % 60;
  return new Date(
    Number(yearStr),
    Number(monthStr) - 1,
    Number(dayStr),
    hours,
    mins,
    0,
    0
  ).getTime();
}
