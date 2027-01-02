// What the camera coach corrected last time in each exercise, kept on the phone: the lesson on the exercise page opens on it,
// and a clean set clears it.
const KEY = 'sn-fixes';
type Mem = Record<string, { cue: string; at: number; times: number }>;
const read = (): Mem => { try { const j = JSON.parse(localStorage.getItem(KEY) || '{}'); return j && typeof j === 'object' ? j : {}; } catch { return {}; } };
const write = (m: Mem) => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* private mode */ } };

export const lastFix = (spec: string): { cue: string; times: number } | null => read()[spec] ?? null;

/** After a set: remember its main mistake; five clean reps or more forget the old one. Returns the mistake that is now behind them. */
export function rememberSet(spec: string, s: { reps: number; clean: number | null; topFix: string | null }, now = Date.now()): string | null {
  const m = read(), old = m[spec];
  if (s.topFix) { m[spec] = { cue: s.topFix, at: now, times: old?.cue === s.topFix ? old.times + 1 : 1 }; write(m); return null; }
  if (old && s.reps >= 5 && s.clean === s.reps) { delete m[spec]; write(m); return old.cue; }
  return null;
}
