// Studio Na'im's live classes for one branch: through our server (shared 5-minute cache), straight from the studio's
// timetable if the server is down, and the last good list on the phone when there is no connection at all.
import { useEffect, useState } from 'react';
import type { ClassKind, NaimClass } from '../engine/classes';

export const CLASSES_URL = 'https://boneh-guf-server.vercel.app/api/classes';
const DIRECT = 'https://timetable.naim.org.il/api/apps/69bc10704d19f6368fcacf20/entities/ScheduleClass';
export const TIMETABLE = 'https://timetable.naim.org.il';

export const BRANCHES: { id: number; he: string; city: string }[] = [
  { id: 21511, he: 'פתח תקווה · ארלוזורוב', city: 'פתח תקווה' },
  { id: 13985, he: 'תל אביב · אבן גבירול', city: 'תל אביב' },
  { id: 13979, he: 'תל אביב · ידידיה פרנקל', city: 'תל אביב' },
  { id: 13986, he: 'תל אביב · מזא״ה', city: 'תל אביב' },
  { id: 13984, he: 'תל אביב · מנדלי', city: 'תל אביב' },
  { id: 13983, he: 'תל אביב · רוטשילד', city: 'תל אביב' },
  { id: 13961, he: 'תל אביב · סלמה', city: 'תל אביב' },
  { id: 18629, he: 'יפו · מרגוזה', city: 'תל אביב' },
  { id: 13980, he: 'יפו · בן גמליאל', city: 'תל אביב' },
  { id: 13988, he: 'רמת גן · ביאליק', city: 'רמת גן' },
  { id: 13989, he: 'רמת גן · בדנר', city: 'רמת גן' },
  { id: 18013, he: 'רמת גן · סוקולוב', city: 'רמת גן' },
  { id: 17212, he: 'רמת השרון · סוקולוב', city: 'רמת השרון' },
  { id: 13987, he: 'חיפה · עיר תחתית', city: 'חיפה' },
  { id: 17577, he: 'חיפה · בת גלים', city: 'חיפה' },
];
export const branchOf = (id: number) => BRANCHES.find((b) => b.id === id) ?? BRANCHES[0];

/* ---------- the person's choices (on the phone only) ---------- */
const K = 'sn-classes';
export interface ClassPrefs { branch: number; member?: boolean; favorites: string[]; booked: Partial<Record<ClassKind, number>> }
export function getPrefs(): ClassPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(K) || '{}');
    return { branch: BRANCHES.some((b) => b.id === p.branch) ? p.branch : 21511, member: typeof p.member === 'boolean' ? p.member : undefined, favorites: Array.isArray(p.favorites) ? p.favorites.slice(0, 50) : [], booked: p.booked && typeof p.booked === 'object' ? p.booked : {} };
  } catch { return { branch: 21511, favorites: [], booked: {} }; }
}
export function setPrefs(patch: Partial<ClassPrefs>): ClassPrefs {
  const next = { ...getPrefs(), ...patch };
  try { localStorage.setItem(K, JSON.stringify(next)); } catch { /* private mode */ }
  window.dispatchEvent(new Event('sn-classes'));
  return next;
}
export function usePrefs(): ClassPrefs {
  const [p, setP] = useState(getPrefs);
  useEffect(() => { const f = () => setP(getPrefs()); window.addEventListener('sn-classes', f); return () => window.removeEventListener('sn-classes', f); }, []);
  return p;
}

/* ---------- loading ---------- */
const ilDate = (add = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + add * 864e5));
const hm = (x: unknown) => (typeof x === 'string' && /^\d{1,2}:\d{2}$/.test(x) ? x.padStart(5, '0') : null);
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x) : 0);
/** Same cleaning as the server, for the direct fallback. */
function clean(rows: unknown): NaimClass[] {
  if (!Array.isArray(rows)) return [];
  const out: NaimClass[] = [];
  for (const r of rows as Record<string, unknown>[]) {
    const start = hm(r?.start_time), end = hm(r?.end_time);
    if (!r || !r.schedule_id || !start || !end || typeof r.date !== 'string' || typeof r.session_name !== 'string') continue;
    out.push({ id: Math.round(r.schedule_id as number), name: r.session_name.trim(), date: r.date, start, end, coach: typeof r.coach_name === 'string' ? r.coach_name.trim() : '', max: num(r.max_participants), booked: num(r.registration_count), wait: num(r.waiting_list_count), cancelled: r.is_cancelled === true, branch: typeof r.location_name === 'string' ? r.location_name : '' });
  }
  return out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}
const valid = (list: unknown): list is NaimClass[] => Array.isArray(list) && list.every((c) => c && typeof c.id === 'number' && typeof c.start === 'string' && typeof c.date === 'string');

async function withTimeout(url: string, init: RequestInit = {}, ms = 9000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try { return await fetch(url, { ...init, signal: ctrl.signal }); } finally { clearTimeout(t); }
}

export interface ClassesResult { classes: NaimClass[]; updated: number; offline?: boolean }
const cacheKey = (loc: number) => `sn-classes-${loc}`;

export async function loadClasses(loc: number): Promise<ClassesResult> {
  try {
    const r = await withTimeout(`${CLASSES_URL}?loc=${loc}&days=8`);
    if (r.ok) {
      const j = await r.json();
      if (valid(j.classes)) return keep(loc, { classes: j.classes, updated: Date.parse(j.updated) || Date.now() });
    }
  } catch { /* try the studio directly */ }
  try {
    const q = encodeURIComponent(JSON.stringify({ date: { $gte: ilDate(0), $lte: ilDate(7) }, location_id: loc }));
    const r = await withTimeout(`${DIRECT}?q=${q}&sort=date&limit=400`, { headers: { 'X-App-Id': '69bc10704d19f6368fcacf20' } });
    if (r.ok) return keep(loc, { classes: clean(await r.json()), updated: Date.now() });
  } catch { /* fall back to the phone's copy */ }
  try {
    const old = JSON.parse(localStorage.getItem(cacheKey(loc)) || 'null');
    if (old && valid(old.classes) && Date.now() - old.updated < 24 * 3600_000) return { ...old, offline: true };
  } catch { /* */ }
  throw new Error('classes');
}
function keep(loc: number, r: ClassesResult): ClassesResult {
  try { localStorage.setItem(cacheKey(loc), JSON.stringify(r)); } catch { /* */ }
  return r;
}

/** Live classes of a branch, refreshed every 5 minutes while shown. */
export function useClasses(loc: number, enabled = true): { data: ClassesResult | null; error: boolean; loading: boolean; reload: () => void } {
  const fresh = (l: number): ClassesResult | null => {
    try { const o = JSON.parse(localStorage.getItem(cacheKey(l)) || 'null'); return o && valid(o.classes) && Date.now() - o.updated < 10 * 60_000 ? o : null; } catch { return null; }
  };
  const [data, setData] = useState<ClassesResult | null>(() => fresh(loc));
  const [shownLoc, setShownLoc] = useState(loc);
  // another branch: never show the previous branch's classes while the new ones load
  if (shownLoc !== loc) { setShownLoc(loc); setData(fresh(loc)); }
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setLoading(true); setError(false);
    loadClasses(loc).then((r) => { if (live) setData(r); }).catch(() => { if (live) { setError(true); setData(null); } }).finally(() => { if (live) setLoading(false); });
    const t = setInterval(() => setTick((x) => x + 1), 5 * 60_000);
    return () => { live = false; clearInterval(t); };
  }, [loc, enabled, tick]);
  return { data, error, loading, reload: () => setTick((x) => x + 1) };
}
