// סט נעים — anonymous counting, by channel. No cookies, no ids, no IPs stored: only daily totals such as
// "new:ig = 14". The phone decides once whether a visit is new (it remembers that it already counted itself).
import { bump, ipKey } from '../lib/sb.js';

export const EVENTS = new Set(['scan-catalog', 'search-catalog', 'scan-shared', 'scan-off', 'scan-ai', 'scan-unknown', 'scan-taught', 'explainer-open', 'explainer-done', 
  'new', 'old', 'open', 'install', 'onboarding-done', 'workout-start', 'quick-workout', 'workout-finish', 'restore-onboarding', 'backup-on', 'ai-photo', 'ai-photo-fix', 'share',
  'classes-open', 'class-book', 'class-trial', 'class-cal', 'timetable-open', 'naim-member', 'naim-nonmember',
  'cam-open', 'cam-set', 'machine-view', 'water', 'food-log', 'plan-start', 'program-own', 'wau', 'mau', 'resto-open', 'resto-menu', 'resto-ai', 'resto-log', 'resto-build', 'move-log', 'piece-taught', 'piece-log', 'fix-view', 'steps-log', 'health-send',
  'ret-d1', 'ret-w1', 'ret-m1', 'os-ios', 'os-android', 'os-other', 'hr-morning', 'hr-noon', 'hr-evening', 'hr-night',
  ...['workout', 'library', 'nutrition', 'progress', 'settings', 'today'].map((t) => `scr-${t}`),
]);

/** A channel tag from a link (?ref=ig): short, lower case, letters/digits/-/_ only. */
export function cleanSrc(v) {
  const s = String(v ?? '').toLowerCase().trim().slice(0, 24);
  return /^[a-z0-9_-]{1,24}$/.test(s) ? s : 'direct';
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST' && req.method !== 'GET') return res.status(405).end();
  const q = req.query || {};
  const ev = String(q.e ?? '');
  if (!EVENTS.has(ev)) return res.status(400).json({ error: 'event' });
  const src = cleanSrc(q.s);
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  // one network can't inflate the numbers: past 300 events a day from one address, quietly ignore
  if ((await bump(ipKey(ip, 'hit'))) > 300) return res.status(204).end();
  await bump(`${ev}:${src}`);
  // which products people scan that nobody taught yet — a barcode is a product id, nothing about the person
  const code = String(q.c ?? '');
  if (ev === 'scan-unknown' && /^\d{8,13}$/.test(code)) await bump(`miss:${code}`);
  return res.status(204).end();
}
