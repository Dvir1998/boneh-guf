import { EX_BY_ID } from '../content/exercises';
import type { Exercise, Place } from '../content/types';
import type { Session, SetLog, Target } from './model';

export const MAX_REPS = 25;

export interface ProgressCtx {
  place: Place;
  /** Owned dumbbells (kg per hand) — used at home. */
  dumbbells: number[];
  known?: { weight?: number; reps: number };
}

const round = (x: number, step: number) => Math.round(x / step) * step;

/** Reference body weight, used only to compare sets of the same bodyweight exercise with each other. */
export const REF_BW = 75;

/** Bodyweight exercises that can be loaded: + kg on a dip belt, or − kg of help on an assisted machine (Gravitron). */
export const LOADABLE = new Set(['pullup', 'chinup', 'dips', 'barDips']);
export const isLoadable = (ex?: Exercise | null) => !!ex && ex.track === 'reps' && LOADABLE.has(ex.id);

/**
 * Effective load of a set, for comparing sets of one exercise.
 * Assisted machines log the help, so less help = more load. Bodyweight sets log extra kg
 * (+ belt / − Gravitron) on top of the body.
 */
export function effLoad(s: SetLog, ex?: Exercise | null): number {
  const w = s.weight ?? 0;
  if (!ex) return w;
  if (ex.assist && ex.track === 'weight') return Math.max(1, REF_BW - w);
  if (ex.track === 'reps') return LOADABLE.has(ex.id) ? Math.max(1, REF_BW + w) : 0;
  return w;
}

/** Epley estimated one-rep max on the effective load. Plain bodyweight sets count reps only. */
export function e1rm(s: SetLog, ex?: Exercise | null): number {
  const L = effLoad(s, ex);
  return L > 0 ? L * (1 + s.reps / 30) : s.reps;
}

export function bestE1rm(sets: SetLog[], ex?: Exercise | null): number {
  return sets.filter((s) => s.done).reduce((m, s) => Math.max(m, e1rm(s, ex)), 0);
}

/**
 * Completed sets of one exercise per session, most recent first — what targets are built on.
 * Free movement can raise the bar but never lower it: a few casual reps say nothing about what you can do.
 * Amounts the app guessed are left out.
 */
export function exerciseHistory(sessions: Session[], id: string): SetLog[][] {
  const ex = EX_BY_ID[id];
  const kept: SetLog[][] = [];
  for (const s of [...sessions].sort((a, b) => a.start - b.start)) {
    const sets = s.exercises.filter((e) => e.exerciseId === id && !e.est).flatMap((e) => e.sets);
    if (!sets.some((x) => x.done)) continue;
    if (s.loose && kept.length && bestE1rm(sets, ex) < bestE1rm(kept[kept.length - 1], ex)) continue;
    kept.push(sets);
  }
  return kept.reverse();
}

function usesOwnedDumbbells(ex: Exercise, ctx: ProgressCtx) {
  return ctx.place === 'home' && ex.equip.includes('dumbbells') && ctx.dumbbells.length > 0;
}

/** Nearest owned weight that is ≤ w, or the lightest owned. */
function snapOwned(w: number, owned: number[]): number {
  const s = [...owned].sort((a, b) => a - b);
  const below = s.filter((x) => x <= w);
  return below.length ? below[below.length - 1] : s[0];
}

function increment(ex: Exercise, w: number, ctx: ProgressCtx): number | undefined {
  if (usesOwnedDumbbells(ex, ctx)) {
    const up = [...ctx.dumbbells].sort((a, b) => a - b).find((x) => x > w);
    return up; // undefined = no heavier dumbbell at home
  }
  if (ex.equip.includes('dumbbells')) return w + 2;
  return w + (ex.kind === 'compound' ? 2.5 : 1);
}

function decrement(ex: Exercise, w: number, ctx: ProgressCtx): number {
  if (usesOwnedDumbbells(ex, ctx)) {
    const down = [...ctx.dumbbells].sort((a, b) => b - a).find((x) => x < w);
    return down ?? w;
  }
  return Math.max(0, round(w * 0.9, ex.equip.includes('dumbbells') ? 1 : 2.5));
}

function maxedNote(ex: Exercise): string {
  const h = ex.harder ? EX_BY_ID[ex.harder] : undefined;
  return h ? `הגעת לתקרה — נסה לעבור ל"${h.he}"` : 'הגעת לתקרה — האט: 3 שניות בירידה ועצירה של שנייה';
}

/**
 * Double progression (spec §7). `history` = completed sessions of this exercise, most recent first.
 */
export function nextTarget(ex: Exercise, history: SetLog[][], ctx: ProgressCtx): Target {
  const [lo, hi] = ex.repRange;
  const last = (history.find((h) => h.some((s) => s.done)) ?? []).filter((s) => s.done);

  if (!last.length) {
    const k = ctx.known;
    if (ex.track === 'reps') return { reps: k ? Math.max(lo, Math.min(k.reps, MAX_REPS)) : lo };
    if (k?.weight) {
      const w = usesOwnedDumbbells(ex, ctx) ? snapOwned(k.weight, ctx.dumbbells) : k.weight;
      return { weight: w, reps: lo };
    }
    if (usesOwnedDumbbells(ex, ctx)) {
      return { weight: snapOwned(0, ctx.dumbbells), reps: lo, note: 'פעם ראשונה — אם קל מדי, עלה למשקולת הבאה' };
    }
    if (ex.assist) return { reps: lo, note: 'פעם ראשונה — בחר עזרה שאיתה תגיע לכ-8 חזרות (יותר משקל = קל יותר)' };
    return { reps: lo, note: `פעם ראשונה — בחר משקל שאיתו תגיע לכ-${lo + 2} חזרות` };
  }

  const minReps = Math.min(...last.map((s) => s.reps));
  const allTop = last.every((s) => s.reps >= hi);

  // Performance dropped two sessions in a row → suggest an easier week.
  const done = history.map((h) => bestE1rm(h, ex)).filter((x) => x > 0);
  const dropNote = done.length >= 3 && done[0] < done[1] && done[1] < done[2]
    ? 'הביצועים ירדו פעמיים ברצף — שקול שבוע קל (חצי סטים)' : undefined;

  if (ex.track === 'reps') {
    const addW = last[0].weight;
    if (addW !== undefined && addW < 0) {
      // Gravitron help: less help = harder.
      if (allTop) return { weight: Math.min(0, addW + 5), reps: lo, note: addW + 5 >= 0 ? '💪 בלי עזרה הפעם!' : '💪 מורידים עזרה ב-5 ק״ג!' };
      if (minReps < lo - 2) return { weight: addW - 5, reps: lo, note: 'היה קשה מדי — מוסיפים עזרה' };
      return { weight: addW, reps: Math.min(hi, Math.max(lo, minReps + 1)), note: dropNote };
    }
    if (addW !== undefined && addW > 0 && allTop) return { weight: addW + 2.5, reps: lo, note: '💪 מוסיפים משקל לחגורה!' };
    if (allTop && ex.harder) return { weight: addW, reps: Math.min(minReps + 1, MAX_REPS), note: maxedNote(ex) };
    if (minReps >= MAX_REPS) return { weight: addW, reps: MAX_REPS, note: maxedNote(ex) };
    return { weight: addW, reps: Math.max(lo, minReps + 1), note: dropNote };
  }

  const w = last[0].weight ?? 0;
  if (ex.assist) {
    // Assisted machines: less assistance = harder.
    if (allTop) return w <= 0 ? { weight: 0, reps: hi, note: maxedNote(ex) } : { weight: Math.max(0, w - 5), reps: lo, note: '💪 מורידים עזרה ב-5 ק״ג!' };
    if (minReps < lo - 2) return { weight: w + 5, reps: lo, note: 'היה קשה מדי — מוסיפים עזרה' };
    return { weight: w, reps: Math.min(hi, Math.max(lo, minReps + 1)), note: dropNote };
  }
  if (allTop) {
    const up = increment(ex, w, ctx);
    if (up !== undefined) return { weight: up, reps: lo, note: '💪 עולים במשקל!' };
    // Home, no heavier dumbbell: keep adding reps beyond the range, then harder variation/tempo.
    if (minReps >= MAX_REPS) return { weight: w, reps: MAX_REPS, note: maxedNote(ex) };
    return { weight: w, reps: minReps + 1, note: 'אין משקולת כבדה יותר — מוסיפים חזרות' };
  }
  if (minReps < lo - 2) {
    return { weight: decrement(ex, w, ctx), reps: lo, note: 'היה כבד מדי בפעם הקודמת — מורידים מעט' };
  }
  return { weight: w, reps: Math.min(hi, Math.max(lo, minReps + 1)), note: dropNote };
}
