import { EX_BY_ID } from '../content/exercises';
import type { Exercise } from '../content/types';
import type { PlanItem, Session } from './model';

/** Rest between the two exercises of a superset — just enough to walk over. */
export const SUPERSET_GAP_SEC = 15;
/** A superset round trains two muscles, so a set costs less wall-clock time. */
export const MIN_PER_SET_SUPERSET = 2.2;

const muscles = (x: Exercise) => new Set([...x.primary, ...x.secondary]);

/** Two exercises can share a superset when neither one's main muscle is worked by the other. */
export function compatible(a: Exercise, b: Exercise): boolean {
  const ma = muscles(a);
  const mb = muscles(b);
  return !a.primary.some((m) => mb.has(m)) && !b.primary.some((m) => ma.has(m));
}

/**
 * Pair compatible exercises (keeping the original compound-first order as much as possible)
 * and give each pair a group number. Exercises with no partner stay as straight sets.
 */
export function pairSupersets(items: PlanItem[]): PlanItem[] {
  const left = items.map((it) => ({ ...it, group: undefined as number | undefined }));
  const out: PlanItem[] = [];
  let g = 1;
  while (left.length) {
    const a = left.shift()!;
    const j = left.findIndex((b) => compatible(EX_BY_ID[a.exerciseId], EX_BY_ID[b.exerciseId]));
    if (j < 0) { out.push(a); continue; }
    const [b] = left.splice(j, 1);
    out.push({ ...a, group: g }, { ...b, group: g });
    g++;
  }
  return out;
}

export interface Step { ei: number; si: number }

/** The first unfinished set of an exercise, or -1. */
const openSet = (s: Session, ei: number) => s.exercises[ei]?.sets.findIndex((x) => !x.done) ?? -1;

/**
 * What to do after finishing set `si` of exercise `ei`:
 * in a superset alternate to the partner, otherwise continue the same exercise, then the next one.
 */
export function nextStep(s: Session, ei: number): Step | null {
  const group = s.exercises[ei]?.group;
  if (group !== undefined) {
    const partner = s.exercises.findIndex((e, i) => i !== ei && e.group === group);
    if (partner >= 0 && openSet(s, partner) >= 0) return { ei: partner, si: openSet(s, partner) };
  }
  if (openSet(s, ei) >= 0) return { ei, si: openSet(s, ei) };
  for (let i = 0; i < s.exercises.length; i++) {
    const k = (ei + 1 + i) % s.exercises.length;
    if (openSet(s, k) >= 0) return { ei: k, si: openSet(s, k) };
  }
  return null;
}

/** True when moving from `from` to `to` is the quick hop inside a superset (no full rest). */
export function isSupersetHop(s: Session, from: number, to: Step | null): boolean {
  if (!to || to.ei === from) return false;
  const g = s.exercises[from]?.group;
  return g !== undefined && s.exercises[to.ei]?.group === g;
}

/** Letter label for a superset group: 1 → A, 2 → B … */
export const groupLabel = (g: number) => String.fromCharCode(64 + g);
