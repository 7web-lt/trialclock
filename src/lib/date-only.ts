/**
 * Calendar-date helpers that never depend on the runtime time zone.
 *
 * A DateOnly is a `YYYY-MM-DD` string. All arithmetic happens on the UTC
 * calendar, so the same input produces the same output in every browser.
 */

export type DateOnly = string;

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2999;
export const MIN_DURATION_DAYS = 1;
export const MAX_DURATION_DAYS = 365;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function pad(value: number, length: number): string {
  return String(value).padStart(length, '0');
}

function toUtcMs({ year, month, day }: DateParts): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return date.getTime();
}

function fromUtcMs(ms: number): DateParts {
  const date = new Date(ms);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

function parseCalendarDate(value: string): DateParts | null {
  const match = DATE_PATTERN.exec(value.trim());
  if (!match) return null;

  const parts = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  const roundTrip = fromUtcMs(toUtcMs(parts));
  const isRealDate =
    roundTrip.year === parts.year && roundTrip.month === parts.month && roundTrip.day === parts.day;
  return isRealDate ? parts : null;
}

/** Parses user input: a real calendar date within the supported year range. */
export function parseDateOnly(value: string): DateParts | null {
  const parts = parseCalendarDate(value);
  return parts && parts.year >= MIN_YEAR && parts.year <= MAX_YEAR ? parts : null;
}

export function isValidDateOnly(value: string): boolean {
  return parseDateOnly(value) !== null;
}

export function formatDateOnly({ year, month, day }: DateParts): DateOnly {
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

function requireDate(value: DateOnly): DateParts {
  const parts = parseCalendarDate(value);
  if (!parts) throw new RangeError(`Invalid calendar date: ${value}`);
  return parts;
}

export function addDays(value: DateOnly, days: number): DateOnly {
  if (!Number.isInteger(days)) throw new RangeError(`Days must be an integer: ${days}`);
  return formatDateOnly(fromUtcMs(toUtcMs(requireDate(value)) + days * MS_PER_DAY));
}

export function daysBetween(from: DateOnly, to: DateOnly): number {
  return Math.round((toUtcMs(requireDate(to)) - toUtcMs(requireDate(from))) / MS_PER_DAY);
}

/** The user's current local calendar date. */
export function todayDateOnly(now: Date = new Date()): DateOnly {
  return formatDateOnly({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
}

/** Human-readable date, e.g. "Monday, March 4, 2025". Rendered on the UTC calendar. */
export function formatDisplayDate(value: DateOnly, locale = 'en-US'): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(toUtcMs(requireDate(value))));
}

export interface TrialInput {
  startDate: DateOnly;
  durationDays: number;
}

export interface TrialResult extends TrialInput {
  lastFreeDay: DateOnly;
  expectedFirstChargeDate: DateOnly;
}

/**
 * TrialClock assumes the trial starts on the selected date (day 1).
 * lastFreeDay = start + duration - 1; expectedFirstChargeDate = start + duration.
 */
export function calculateTrial({ startDate, durationDays }: TrialInput): TrialResult {
  if (!isValidDuration(durationDays)) {
    throw new RangeError(`Duration must be an integer from ${MIN_DURATION_DAYS} to ${MAX_DURATION_DAYS}`);
  }
  return {
    startDate,
    durationDays,
    lastFreeDay: addDays(startDate, durationDays - 1),
    expectedFirstChargeDate: addDays(startDate, durationDays),
  };
}

export function isValidDuration(value: number): boolean {
  return Number.isInteger(value) && value >= MIN_DURATION_DAYS && value <= MAX_DURATION_DAYS;
}

export type TrialInputErrors = Partial<Record<keyof TrialInput, string>>;

export type ValidationResult =
  | { ok: true; value: TrialInput }
  | { ok: false; errors: TrialInputErrors };

export function validateTrialInput(rawStartDate: string, rawDuration: string): ValidationResult {
  const errors: TrialInputErrors = {};
  const startDate = rawStartDate.trim();
  const duration = rawDuration.trim();

  if (startDate === '') {
    errors.startDate = 'Enter the date your trial started.';
  } else if (!isValidDateOnly(startDate)) {
    errors.startDate = `Enter a real calendar date between ${MIN_YEAR} and ${MAX_YEAR}.`;
  }

  const durationDays = Number(duration);
  if (duration === '') {
    errors.durationDays = 'Enter the trial length in days.';
  } else if (!/^\d+$/.test(duration) || !isValidDuration(durationDays)) {
    errors.durationDays = `Enter a whole number of days from ${MIN_DURATION_DAYS} to ${MAX_DURATION_DAYS}.`;
  }

  if (errors.startDate || errors.durationDays) return { ok: false, errors };
  return { ok: true, value: { startDate, durationDays } };
}

/** Coarse bucket for analytics so exact user input is never sent. */
export function durationBucket(durationDays: number): string {
  if (durationDays <= 7) return '1-7';
  if (durationDays <= 14) return '8-14';
  if (durationDays <= 31) return '15-31';
  if (durationDays <= 90) return '32-90';
  return '91-365';
}
