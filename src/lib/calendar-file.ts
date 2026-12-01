import { addDays, daysBetween, type DateOnly, type TrialResult } from './date-only';

export interface ReminderOptions {
  trial: TrialResult;
  /** How many days before the expected first charge the reminder should appear. */
  daysBeforeCharge: number;
  now?: Date;
  uid?: string;
}

export const REMINDER_CHOICES = [
  { value: 1, label: 'On the last free day' },
  { value: 2, label: '2 days before the first charge' },
  { value: 3, label: '3 days before the first charge' },
  { value: 7, label: '1 week before the first charge' },
] as const;

/** Reminder date, never earlier than the trial start date. */
export function reminderDate(trial: TrialResult, daysBeforeCharge: number): DateOnly {
  const candidate = addDays(trial.expectedFirstChargeDate, -daysBeforeCharge);
  return daysBetween(trial.startDate, candidate) < 0 ? trial.startDate : candidate;
}

function toIcsDate(value: DateOnly): string {
  return value.replaceAll('-', '');
}

function toIcsTimestamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Fold content lines to at most 75 octets, as required by RFC 5545. */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    const limit = chunks.length === 0 ? 75 : 74;
    if (currentBytes + charBytes > limit) {
      chunks.push(current);
      current = '';
      currentBytes = 0;
    }
    current += char;
    currentBytes += charBytes;
  }
  chunks.push(current);
  return chunks.join('\r\n ');
}

function randomUid(): string {
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${id}@trialclock`;
}

export function buildReminderIcs({ trial, daysBeforeCharge, now = new Date(), uid = randomUid() }: ReminderOptions): string {
  const eventDate = reminderDate(trial, daysBeforeCharge);
  const description = [
    `Your ${trial.durationDays}-day free trial started on ${trial.startDate}.`,
    `Last free day (estimated): ${trial.lastFreeDay}.`,
    `Expected first charge: ${trial.expectedFirstChargeDate}.`,
    'Cancel before the charge if you do not want to keep the subscription.',
    'TrialClock assumes the trial starts on the selected date. Your provider may calculate the end date differently, so confirm the exact date with them.',
  ].join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TrialClock//Trial reminder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${toIcsTimestamp(now)}`,
    `DTSTART;VALUE=DATE:${toIcsDate(eventDate)}`,
    `DTEND;VALUE=DATE:${toIcsDate(addDays(eventDate, 1))}`,
    `SUMMARY:${escapeIcsText(`Free trial: expected first charge on ${trial.expectedFirstChargeDate}`)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText('Check your free trial before the first charge')}`,
    'TRIGGER;RELATED=START:PT9H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export function reminderFileName(trial: TrialResult): string {
  return `trial-reminder-${trial.expectedFirstChargeDate}.ics`;
}
