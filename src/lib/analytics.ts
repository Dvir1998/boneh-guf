// Anonymous usage counting: no cookies, no personal data, no consent banner.
// Counts the visit (and where it came from, e.g. ?ref=ig) plus a handful of key actions.
// Two counters: GoatCounter, and our own server (daily totals per channel, see /api/stats).
// Runs only on the live site, so local builds, QA and tests never send anything.

export const GC_ENDPOINT = 'https://boneh-guf.goatcounter.com/count';
const GC_SCRIPT = 'https://gc.zgo.at/count.js';

export type EventName = 'classes-open' | 'class-book' | 'class-trial' | 'class-cal' | 'timetable-open' | 'naim-member' | 'naim-nonmember' |
  'cam-open' | 'cam-set' | 'machine-view' | 'water' | 'food-log' | 'plan-start' | 'program-own' | 'backup-on' | 'ai-photo' | 'ai-photo-fix' | 'onboarding-done' | 'workout-start' | 'quick-workout' | 'workout-finish' | 'install' | 'restore-onboarding' | 'explainer-open' | 'explainer-done' | 'scan-shared' | 'scan-off' | 'scan-ai' | 'scan-unknown' | 'scan-taught' | 'scan-catalog' | 'search-catalog' | 'resto-open' | 'resto-menu' | 'resto-ai' | 'resto-log' | 'resto-build' | 'move-log' | 'steps-log' | 'health-send' | 'piece-taught' | 'piece-log';

export const EVENT_TITLE: Record<EventName, string> = {
  'classes-open': 'פתח את שיעורי הסטודיו',
  'class-book': 'לחץ להרשמה לשיעור (מנוי)',
  'class-trial': 'לחץ לשיעור ניסיון',
  'class-cal': 'הוסיף שיעור ליומן',
  'timetable-open': 'פתח את מערכת השעות',
  'naim-member': 'ענה: מנוי בסטודיו',
  'naim-nonmember': 'ענה: לא מנוי',
  'cam-open': 'הפעיל מאמן מצלמה',
  'cam-set': 'סיים סט עם מאמן מצלמה',
  'machine-view': 'צפה בהסבר מכונה בסטודיו',
  water: 'שתה כוס מים באימון',
  'food-log': 'רשם אוכל (פעם ביום)',
  'plan-start': 'התחיל תהליך אישי',
  'program-own': 'העלה תוכנית משלו',
  'backup-on': 'הפעיל גיבוי לענן',
  'ai-photo': 'צילם ארוחה',
  'ai-photo-fix': 'תיקן צילום ארוחה במילים',
  'onboarding-done': 'סיים הרשמה',
  'workout-start': 'התחיל אימון',
  'quick-workout': 'התחיל אימון מהיר',
  'workout-finish': 'סיים אימון',
  'piece-taught': 'לימד משקל יחידה',
  'piece-log': 'רשם אוכל ביחידות',
  'move-log': 'רשם תנועה חופשית',
  'steps-log': 'הכניס צעדים מהטלפון',
  'health-send': 'שלח תנועה לאפליקציית הבריאות',
  install: 'התקין למסך הבית',
  'restore-onboarding': 'עבר מטלפון אחר',
  'explainer-open': 'פתח סרטון הסבר',
  'explainer-done': 'צפה בסרטון ההסבר עד הסוף',
  'scan-shared': 'סריקה: זוהה מהמאגר',
  'scan-off': 'סריקה: זוהה מ־OFF',
  'scan-ai': 'סריקה: הושלם ב־AI',
  'scan-unknown': 'סריקה: לא זוהה',
  'scan-taught': 'לימד מוצר חדש',
  'scan-catalog': 'סריקה: זוהה מקבצי הרשתות',
  'search-catalog': 'בחר מוצר מהסופר בחיפוש',
  'resto-open': 'פתח "אכלתי במסעדה"',
  'resto-menu': 'קרא תפריט מסעדה',
  'resto-ai': 'חישב ארוחת מסעדה עם AI',
  'resto-log': 'רשם ארוחת מסעדה',
  'resto-build': 'הרכיב מנה בעצמו',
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

function beacon(e: string, extra = '') {
  const url = `${HIT_URL}?e=${encodeURIComponent(e)}&s=${encodeURIComponent(ls.get('sn-src') || 'direct')}${extra}`;
  try { if (navigator.sendBeacon?.(url)) return; } catch { /* fall through */ }
  fetch(url, { method: 'POST', mode: 'no-cors', keepalive: true }).catch(() => {});
}

const standalone = () => matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

const localDay = (d = new Date()) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD on the phone's own clock
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** iPhone / Android / other — from the browser's own description, nothing more. */
export function osOf(ua: string): 'ios' | 'android' | 'other' {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && /Mobile/i.test(ua))) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'other';
}

/** Coming back: the day after the first visit, a week later, a month later — each counted once per phone. */
export function returnEvent(first: string, today: string, sent: (k: string) => boolean): string | null {
  const d = daysBetween(first, today);
  if (d === 1 && !sent('d1')) return 'ret-d1';
  if (d >= 7 && d <= 13 && !sent('w1')) return 'ret-w1';
  if (d >= 28 && d <= 45 && !sent('m1')) return 'ret-m1';
  return null;
}

/** Part of the day a workout ended in. */
export function hourBucket(h: number): string {
  return h >= 5 && h < 11 ? 'hr-morning' : h >= 11 && h < 16 ? 'hr-noon' : h >= 16 && h < 21 ? 'hr-evening' : 'hr-night';
}

/** Which screens people actually open: each screen counted once a day per phone. */
export function trackScreen(tab: string) {
  if (typeof window === 'undefined' || !isTrackable(location.hostname)) return;
  if (!/^[a-z]{3,12}$/.test(tab)) return;
  const k = `sn-scr-${tab}`, today = localDay();
  if (ls.get(k) === today) return;
  ls.set(k, today); beacon(`scr-${tab}`);
}

/** Sunday-based week (Israel), YYYY-MM-DD of that Sunday. */
export function weekOf(day: string): string {
  const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() - d.getDay());
  return d.toLocaleDateString('en-CA');
}

/** Counted at most once per period per phone (per `sub` too, e.g. per exercise): active users, not taps. */
export function trackOnce(name: EventName, period: 'day' | 'ever' = 'day', sub = '') {
  if (typeof window === 'undefined' || !isTrackable(location.hostname)) return;
  const k = `sn-once-${name}${sub ? '-' + sub : ''}`, stamp = period === 'day' ? localDay() : '1';
  if (ls.get(k) === stamp) return;
  ls.set(k, stamp); track(name);
}

/** First visit / install / one open per day — each phone counts itself once, nothing identifies it. */
async function countVisit(hasProfile: () => Promise<boolean>) {
  const ch = channelFrom(location.search);
  if (ch && !ls.get('sn-src')) ls.set('sn-src', ch);
  if (!ls.get('sn-first')) ls.set('sn-first', localDay());
  if (standalone()) {
    if (!ls.get('sn-inst')) { ls.set('sn-inst', '1'); ls.set('sn-seen', '1'); beacon('install'); }
  } else if (!ls.get('sn-seen')) {
    ls.set('sn-seen', '1');
    beacon((await hasProfile().catch(() => false)) ? 'old' : 'new');
  }
  const today = localDay();
  if (ls.get('sn-open') !== today) {
    ls.set('sn-open', today); beacon('open'); beacon(`os-${osOf(navigator.userAgent)}`);
    // active phones: each counts itself once a week and once a month — the "how many use it" numbers
    const wk = weekOf(today), mo = today.slice(0, 7);
    if (ls.get('sn-wau') !== wk) { ls.set('sn-wau', wk); beacon('wau'); }
    if (ls.get('sn-mau') !== mo) { ls.set('sn-mau', mo); beacon('mau'); }
    const r = returnEvent(ls.get('sn-first') || today, today, (k) => !!ls.get(`sn-r-${k}`));
    if (r) { ls.set(`sn-r-${r.slice(4)}`, '1'); beacon(r); }
  }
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

export function track(name: EventName, code?: string) {
  if (typeof window === 'undefined' || !isTrackable(location.hostname)) return;
  beacon(name, code && /^\d{8,13}$/.test(code) ? `&c=${code}` : '');
  if (name === 'workout-finish') beacon(hourBucket(new Date().getHours()));
  if (window.goatcounter?.count) send(name);
  else if (pending.length < 20) pending.push(name);
}
