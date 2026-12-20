// סט נעים — live class schedule of Studio Na'im, read from the studio's own public timetable (timetable.naim.org.il,
// which syncs from Arbox). One branch at a time, the next days only, cached for 5 minutes so the studio's site gets
// at most one request per branch every 5 minutes however many people open the screen. Nothing is stored.
const SRC = 'https://timetable.naim.org.il/api/apps/69bc10704d19f6368fcacf20/entities/ScheduleClass';
const APP_ID = '69bc10704d19f6368fcacf20';
const ORIGINS = new Set(['https://dvir1998.github.io', 'http://localhost:4173', 'http://localhost:5173']);
// location ids of the studio's branches (as the timetable lists them)
export const BRANCHES = new Set([21511, 13988, 13985, 13979, 18629, 13989, 17212, 13987, 13986, 17577, 13980, 18013, 13961, 13984, 13983]);
const FIELDS = ['schedule_id', 'session_name', 'location_id', 'location_name', 'date', 'start_time', 'end_time', 'max_participants', 'registration_count', 'waiting_list_count', 'coach_name', 'is_cancelled'];
const TTL = 5 * 60_000;
const cache = new Map();

/** YYYY-MM-DD in Israel, `add` days from now. */
export function ilDate(add = 0, now = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now + add * 864e5));
}
const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x) : 0);
const hm = (x) => (typeof x === 'string' && /^\d{1,2}:\d{2}$/.test(x) ? x.padStart(5, '0') : null);

/** The timetable's rows → small clean classes; anything malformed is dropped. */
export function cleanClasses(rows) {
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const r of rows) {
    const start = hm(r?.start_time), end = hm(r?.end_time);
    if (!r || !r.schedule_id || !start || !end || typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || typeof r.session_name !== 'string') continue;
    out.push({
      id: Math.round(r.schedule_id), name: r.session_name.trim().slice(0, 80), date: r.date, start, end,
      coach: typeof r.coach_name === 'string' ? r.coach_name.trim().slice(0, 60) : '',
      max: num(r.max_participants), booked: num(r.registration_count), wait: num(r.waiting_list_count),
      cancelled: r.is_cancelled === true, branch: typeof r.location_name === 'string' ? r.location_name.trim() : '',
    });
  }
  out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  return out;
}

async function load(loc, days) {
  const key = `${loc}:${days}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.body;
  const q = encodeURIComponent(JSON.stringify({ date: { $gte: ilDate(0), $lte: ilDate(days - 1) }, location_id: loc }));
  const url = `${SRC}?q=${q}&sort=date&limit=400&fields=${FIELDS.join(',')}`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 9000);
  try {
    const r = await fetch(url, { headers: { 'X-App-Id': APP_ID, Accept: 'application/json' }, signal: ctrl.signal });
    if (!r.ok) throw new Error(`source ${r.status}`);
    const body = { loc, updated: new Date().toISOString(), classes: cleanClasses(await r.json()) };
    cache.set(key, { at: Date.now(), body });
    if (cache.size > 60) cache.delete(cache.keys().next().value);
    return body;
  } catch (e) {
    if (hit) return { ...hit.body, stale: true }; // the last good copy beats an error
    throw e;
  } finally { clearTimeout(t); }
}

export default async function handler(req, res) {
  const origin = req.headers.origin;
  if (origin && ORIGINS.has(origin)) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Methods', 'GET'); return res.status(204).end(); }
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' });
  const loc = Number(req.query.loc);
  const days = Math.max(1, Math.min(14, Number(req.query.days) || 8));
  if (!BRANCHES.has(loc)) return res.status(400).json({ error: 'branch' });
  try {
    const body = await load(loc, days);
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json(body);
  } catch {
    return res.status(502).json({ error: 'source' });
  }
}
