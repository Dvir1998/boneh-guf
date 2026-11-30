import { describe, expect, it } from 'vitest';
import { EX_BY_ID } from '../src/content/exercises';
import { restCue, setCue } from '../src/engine/cues';
import { generateWorkout, MIN_PER_SET } from '../src/engine/generator';
import type { Profile, Session } from '../src/engine/model';
import { compatible, isSupersetHop, nextStep, pairSupersets } from '../src/engine/superset';

const NOW = new Date('2026-12-01T18:00:00').getTime();
const profile: Profile = {
  name: 'דביר', age: 28, heightCm: 165, weightKg: 65, experience: 'intermediate',
  homeEquip: ['dumbbells', 'pullupBar', 'bodyweight', 'chair'], dumbbells: [5, 7.5, 10],
  gymEquip: ['dumbbells', 'pullupBar', 'bodyweight', 'chair', 'bench', 'barbell', 'machine', 'cable'],
  known: {}, favorites: [], restSec: { compound: 120, isolation: 75 },
};
const item = (exerciseId: string) => ({ exerciseId, sets: 3, target: { reps: 10 } });

describe('supersets', () => {
  it('never pairs exercises that hit the same main muscle', () => {
    expect(compatible(EX_BY_ID.benchPress, EX_BY_ID.pushdown)).toBe(false); // bench uses triceps
    expect(compatible(EX_BY_ID.dbCurl, EX_BY_ID.hammerCurl)).toBe(false);
    expect(compatible(EX_BY_ID.lateralRaise, EX_BY_ID.dbCurl)).toBe(true);
  });

  it('pairs compatible items next to each other and leaves the rest as straight sets', () => {
    const out = pairSupersets([item('lateralRaise'), item('hammerCurl'), item('dbCurl'), item('legExtension')]);
    expect(out).toHaveLength(4);
    expect(out[0].group).toBe(out[1].group);
    expect(out[0].group).toBeDefined();
    for (const g of new Set(out.map((x) => x.group).filter((x) => x !== undefined))) {
      const [a, b] = out.filter((x) => x.group === g);
      expect(compatible(EX_BY_ID[a.exerciseId], EX_BY_ID[b.exerciseId])).toBe(true);
    }
  });

  it('a superset workout fits more sets into the same minutes', () => {
    const base = generateWorkout({ place: 'gym', minutes: 45, profile, sessions: [], now: NOW });
    const ss = generateWorkout({ place: 'gym', minutes: 45, profile, sessions: [], now: NOW, supersets: true });
    const sets = (p: typeof base) => p.items.reduce((a, b) => a + b.sets, 0);
    expect(sets(base)).toBeLessThanOrEqual(Math.floor(45 / MIN_PER_SET));
    expect(sets(ss)).toBeGreaterThan(sets(base));
    expect(ss.items.some((x) => x.group !== undefined)).toBe(true);
  });

  it('alternates between the pair, then moves on', () => {
    const mk = (doneA: number, doneB: number): Session => ({
      id: 's', start: NOW, place: 'gym',
      exercises: [
        { exerciseId: 'lateralRaise', group: 1, sets: [0, 1].map((i) => ({ reps: 10, done: i < doneA })) },
        { exerciseId: 'dbCurl', group: 1, sets: [0, 1].map((i) => ({ reps: 10, done: i < doneB })) },
        { exerciseId: 'legPress', sets: [{ reps: 10, done: false }] },
      ],
    });
    expect(nextStep(mk(1, 0), 0)).toEqual({ ei: 1, si: 0 });
    expect(isSupersetHop(mk(1, 0), 0, nextStep(mk(1, 0), 0))).toBe(true);
    expect(nextStep(mk(1, 1), 1)).toEqual({ ei: 0, si: 1 });
    expect(nextStep(mk(2, 2), 1)).toEqual({ ei: 2, si: 0 });
    expect(isSupersetHop(mk(2, 2), 1, nextStep(mk(2, 2), 1))).toBe(false);
  });

  it('straight sets continue the same exercise first', () => {
    const s: Session = { id: 's', start: NOW, place: 'gym', exercises: [
      { exerciseId: 'legPress', sets: [{ reps: 10, done: true }, { reps: 10, done: false }] },
      { exerciseId: 'dbCurl', sets: [{ reps: 10, done: false }] },
    ] };
    expect(nextStep(s, 0)).toEqual({ ei: 0, si: 1 });
  });
});

describe('voice cues', () => {
  it('speaks weight and reps in Hebrew', () => {
    expect(setCue('לחיצת חזה', 2, { weight: 22.5, reps: 8 }, 'weight')).toBe('סט 2 של לחיצת חזה. 22.5 קילו, 8 חזרות.');
    expect(setCue('מתח', 1, { reps: 6 }, 'reps')).toBe('סט 1 של מתח. 6 חזרות.');
    expect(restCue(120, 'חתירה')).toBe('מנוחה של 2 דקות. הבא: חתירה.');
    expect(restCue(75)).toBe('מנוחה של 75 שניות.');
    expect(restCue(60)).toBe('מנוחה של דקה.');
  });
});
