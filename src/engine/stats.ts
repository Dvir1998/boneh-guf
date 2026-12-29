import { EX_BY_ID } from '../content/exercises';
import type { Exercise, MuscleId } from '../content/types';
import { DAY, isWorkout, type Session, type SetLog } from './model';
import { e1rm } from './progression';
import { forEachSet } from './recovery';

export type Metric = 'e1rm' | 'weight' | 'volume' | 'reps';
export const METRIC_HE: Record<Metric, string> = { e1rm: 'כוח משוער (1RM)', weight: 'משקל שיא', volume: 'נפח', reps: 'חזרות שיא' };
export const METRIC_SHORT: Record<Metric, string> = { e1rm: 'כוח 1RM', weight: 'משקל', volume: 'נפח', reps: 'חזרות' };

export interface Point { t: number; e1rm: number; weight: number; volume: number; reps: number; pr: boolean }

const done = (sets: SetLog[]) => sets.filter((s) => s.done);

/** One point per session that included the exercise, oldest first. `pr` marks a new best 1RM estimate. */
export function exerciseSeries(sessions: Session[], id: string): Point[] {
  let best = 0;
  const ex = EX_BY_ID[id];
  const help = !!ex?.assist && ex.track === 'weight';
  return [...sessions].sort((a, b) => a.start - b.start).flatMap((s) => {
    const sets = done(s.exercises.filter((e) => e.exerciseId === id && !e.est).flatMap((e) => e.sets));
    if (!sets.length) return [];
    const p = {
      t: s.start,
      e1rm: Math.max(...sets.map((x) => e1rm(x, ex))),
      weight: help ? Math.min(...sets.map((x) => x.weight ?? 0)) : Math.max(...sets.map((x) => x.weight ?? 0)),
      volume: help ? 0 : sets.reduce((a, x) => a + Math.max(0, x.weight ?? 0) * x.reps, 0),
      reps: Math.max(...sets.map((x) => x.reps)),
    };
    const pr = best > 0 && p.e1rm > best + 1e-9;
    best = Math.max(best, p.e1rm);
    return [{ ...p, pr }];
  });
}

export interface PR { id: string; weight?: number; reps: number; e1rm: number; at: number; isNew: boolean; sessions: number }

/** Best set ever per exercise (by estimated 1RM), newest PRs first. "New" = set in the last 7 days and beat an older best. */
export function personalRecords(sessions: Session[], now = Date.now()): PR[] {
  const ids = [...new Set(sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId)))];
  return ids.flatMap((id) => {
    const series = exerciseSeries(sessions, id);
    if (!series.length) return [];
    const ex = EX_BY_ID[id];
    let bestSet: SetLog | null = null, at = 0, bestV = -1;
    for (const s of [...sessions].sort((a, b) => a.start - b.start)) {
      for (const x of done(s.exercises.filter((e) => e.exerciseId === id && !e.est).flatMap((e) => e.sets))) {
        if (e1rm(x, ex) > bestV + 1e-9) { bestV = e1rm(x, ex); bestSet = x; at = s.start; }
      }
    }
    const isNew = now - at < 7 * DAY && series.some((p) => p.pr && p.t === at);
    return [{ id, weight: bestSet!.weight, reps: bestSet!.reps, e1rm: bestV, at, isNew, sessions: series.length }];
  }).sort((a, b) => Number(b.isNew) - Number(a.isNew) || b.sessions - a.sessions);
}

/** Is this set a new all-time best for the exercise (beats history and earlier sets today)? Needs some history. */
export function isLivePR(history: SetLog[][], todaySoFar: SetLog[], set: SetLog, ex?: Exercise | null): boolean {
  const prev = history.flat().filter((s) => s.done);
  if (!prev.length || !set.reps) return false;
  const v = (x: SetLog) => e1rm(x, ex);
  const best = Math.max(...prev.map(v), ...todaySoFar.filter((s) => s.done).map(v));
  return v(set) > best + 1e-9;
}

export interface WeekStats { workouts: number; sets: number; volume: number; minutes: number }

/** Totals for the 7-day window ending `weeksAgo` weeks before now. */
export function weekStats(sessions: Session[], now: number, weeksAgo = 0): WeekStats {
  const end = now - weeksAgo * 7 * DAY, start = end - 7 * DAY;
  const w = sessions.filter((s) => s.start > start && s.start <= end && !s.light);
  return {
    workouts: w.filter(isWorkout).length,
    sets: w.reduce((a, s) => a + s.exercises.reduce((b, e) => b + done(e.sets).length, 0), 0),
    volume: Math.round(w.reduce((a, s) => a + s.exercises.reduce((b, e) => b + done(e.sets).reduce((c, x) => c + Math.max(0, x.weight ?? 0) * x.reps, 0), 0), 0)),
    minutes: w.reduce((a, s) => a + (s.end ? Math.round((s.end - s.start) / 60000) : 0), 0),
  };
}

/** Day-of-month numbers with at least one finished workout in that month. */
export function trainedDays(sessions: Session[], year: number, month: number): Set<number> {
  const out = new Set<number>();
  for (const s of sessions) {
    const d = new Date(s.start);
    if (d.getFullYear() === year && d.getMonth() === month && s.exercises.some((e) => e.sets.some((x) => x.done))) out.add(d.getDate());
  }
  return out;
}

export type Group = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core';
export const GROUP_HE: Record<Group, string> = { chest: 'חזה', back: 'גב', shoulders: 'כתפיים', arms: 'ידיים', legs: 'רגליים', core: 'בטן' };
export const GROUP_OF: Record<MuscleId, Group> = {
  chest: 'chest', lats: 'back', upperBack: 'back', frontDelt: 'shoulders', sideDelt: 'shoulders', rearDelt: 'shoulders',
  biceps: 'arms', triceps: 'arms', forearms: 'arms', quads: 'legs', hamstrings: 'legs', glutes: 'legs', adductors: 'legs', calves: 'legs', abs: 'core',
};

/** Hard sets per muscle group (primary 1, secondary 0.5) in the 7-day window ending `weeksAgo` weeks ago. */
export function groupSets(sessions: Session[], now: number, weeksAgo = 0): Record<Group, number> {
  const end = now - weeksAgo * 7 * DAY, start = end - 7 * DAY;
  const out: Record<Group, number> = { chest: 0, back: 0, shoulders: 0, arms: 0, legs: 0, core: 0 };
  for (const s of sessions) if (s.start > start && s.start <= end) forEachSet(s, (m, load) => { out[GROUP_OF[m]] += load; });
  return out;
}

export const exName = (id: string) => EX_BY_ID[id]?.he ?? id;
