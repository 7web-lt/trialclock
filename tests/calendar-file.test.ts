import { describe, expect, it } from 'vitest';
import { buildReminderIcs, escapeIcsText, foldIcsLine, reminderDate, reminderFileName } from '../src/lib/calendar-file';
import { calculateTrial } from '../src/lib/date-only';

const trial = calculateTrial({ startDate: '2025-12-28', durationDays: 7 });

describe('reminderDate', () => {
  it('counts back from the expected first charge', () => {
    expect(reminderDate(trial, 1)).toBe('2026-01-03');
    expect(reminderDate(trial, 3)).toBe('2026-01-01');
  });

  it('never goes before the trial start', () => {
    expect(reminderDate(calculateTrial({ startDate: '2025-03-01', durationDays: 2 }), 7)).toBe('2025-03-01');
    expect(reminderDate(calculateTrial({ startDate: '1900-01-01', durationDays: 1 }), 7)).toBe('1900-01-01');
  });
});

describe('buildReminderIcs', () => {
  const ics = buildReminderIcs({ trial, daysBeforeCharge: 1, now: new Date(Date.UTC(2025, 11, 28, 10, 5, 9)), uid: 'test@trialclock' });
  const unfolded = ics.replace(/\r\n /g, '');

  it('uses CRLF line endings and valid calendar wrapper', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/\n/);
  });

  it('creates an all-day event on the reminder date', () => {
    expect(unfolded).toContain('DTSTART;VALUE=DATE:20260103\r\n');
    expect(unfolded).toContain('DTEND;VALUE=DATE:20260104\r\n');
    expect(unfolded).toContain('DTSTAMP:20251228T100509Z\r\n');
    expect(unfolded).toContain('UID:test@trialclock\r\n');
  });

  it('includes the trial dates and the disclaimer', () => {
    expect(unfolded).toContain('Expected first charge: 2026-01-04.');
    expect(unfolded).toContain('Last free day (estimated): 2026-01-03.');
    expect(unfolded).toContain('Your provider may calculate the end date differently');
  });

  it('keeps every line within 75 octets', () => {
    const encoder = new TextEncoder();
    for (const line of ics.split('\r\n')) expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
  });

  it('names the file after the charge date', () => {
    expect(reminderFileName(trial)).toBe('trial-reminder-2026-01-04.ics');
  });
});

describe('ICS text helpers', () => {
  it('escapes special characters', () => {
    expect(escapeIcsText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
  });

  it('folds long lines without splitting multibyte characters', () => {
    const folded = foldIcsLine(`SUMMARY:${'é'.repeat(80)}`);
    expect(folded.replace(/\r\n /g, '')).toBe(`SUMMARY:${'é'.repeat(80)}`);
    const encoder = new TextEncoder();
    for (const line of folded.split('\r\n')) expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
  });
});
