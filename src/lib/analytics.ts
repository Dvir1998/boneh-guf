// Anonymous usage counting: no cookies, no personal data, no consent banner.
// Counts the visit (and where it came from, e.g. ?ref=ig) plus a handful of key actions.
// Two counters: GoatCounter, and our own server (daily totals per channel, see /api/stats).
// Runs only on the live site, so local builds, QA and tests never send anything.

export const GC_ENDPOINT = 'https://boneh-guf.goatcounter.com/count';
const GC_SCRIPT = 'https://gc.zgo.at/count.js';

export type EventName = 'backup-on' | 'ai-photo' | 'onboarding-done' | 'workout-start' | 'quick-workout' | 'workout-finish' | 'install' | 'restore-onboarding';

export const EVENT_TITLE: Record<EventName, string> = {
  'backup-on': 'הפעיל גיבוי לענן',
  'ai-photo': 'צילם ארוחה',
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

export const HIT_URL = 'https://boneh-guf-server.vercel.app/api/hit';
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

/** The channel tag of the link that brought this person (?ref=ig / ?src= / ?utm_source=), remembered on first visit. */
export function channelFrom(search: string): string | null {
  const q = new URLSearchParams(search);
  const v = (q.get('ref') || q.get('src') || q.get('utm_source') || '').toLowerCase().trim();
  return /^[a-z0-9_-]{1,24}$/.test(v) ? v : null;
}

function beacon(e: string) {
  const url = `${HIT_URL}?e=${encodeURIComponent(e)}&s=${encodeURIComponent(ls.get('sn-src') || 'direct')}`;
  try { if (navigator.sendBeacon?.(url)) return; } catch { /* fall through */ }
  fetch(url, { method: 'POST', mode: 'no-cors', keepalive: true }).catch(() => {});
}

const standalone = () => matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** First visit / install / one open per day — each phone counts itself once, nothing identifies it. */
async function countVisit(hasProfile: () => Promise<boolean>) {
  const ch = channelFrom(location.search);
  if (ch && !ls.get('sn-src')) ls.set('sn-src', ch);
  if (standalone()) {
    if (!ls.get('sn-inst')) { ls.set('sn-inst', '1'); ls.set('sn-seen', '1'); beacon('install'); }
  } else if (!ls.get('sn-seen')) {
    ls.set('sn-seen', '1');
    beacon((await hasProfile().catch(() => false)) ? 'old' : 'new');
  }
  const today = new Date().toISOString().slice(0, 10);
  if (ls.get('sn-open') !== today) { ls.set('sn-open', today); beacon('open'); }
}

function send(name: EventName) {
  window.goatcounter?.count?.({ path: name, title: EVENT_TITLE[name], event: true });
}

export function initAnalytics(hasProfile: () => Promise<boolean> = async () => false) {
  if (typeof window === 'undefined' || !isTrackable(location.hostname)) return;
  void countVisit(hasProfile);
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
  beacon(name);
  if (window.goatcounter?.count) send(name);
  else if (pending.length < 20) pending.push(name);
}
