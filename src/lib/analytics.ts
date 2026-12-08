// Anonymous usage counting with GoatCounter: no cookies, no personal data, no consent banner.
// Counts the visit (and where it came from, e.g. ?ref=ig) plus a handful of key actions.
// Runs only on the live site, so local builds, QA and tests never send anything.

export const GC_ENDPOINT = 'https://boneh-guf.goatcounter.com/count';
const GC_SCRIPT = 'https://gc.zgo.at/count.js';

export type EventName = 'onboarding-done' | 'workout-start' | 'quick-workout' | 'workout-finish' | 'install' | 'restore-onboarding';

export const EVENT_TITLE: Record<EventName, string> = {
  'onboarding-done': 'סיים הרשמה',
  'workout-start': 'התחיל אימון',
  'quick-workout': 'התחיל אימון מהיר',
  'workout-finish': 'סיים אימון',
  install: 'התקין למסך הבית',
  'restore-onboarding': 'עבר מטלפון אחר',
};

type GoatCounter = { count?: (v: { path: string; title?: string; event?: boolean }) => void };
declare global {
  interface Window { goatcounter?: GoatCounter }
}

/** Only the published site is counted. */
export function isTrackable(host: string): boolean {
  return host === 'dvir1998.github.io';
}

const pending: EventName[] = [];

function send(name: EventName) {
  window.goatcounter?.count?.({ path: name, title: EVENT_TITLE[name], event: true });
}

export function initAnalytics() {
  if (typeof window === 'undefined' || !isTrackable(location.hostname)) return;
  if (document.querySelector('script[data-goatcounter]')) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = GC_SCRIPT;
  s.dataset.goatcounter = GC_ENDPOINT;
  s.onload = () => pending.splice(0).forEach(send);
  document.head.appendChild(s);
  window.addEventListener('appinstalled', () => track('install'));
}

export function track(name: EventName) {
  if (typeof window === 'undefined' || !isTrackable(location.hostname)) return;
  if (window.goatcounter?.count) send(name);
  else if (pending.length < 20) pending.push(name);
}
