export const SITE_NAME = 'TrialClock';
export const SITE_TAGLINE = 'Free trial end date calculator';

export const NAV_LINKS = [
  { href: '/', label: 'Calculator' },
  { href: '/how-trial-periods-work/', label: 'How trials work' },
  { href: '/free-trial-cancellation-guide/', label: 'Cancellation guide' },
] as const;

export const FOOTER_LINKS = [
  ...NAV_LINKS,
  { href: '/about/', label: 'About' },
  { href: '/privacy/', label: 'Privacy' },
] as const;

export const ASSUMPTION_TEXT =
  'TrialClock assumes the trial starts on the selected date. Your provider may calculate the end date differently.';
