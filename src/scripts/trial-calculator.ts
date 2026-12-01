import { buildReminderIcs, REMINDER_CHOICES, reminderDate, reminderFileName } from '../lib/calendar-file';
import { track } from '../lib/analytics';
import {
  calculateTrial,
  daysBetween,
  durationBucket,
  formatDisplayDate,
  todayDateOnly,
  validateTrialInput,
  type TrialInputErrors,
  type TrialResult,
} from '../lib/date-only';

const FIELD_IDS = { startDate: 'start-date', durationDays: 'duration-days' } as const;
const URL_PARAMS = { startDate: 'start', durationDays: 'days', reminder: 'remind' } as const;
const DEFAULT_REMINDER = String(REMINDER_CHOICES[0].value);

function query<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`TrialClock: missing element ${selector}`);
  return element;
}

function describeCountdown(target: string, today: string): string {
  const days = daysBetween(today, target);
  if (days === 0) return 'That is today.';
  if (days === 1) return 'That is tomorrow.';
  if (days > 1) return `That is in ${days} days.`;
  if (days === -1) return 'That was yesterday.';
  return `That was ${-days} days ago.`;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.append(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    textarea.remove();
    return copied;
  }
}

export function initTrialCalculator(root: HTMLElement): void {
  const form = query<HTMLFormElement>(root, '[data-form]');
  const startInput = query<HTMLInputElement>(root, `#${FIELD_IDS.startDate}`);
  const durationInput = query<HTMLInputElement>(root, `#${FIELD_IDS.durationDays}`);
  const errorSummary = query<HTMLElement>(root, '[data-error-summary]');
  const errorList = query<HTMLUListElement>(root, '[data-error-list]');
  const emptyState = query<HTMLElement>(root, '[data-result-empty]');
  const filledState = query<HTMLElement>(root, '[data-result-filled]');
  const announcer = query<HTMLElement>(root, '[data-result-announcer]');
  const reminderSelect = query<HTMLSelectElement>(root, '[data-reminder]');
  const status = query<HTMLElement>(root, '[data-status]');
  const presetButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-preset]')];

  let current: TrialResult | null = null;
  let statusTimer: number | undefined;

  const inputs = { startDate: startInput, durationDays: durationInput };

  function setStatus(message: string): void {
    status.textContent = message;
    window.clearTimeout(statusTimer);
    statusTimer = window.setTimeout(() => (status.textContent = ''), 4000);
  }

  function syncPresets(): void {
    for (const button of presetButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.preset === durationInput.value.trim()));
    }
  }

  function clearErrors(): void {
    errorSummary.hidden = true;
    errorList.replaceChildren();
    for (const [field, input] of Object.entries(inputs)) {
      input.removeAttribute('aria-invalid');
      const message = query<HTMLElement>(root, `#${FIELD_IDS[field as keyof typeof FIELD_IDS]}-error`);
      message.hidden = true;
      message.textContent = '';
    }
  }

  function showErrors(errors: TrialInputErrors): void {
    clearErrors();
    for (const field of ['startDate', 'durationDays'] as const) {
      const text = errors[field];
      if (!text) continue;
      const id = FIELD_IDS[field];
      inputs[field].setAttribute('aria-invalid', 'true');
      const message = query<HTMLElement>(root, `#${id}-error`);
      message.textContent = text;
      message.hidden = false;

      const link = document.createElement('a');
      link.href = `#${id}`;
      link.textContent = text;
      link.addEventListener('click', (event) => {
        event.preventDefault();
        inputs[field].focus();
      });
      const item = document.createElement('li');
      item.append(link);
      errorList.append(item);
    }
    errorSummary.hidden = false;
    errorSummary.focus();
  }

  function clearResult(): void {
    current = null;
    filledState.hidden = true;
    emptyState.hidden = false;
    announcer.textContent = '';
    status.textContent = '';
  }

  function renderResult(result: TrialResult): void {
    current = result;
    const set = (field: string, text: string) => {
      query<HTMLElement>(filledState, `[data-field="${field}"]`).textContent = text;
    };
    set('startDate', formatDisplayDate(result.startDate));
    set('lastFreeDay', formatDisplayDate(result.lastFreeDay));
    set('expectedFirstChargeDate', formatDisplayDate(result.expectedFirstChargeDate));
    set('countdown', describeCountdown(result.expectedFirstChargeDate, todayDateOnly()));
    emptyState.hidden = true;
    filledState.hidden = false;
    announcer.textContent = `Last free day: ${formatDisplayDate(result.lastFreeDay)}. Expected first charge: ${formatDisplayDate(result.expectedFirstChargeDate)}.`;
  }

  // Trial details live in the URL fragment, which browsers never send to the server or in the Referer header.
  function shareUrl(result: TrialResult): string {
    const params = new URLSearchParams();
    params.set(URL_PARAMS.startDate, result.startDate);
    params.set(URL_PARAMS.durationDays, String(result.durationDays));
    if (reminderSelect.value !== DEFAULT_REMINDER) params.set(URL_PARAMS.reminder, reminderSelect.value);
    const url = new URL(window.location.pathname, window.location.origin);
    url.hash = params.toString();
    return url.href;
  }

  function updateUrl(result: TrialResult | null): void {
    const url = result ? shareUrl(result) : window.location.pathname;
    window.history.replaceState(null, '', url);
  }

  function applyUrlParams(): void {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const sharedStart = params.get(URL_PARAMS.startDate);
    const sharedDays = params.get(URL_PARAMS.durationDays);
    const sharedReminder = params.get(URL_PARAMS.reminder);
    if (sharedStart === null && sharedDays === null) {
      if (window.location.hash !== '' && current) {
        // An in-page anchor (e.g. the skip link) replaced the trial fragment; restore it.
        updateUrl(current);
        return;
      }
      if (window.location.hash === '' && current) {
        // Navigated back from a trial fragment (e.g. a shared link); drop its stale result.
        startInput.value = '';
        durationInput.value = '';
        reminderSelect.value = DEFAULT_REMINDER;
        clearErrors();
        clearResult();
      }
      syncPresets();
      return;
    }
    reminderSelect.value =
      sharedReminder && REMINDER_CHOICES.some((choice) => String(choice.value) === sharedReminder)
        ? sharedReminder
        : DEFAULT_REMINDER;
    startInput.value = sharedStart ?? '';
    durationInput.value = sharedDays ?? '';
    calculate({ fromUser: false });
    syncPresets();
  }

  function calculate({ fromUser }: { fromUser: boolean }): void {
    const validation = validateTrialInput(startInput.value, durationInput.value);
    if (!validation.ok) {
      clearResult();
      updateUrl(null);
      if (fromUser) {
        showErrors(validation.errors);
        track('validation_error', { fields: Object.keys(validation.errors).join(',') });
      }
      return;
    }
    clearErrors();
    const result = calculateTrial(validation.value);
    renderResult(result);
    updateUrl(result);
    if (fromUser) track('calculator_submit', { duration_bucket: durationBucket(result.durationDays) });
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    calculate({ fromUser: true });
  });

  form.addEventListener('reset', () => {
    window.setTimeout(() => {
      clearErrors();
      clearResult();
      reminderSelect.value = DEFAULT_REMINDER;
      syncPresets();
      updateUrl(null);
      startInput.focus();
    });
  });

  durationInput.addEventListener('input', syncPresets);

  for (const button of presetButtons) {
    button.addEventListener('click', () => {
      durationInput.value = button.dataset.preset ?? '';
      syncPresets();
      if (startInput.value) calculate({ fromUser: true });
      else durationInput.focus();
    });
  }

  query<HTMLButtonElement>(root, '[data-action="today"]').addEventListener('click', () => {
    startInput.value = todayDateOnly();
    if (durationInput.value) calculate({ fromUser: true });
    else durationInput.focus();
  });

  reminderSelect.addEventListener('change', () => {
    if (current) updateUrl(current);
  });

  query<HTMLButtonElement>(root, '[data-action="calendar"]').addEventListener('click', () => {
    if (!current) return;
    const daysBeforeCharge = Number(reminderSelect.value);
    const ics = buildReminderIcs({ trial: current, daysBeforeCharge });
    const blobUrl = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = reminderFileName(current);
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    setStatus(`Reminder for ${formatDisplayDate(reminderDate(current, daysBeforeCharge))} downloaded. Open the file to add it to your calendar.`);
    track('calendar_download', { reminder_days_before: daysBeforeCharge });
  });

  query<HTMLButtonElement>(root, '[data-action="copy"]').addEventListener('click', async () => {
    if (!current) return;
    const text = [
      `Free trial: ${current.durationDays} days starting ${formatDisplayDate(current.startDate)}`,
      `Last free day (estimated): ${formatDisplayDate(current.lastFreeDay)}`,
      `Expected first charge (estimated): ${formatDisplayDate(current.expectedFirstChargeDate)}`,
      'Confirm the exact date with your provider.',
      shareUrl(current),
    ].join('\n');
    setStatus((await copyText(text)) ? 'Results copied to clipboard.' : 'Could not copy. Select the dates and copy them manually.');
    track('share_click', { method: 'copy_results' });
  });

  query<HTMLButtonElement>(root, '[data-action="share"]').addEventListener('click', async () => {
    if (!current) return;
    const url = shareUrl(current);
    track('share_click', { method: typeof navigator.share === 'function' ? 'native' : 'copy_link' });
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'My free trial dates', url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    setStatus((await copyText(url)) ? 'Share link copied to clipboard.' : `Copy this link: ${url}`);
  });

  window.addEventListener('hashchange', applyUrlParams);
  query<HTMLButtonElement>(root, '[data-submit]').disabled = false;
  applyUrlParams();
}
