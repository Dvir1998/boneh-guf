import { EX_BY_ID } from '../content/exercises';
import { MUSCLES, MUSCLE_IDS } from '../content/muscles';
import type { MuscleId } from '../content/types';
import { DAY, HOUR, type Session } from './model';

/** Fatigue that takes a muscle from fully fresh to 0% readiness. */
export const CAPACITY = 6;

function zero(): Record<MuscleId, number> {
  return Object.fromEntries(MUSCLE_IDS.map((m) => [m, 0])) as Record<MuscleId, number>;
}

/** Calls fn(muscle, load) for every completed set: primary muscles 1, secondary 0.5. */
export function forEachSet(s: Session, fn: (m: MuscleId, load: number) => void) {
  for (const se of s.exercises) {
    const ex = EX_BY_ID[se.exerciseId];
    if (!ex) continue;
    const done = se.sets.filter((x) => x.done).length;
    if (!done) continue;
    for (const m of ex.primary) fn(m, done);
    for (const m of ex.secondary) fn(m, done * 0.5);
  }
}

/** 0..1 per muscle. Fatigue decays linearly: 72h for big muscles, 48h for small. */
export function readiness(sessions: Session[], now: number): Record<MuscleId, number> {
  const fatigue = zero();
  for (const s of sessions) {
    const t = s.end ?? s.start;
    const hours = (now - t) / HOUR;
    if (hours < 0 || hours > 72) continue;
    forEachSet(s, (m, load) => {
      const window = MUSCLES[m].big ? 72 : 48;
      fatigue[m] += load * Math.max(0, 1 - hours / window);
    });
  }
  const out = zero();
  for (const m of MUSCLE_IDS) out[m] = Math.max(0, Math.min(1, 1 - fatigue[m] / CAPACITY));
  return out;
}

/** Hard sets per muscle in the last 7 days (primary 1, secondary 0.5). */
export function weeklySets(sessions: Session[], now: number): Record<MuscleId, number> {
  const out = zero();
  for (const s of sessions) {
    if (now - s.start > 7 * DAY || s.start > now) continue;
    forEachSet(s, (m, load) => { out[m] += load; });
  }
  return out;
}

/** Number of consecutive calendar days (ending today or yesterday) with a non-light session. */
export function consecutiveDays(sessions: Session[], now: number): number {
  const key = (t: number) => new Date(t).toDateString();
  const days = new Set(sessions.filter((s) => !s.light && s.exercises.some((e) => e.sets.some((x) => x.done))).map((s) => key(s.start)));
  let n = 0;
  let d = now;
  if (!days.has(key(d))) d -= DAY;
  while (days.has(key(d))) { n++; d -= DAY; }
  return n;
}

/** Hours from now until muscle m reaches `threshold` readiness (0 if it already has). Capped at 72. */
export function hoursUntilReady(sessions: Session[], now: number, m: MuscleId, threshold = 0.8): number {
  for (let h = 0; h <= 72; h++) {
    if (readiness(sessions, now + h * HOUR)[m] >= threshold) return h;
  }
  return 72;
}

/** Most recent time m was trained (as primary or secondary), with how many sets it got then. */
export function lastTrained(sessions: Session[], m: MuscleId): { at: number; sets: number } | null {
  let best: { at: number; sets: number } | null = null;
  for (const s of sessions) {
    let sets = 0;
    forEachSet(s, (mm, load) => { if (mm === m) sets += load; });
    const at = s.end ?? s.start;
    if (sets > 0 && (!best || at > best.at)) best = { at, sets };
  }
  return best;
}
