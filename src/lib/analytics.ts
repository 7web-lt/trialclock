export type AnalyticsEvent = 'calculator_submit' | 'calendar_download' | 'share_click' | 'validation_error';

type Params = Record<string, string | number>;

declare global {
  interface Window {
    gtag?: (command: 'event', name: string, params?: Params) => void;
  }
}

/**
 * Sends an event only if a consent-aware gtag has been installed on the page.
 * Never pass user-entered dates or free text here.
 */
export function track(event: AnalyticsEvent, params: Params = {}): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  window.gtag('event', event, params);
}
