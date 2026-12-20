import { EXERCISES, EX_BY_ID } from '../content/exercises';
import { AREAS } from './plan';
import { MUSCLES, MUSCLE_IDS } from '../content/muscles';
import type { Equip, Exercise, MuscleId, Place } from '../content/types';
import type { Plan, PlanItem, Profile, Session, SetLog } from './model';
import { nextTarget } from './progression';
import { consecutiveDays, readiness, weeklySets } from './recovery';
import { MIN_PER_SET_SUPERSET, pairSupersets } from './superset';

export const MIN_PER_SET = 3;
/** Quick workouts (≤15 min) run as a circuit: ~45 s of work + 30 s rest per set. */
export const MIN_PER_SET_QUICK = 1.25;
export const QUICK_REST_SEC = 30;
export const isQuick = (minutes: number) => minutes <= 15;
/** Easier versions that only beginners should get by default. */
const REGRESSIONS = ['pullupNegative', 'bandAssistedPullup'];

export interface GenInput {
  place: Place;
  minutes: number;
  profile: Profile;
  sessions: Session[];
  now: number;
  /** Build a full workout even when a light day is recommended. */
  force?: boolean;
  /** Restrict to these muscles (user picked them). */
  only?: MuscleId[];
  /** Pair exercises into supersets (more sets in the same time). */
  supersets?: boolean;
}

/** Completed sets of one exercise per session, most recent first. */
export function historyFor(sessions: Session[], exerciseId: string): SetLog[][] {
  return [...sessions]
    .sort((a, b) => b.start - a.start)
    .map((s) => s.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets))
    .filter((sets) => sets.some((x) => x.done));
}

export function equipFor(place: Place, p: Profile): Equip[] {
  return place === 'home' ? p.homeEquip : p.gymEquip;
}

export function available(place: Place, p: Profile): Exercise[] {
  const have = new Set(equipFor(place, p));
  const machines = place === 'gym' && p.gymMachines ? new Set(p.gymMachines) : null;
  return EXERCISES.filter((x) => x.places.includes(place) && x.equip.every((q) => have.has(q))
    && (!x.machine || place === 'home' || !machines || machines.has(x.machine)));
}

export function targetFor(ex: Exercise, input: Pick<GenInput, 'place' | 'profile' | 'sessions'>) {
  return nextTarget(ex, historyFor(input.sessions, ex.id), {
    place: input.place, dumbbells: input.profile.dumbbells, known: input.profile.known[ex.id],
  });
}

/** Alternatives for swapping: same primary muscle, available here, not already in the workout. */
export function alternatives(exId: string, place: Place, p: Profile, exclude: string[]): Exercise[] {
  const ex = EX_BY_ID[exId];
  return available(place, p).filter((x) => x.id !== exId && !exclude.includes(x.id) && x.primary.some((m) => ex.primary.includes(m)));
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Movement families: every regular workout should touch each one that is recovered. */
export const FAMILY: Partial<Record<MuscleId, 'push' | 'pull' | 'legs'>> = {
  chest: 'push', frontDelt: 'push', triceps: 'push',
  lats: 'pull', upperBack: 'pull', rearDelt: 'pull', biceps: 'pull',
  quads: 'legs', hamstrings: 'legs', glutes: 'legs', adductors: 'legs', calves: 'legs',
};

type Scored = { m: MuscleId; need: number; score: number };

/**
 * Pick the muscles for a regular workout: first one anchor per family (push, pull, legs —
 * a big muscle when possible), then fill any remaining slots by score. The "wide" priority
 * still decides the order and the extra slots, but it can no longer crowd out a family.
 * Short workouts (under ~27 min of sets) anchor only the two most needed families.
 */
function balanced(scored: Scored[], count: number, budget: number): Scored[] {
  const slots = Math.max(Math.min(2, scored.length), count);
  const anchorScore = (x: Scored) => x.score * (MUSCLES[x.m].big ? 1.3 : 1);
  const anchors = (['push', 'pull', 'legs'] as const)
    .map((f) => scored.filter((x) => FAMILY[x.m] === f).sort((a, b) => anchorScore(b) - anchorScore(a))[0])
    .filter((x): x is Scored => !!x)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(budget >= 9 ? 3 : 2, slots + 1));
  const rest = scored.filter((x) => !anchors.includes(x));
  return [...anchors, ...rest].slice(0, Math.max(slots, anchors.length)).sort((a, b) => b.score - a.score);
}

export function generateWorkout(input: GenInput): Plan {
  const { place, minutes, profile, sessions, now } = input;
  const ready = readiness(sessions, now);
  const weekly = weeklySets(sessions, now);
  const pool = available(place, profile);
  const quick = isQuick(minutes);
  const budget = quick ? Math.max(4, Math.floor(minutes / MIN_PER_SET_QUICK))
    : Math.max(3, Math.floor(minutes / (input.supersets ? MIN_PER_SET_SUPERSET : MIN_PER_SET)));

  // Recently used exercises get a variety penalty.
  const recent = [...sessions].sort((a, b) => b.start - a.start).slice(0, 2)
    .flatMap((s) => s.exercises.map((e) => e.exerciseId));

  const avgReady = MUSCLE_IDS.reduce((a, m) => a + ready[m], 0) / MUSCLE_IDS.length;
  const streak = consecutiveDays(sessions, now);
  if (!input.force && !input.only && (avgReady < 0.6 || streak >= 6)) {
    const abs = pool.filter((x) => x.primary.includes('abs')).slice(0, 2);
    return {
      light: true,
      note: streak >= 6
        ? `${streak} ימי אימון ברצף — הגוף גדל במנוחה. היום מומלץ יום קל: בטן, הליכה ומתיחות.`
        : 'רוב השרירים עוד מתאוששים — היום מומלץ יום קל: בטן, הליכה ומתיחות.',
      focus: [{ muscle: 'abs', reason: 'יום קל' }],
      items: abs.map((x) => ({ exerciseId: x.id, sets: 3, target: targetFor(x, input) })),
    };
  }

  const candidates = (input.only ?? MUSCLE_IDS).filter((m) => pool.some((x) => x.primary.includes(m)));
  // muscles the person chose to grow in their 90-day process get ~25% more weekly volume and come first
  const focus = new Set(profile.plan?.areas.flatMap((a) => AREAS[a].muscles) ?? []);
  const scored = candidates.map((m) => {
    const boost = focus.has(m) ? 1.25 : 1;
    const hi = Math.round(MUSCLES[m].weekly[1] * boost);
    const need = Math.max(0, hi - weekly[m]);
    const score = (need / hi + 0.05) * ready[m] * MUSCLES[m].priority * (focus.has(m) ? 1.3 : 1);
    return { m, need, score };
  }).filter((x) => input.only || ready[x.m] >= 0.5)
    .sort((a, b) => b.score - a.score);

  const count = Math.max(1, Math.min(4, quick ? Math.max(2, Math.round(budget / 3)) : Math.round(budget / 5), scored.length));
  const chosen = input.only ? scored.slice(0, Math.min(scored.length, 4)) : balanced(scored, count, budget);

  const items: PlanItem[] = [];
  const used = new Set<string>();
  let left = budget;
  const per = Math.max(2, (quick ? Math.ceil : Math.floor)(budget / Math.max(1, chosen.length)));

  for (const { m } of chosen) {
    if (left < 2) break;
    const muscleSets = Math.min(per, left);
    const exCount = muscleSets >= 5 ? 2 : 1;
    const opts = pool
      .filter((x) => x.primary.includes(m) && !used.has(x.id) && x.primary.every((p) => ready[p] >= 0.4)
        // never an exercise and its easier/harder version in the same workout
        && !(x.harder && used.has(x.harder)) && ![...used].some((u) => EX_BY_ID[u]?.harder === x.id))
      .map((x, i) => ({
        x,
        s: (x.kind === 'compound' && MUSCLES[m].big ? 2 : 0) + (profile.favorites.includes(x.id) ? 1.5 : 0)
          - (recent.includes(x.id) ? 1.2 : 0) + (x.primary.length === 1 ? 0.6 : 0)
          + (!MUSCLES[m].big && x.kind === 'isolation' ? 0.5 : 0)
          - (REGRESSIONS.includes(x.id) && profile.experience !== 'beginner' ? 1 : 0)
          + ((i * 7 + new Date(now).getDate()) % 5) * 0.05,
      }))
      .sort((a, b) => b.s - a.s)
      .filter(({ x }, i, arr) => !arr.slice(0, i).some(({ x: y }) => y.harder === x.id || x.harder === y.id))
      .slice(0, exCount);
    let remaining = muscleSets;
    opts.forEach(({ x }, i) => {
      const sets = Math.max(2, Math.min(4, i === opts.length - 1 ? remaining : Math.round(muscleSets / opts.length)));
      if (sets > left) return;
      used.add(x.id);
      items.push({ exerciseId: x.id, sets, target: targetFor(x, input) });
      remaining -= sets;
      left -= sets;
    });
  }

  items.sort((a, b) => (EX_BY_ID[a.exerciseId].kind === 'compound' ? 0 : 1) - (EX_BY_ID[b.exerciseId].kind === 'compound' ? 0 : 1));

  if (quick) {
    return {
      quickRest: QUICK_REST_SEC,
      warmup: 'חימום קצר: 30 שניות סיבובי ידיים וכתפיים ו־10 סקוואטים קלים, ומתחילים. מנוחה של 30 שניות בין סטים.',
      focus: chosen.filter(({ m }) => items.some((it) => EX_BY_ID[it.exerciseId].primary.includes(m))).map(({ m }) => ({ muscle: m, reason: `אימון מהיר · מוכנות ${pct(ready[m])}` })),
      items,
    };
  }

  return {
    warmup: place === 'gym' ? 'חימום: 5 דקות אופניים, אליפטיקל או חתירה בקצב קל, ואז סטי החימום שמופיעים ליד התרגיל הכבד הראשון.'
      : profile.homeEquip.includes('jumpRope') ? 'חימום: 3–5 דקות קפיצה בחבל בקצב נוח, ואז סט קל ראשון בתרגיל הראשון.' : undefined,
    focus: chosen.filter(({ m }) => items.some((it) => EX_BY_ID[it.exerciseId].primary.includes(m))).map(({ m, need }) => ({
      muscle: m,
      reason: `${need > 0 ? `חסרים ${Math.round(need)} סטים השבוע` : 'השלמת את היעד השבועי'} · מוכנות ${pct(ready[m])}`,
    })),
    items: input.supersets ? pairSupersets(items) : items,
  };
}
