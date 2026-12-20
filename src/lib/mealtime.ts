import type { FoodEntry } from '../data/db';
import type { Profile, Session } from '../engine/model';
import { dayKey } from '../engine/nutrition';
import { atOn, nutritionDay, type TimingInput } from '../engine/timing';
import { targetsFor } from './nutri';

/** Going out tonight — kept per food day on this phone only. */
const OUT = (day: string) => `sn-out-${day}`;
export function nightOutOf(day: string): { leave: string } | null {
  try { const v = localStorage.getItem(OUT(day)); return v ? JSON.parse(v) : null; } catch { return null; }
}
export function setNightOut(day: string, leave: string | null) {
  try { if (leave) localStorage.setItem(OUT(day), JSON.stringify({ leave })); else localStorage.removeItem(OUT(day)); } catch { /* private mode */ }
}
const prevDay = (day: string) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() - 1); return dayKey(d); };

/** Everything the timing advice needs, from what the app already knows. */
export function timingInput(p: Profile, entries: FoodEntry[], sessions: Session[], active: Session | null, now = Date.now()): TimingInput {
  const day = nutritionDay(now);
  const did = (s: Session) => s.exercises.some((e) => e.sets.some((x) => x.done));
  const ended = sessions.filter((s) => s.end && s.end <= now && now - s.end < 6 * 3600e3 && did(s)).sort((a, b) => b.end! - a.end!)[0];
  const trainedToday = sessions.some((s) => dayKey(s.start) === dayKey(now) && did(s));
  const planned = !trainedToday && !active && p.trainDays?.includes(new Date(now).getDay()) && p.remindAt?.workout ? atOn(day, p.remindAt.workout) : undefined;
  const out = nightOutOf(day);
  const y = nightOutOf(prevDay(day));
  return {
    now, wake: p.wakeAt, sleep: p.sleepAt, targets: targetsFor(p), weightKg: p.weightKg, goal: p.goal,
    entries: entries.map((e) => ({ at: e.at, macros: e.macros, name: e.name, alc: e.alc })),
    workout: { activeSince: active?.start, lastEnd: ended?.end, plannedAt: planned },
    nightOut: out ? { leaveAt: atOn(day, out.leave) } : null,
    outYesterday: !!y,
  };
}
