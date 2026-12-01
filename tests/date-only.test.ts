import { describe, expect, it } from 'vitest';
import {
  addDays,
  calculateTrial,
  daysBetween,
  durationBucket,
  formatDisplayDate,
  isValidDateOnly,
  MAX_DURATION_DAYS,
  todayDateOnly,
  validateTrialInput,
} from '../src/lib/date-only';

describe('calculateTrial', () => {
  it('handles a simple 7-day trial', () => {
    expect(calculateTrial({ startDate: '2025-03-01', durationDays: 7 })).toEqual({
      startDate: '2025-03-01',
      durationDays: 7,
      lastFreeDay: '2025-03-07',
      expectedFirstChargeDate: '2025-03-08',
    });
  });

  it('crosses month boundaries', () => {
    const result = calculateTrial({ startDate: '2025-01-28', durationDays: 7 });
    expect(result.lastFreeDay).toBe('2025-02-03');
    expect(result.expectedFirstChargeDate).toBe('2025-02-04');
  });

  it('crosses year boundaries', () => {
    const result = calculateTrial({ startDate: '2025-12-25', durationDays: 14 });
    expect(result.lastFreeDay).toBe('2026-01-07');
    expect(result.expectedFirstChargeDate).toBe('2026-01-08');
  });

  it('handles February 28 in a common year', () => {
    const result = calculateTrial({ startDate: '2025-02-28', durationDays: 1 });
    expect(result.lastFreeDay).toBe('2025-02-28');
    expect(result.expectedFirstChargeDate).toBe('2025-03-01');
  });

  it('handles February 29 in a leap year', () => {
    expect(calculateTrial({ startDate: '2024-02-28', durationDays: 2 })).toMatchObject({
      lastFreeDay: '2024-02-29',
      expectedFirstChargeDate: '2024-03-01',
    });
    expect(calculateTrial({ startDate: '2024-02-29', durationDays: 30 })).toMatchObject({
      lastFreeDay: '2024-03-29',
      expectedFirstChargeDate: '2024-03-30',
    });
  });

  it('handles a 1-day trial', () => {
    expect(calculateTrial({ startDate: '2025-06-15', durationDays: 1 })).toMatchObject({
      lastFreeDay: '2025-06-15',
      expectedFirstChargeDate: '2025-06-16',
    });
  });

  it('handles the maximum duration', () => {
    expect(calculateTrial({ startDate: '2024-01-01', durationDays: MAX_DURATION_DAYS })).toMatchObject({
      lastFreeDay: '2024-12-30',
      expectedFirstChargeDate: '2024-12-31',
    });
  });

  it('computes results past the input year range', () => {
    const result = calculateTrial({ startDate: '2999-12-31', durationDays: 365 });
    expect(result.expectedFirstChargeDate).toBe('3000-12-31');
    expect(formatDisplayDate(result.expectedFirstChargeDate)).toBe('Wednesday, December 31, 3000');
  });

  it('stays correct across DST changes', () => {
    expect(addDays('2025-03-08', 2)).toBe('2025-03-10');
    expect(addDays('2025-10-25', 2)).toBe('2025-10-27');
    expect(addDays('2025-03-29', 2)).toBe('2025-03-31');
  });

  it('rejects invalid durations', () => {
    expect(() => calculateTrial({ startDate: '2025-01-01', durationDays: 0 })).toThrow(RangeError);
    expect(() => calculateTrial({ startDate: '2025-01-01', durationDays: 1.5 })).toThrow(RangeError);
    expect(() => calculateTrial({ startDate: '2025-01-01', durationDays: 366 })).toThrow(RangeError);
  });
});

describe('isValidDateOnly', () => {
  it.each(['2025-02-29', '2025-13-01', '2025-00-10', '2025-04-31', '2025-1-1', '20250101', 'abc', '', '1899-12-31'])(
    'rejects %s',
    (value) => expect(isValidDateOnly(value)).toBe(false),
  );

  it.each(['2024-02-29', '2000-02-29', '2025-12-31', '1900-01-01'])('accepts %s', (value) =>
    expect(isValidDateOnly(value)).toBe(true),
  );

  it('rejects Feb 29 in century years that are not leap years', () => {
    expect(isValidDateOnly('1900-02-29')).toBe(false);
  });
});

describe('validateTrialInput', () => {
  it('accepts valid input', () => {
    expect(validateTrialInput('2025-03-01', '7')).toEqual({
      ok: true,
      value: { startDate: '2025-03-01', durationDays: 7 },
    });
  });

  it('requires both fields', () => {
    const result = validateTrialInput('', '');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.startDate).toMatch(/enter the date/i);
      expect(result.errors.durationDays).toMatch(/enter the trial length/i);
    }
  });

  it('rejects an invalid date', () => {
    const result = validateTrialInput('2025-02-30', '7');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.startDate).toBeDefined();
  });

  it.each(['0', '-3', '1.5', '7.0', '1e2', '366', 'seven', ' 0x10'])('rejects duration %s', (duration) => {
    const result = validateTrialInput('2025-03-01', duration);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.durationDays).toMatch(/whole number/i);
  });

  it('trims whitespace', () => {
    expect(validateTrialInput(' 2025-03-01 ', ' 30 ').ok).toBe(true);
  });
});

describe('helpers', () => {
  it('counts days between dates', () => {
    expect(daysBetween('2025-03-01', '2025-03-08')).toBe(7);
    expect(daysBetween('2025-03-08', '2025-03-01')).toBe(-7);
  });

  it('formats dates on the calendar date regardless of time zone', () => {
    expect(formatDisplayDate('2025-03-01')).toBe('Saturday, March 1, 2025');
    expect(formatDisplayDate('2024-12-31')).toBe('Tuesday, December 31, 2024');
  });

  it('reads today from local calendar fields', () => {
    expect(todayDateOnly(new Date(2025, 0, 5, 23, 59))).toBe('2025-01-05');
    expect(todayDateOnly(new Date(2025, 0, 5, 0, 1))).toBe('2025-01-05');
  });

  it('buckets durations', () => {
    expect(durationBucket(7)).toBe('1-7');
    expect(durationBucket(14)).toBe('8-14');
    expect(durationBucket(30)).toBe('15-31');
    expect(durationBucket(90)).toBe('32-90');
    expect(durationBucket(365)).toBe('91-365');
  });
});
