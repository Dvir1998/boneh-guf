import { describe, expect, it } from 'vitest';
import { EX_BY_ID } from '../src/content/exercises';
import { generateWorkout, MIN_PER_SET } from '../src/engine/generator';
import { DAY, HOUR, type Profile, type Session } from '../src/engine/model';
import { nextTarget } from '../src/engine/progression';
import { readiness, weeklySets } from '../src/engine/recovery';

const NOW = new Date('2026-12-01T18:00:00').getTime();

const profile: Profile = {
  name: 'דביר', age: 28, heightCm: 165, weightKg: 65, experience: 'intermediate',
  homeEquip: ['dumbbells', 'pullupBar', 'bodyweight', 'chair'], dumbbells: [5, 7.5, 10],
  gymEquip: ['dumbbells', 'pullupBar', 'bodyweight', 'chair', 'bench', 'barbell', 'machine', 'cable'],
  known: {}, favorites: [], restSec: { compound: 120, isolation: 75 },
};

const done = (weight: number | undefined, reps: number, n = 3) => Array.from({ length: n }, () => ({ weight, reps, done: true }));
const session = (hoursAgo: number, exs: [string, number][]): Session => ({
  id: String(hoursAgo), start: NOW - hoursAgo * HOUR, end: NOW - hoursAgo * HOUR, place: 'gym',
  exercises: exs.map(([id, n]) => ({ exerciseId: id, sets: done(20, 10, n) })),
});

describe('recovery', () => {
  it('a fresh body is 100% ready', () => {
    expect(readiness([], NOW).chest).toBe(1);
  });
  it('chest trained 2h ago with 6 sets is not ready; recovers after 72h', () => {
    expect(readiness([session(2, [['benchPress', 6]])], NOW).chest).toBeLessThan(0.1);
    expect(readiness([session(73, [['benchPress', 6]])], NOW).chest).toBe(1);
  });
  it('weekly sets count primary 1 and secondary 0.5', () => {
    const w = weeklySets([session(24, [['benchPress', 4]])], NOW);
    expect(w.chest).toBe(4);
    expect(w.triceps).toBe(2);
  });
});

describe('generator', () => {
  it('first day (empty history) builds a full workout at home', () => {
    const p = generateWorkout({ place: 'home', minutes: 45, profile, sessions: [], now: NOW });
    expect(p.light).toBeFalsy();
    expect(p.items.length).toBeGreaterThanOrEqual(2);
    for (const it of p.items) expect(EX_BY_ID[it.exerciseId].places).toContain('home');
  });
  it('20 minutes fits the time budget and has at least one exercise', () => {
    const p = generateWorkout({ place: 'gym', minutes: 20, profile, sessions: [], now: NOW });
    const sets = p.items.reduce((a, b) => a + b.sets, 0);
    expect(p.items.length).toBeGreaterThanOrEqual(1);
    expect(sets).toBeLessThanOrEqual(Math.floor(20 / MIN_PER_SET));
  });
  it('prefers recovered muscles over ones trained yesterday', () => {
    const hist = [session(20, [['benchPress', 5], ['inclineDbPress', 4], ['latPulldown', 5], ['cableRow', 4]])];
    const p = generateWorkout({ place: 'gym', minutes: 45, profile, sessions: hist, now: NOW });
    const muscles = p.focus.map((f) => f.muscle);
    expect(muscles).not.toContain('chest');
    expect(muscles).not.toContain('lats');
  });
  it('wide-priority muscles come first on a fresh week', () => {
    const p = generateWorkout({ place: 'gym', minutes: 45, profile, sessions: [], now: NOW });
    expect(['sideDelt', 'lats', 'upperBack']).toContain(p.focus[0].muscle);
  });
  it('suggests a light day after 6 straight training days', () => {
    const hist = [1, 2, 3, 4, 5, 6].map((d) => session(d * 24 - 2, [['crunch', 1]]));
    const p = generateWorkout({ place: 'home', minutes: 45, profile, sessions: hist, now: NOW });
    expect(p.light).toBe(true);
  });
  it('home equipment only — never a gym-only exercise', () => {
    const p = generateWorkout({ place: 'home', minutes: 75, profile, sessions: [], now: NOW, force: true });
    for (const it of p.items) for (const q of EX_BY_ID[it.exerciseId].equip) expect(profile.homeEquip).toContain(q);
  });
});

describe('progression', () => {
  const home = { place: 'home' as const, dumbbells: [5, 7.5, 10] };
  const gym = { place: 'gym' as const, dumbbells: [] };

  it('top of range on all sets → weight goes up (gym compound +2.5)', () => {
    const t = nextTarget(EX_BY_ID.benchPress, [done(60, 10)], gym);
    expect(t).toMatchObject({ weight: 62.5, reps: 6 });
  });
  it('missed the top → same weight, one more rep', () => {
    const t = nextTarget(EX_BY_ID.benchPress, [[{ weight: 60, reps: 8, done: true }, { weight: 60, reps: 7, done: true }]], gym);
    expect(t).toMatchObject({ weight: 60, reps: 8 });
  });
  it('home: moves to the next dumbbell that is actually owned', () => {
    const t = nextTarget(EX_BY_ID.lateralRaise, [done(5, 20)], home);
    expect(t.weight).toBe(7.5);
  });
  it('home: no heavier dumbbell → never suggests a weight not owned, adds reps instead', () => {
    const t = nextTarget(EX_BY_ID.dbFloorPress, [done(10, 15)], home);
    expect(t.weight).toBe(10);
    expect(t.reps).toBe(16);
    const capped = nextTarget(EX_BY_ID.gobletSquat, [done(10, 25)], home);
    expect(capped.weight).toBe(10);
    expect(capped.note).toContain('סקוואט בולגרי');
  });
  it('empty history uses known numbers, snapped to owned dumbbells', () => {
    const t = nextTarget(EX_BY_ID.dbFloorPress, [], { ...home, known: { weight: 12, reps: 10 } });
    expect(t.weight).toBe(10);
  });
  it('empty history and nothing known → safe default with a note', () => {
    const t = nextTarget(EX_BY_ID.benchPress, [], gym);
    expect(t.weight).toBeUndefined();
    expect(t.note).toBeTruthy();
  });
  it('bodyweight maxed with a harder variation → suggests it', () => {
    const t = nextTarget(EX_BY_ID.pushup, [done(undefined, 25)], home);
    expect(t.note).toContain('שכיבות סמיכה עם רגליים על כיסא');
  });
  it('a very bad session lowers the weight', () => {
    const t = nextTarget(EX_BY_ID.benchPress, [done(60, 3)], gym);
    expect(t.weight).toBe(55);
  });
  it('DAY constant sanity', () => expect(DAY).toBe(24 * HOUR));
});

import { GYMS } from '../src/content/gyms';
import { MUSCLE_IDS } from '../src/content/muscles';
import { available } from '../src/engine/generator';
import { GYM_EQUIP } from '../src/screens/Onboarding';

describe('Studio Na\'im gym profile', () => {
  const naim = GYMS.find((g) => g.id === 'naim')!;
  const p = { ...profile, gymEquip: GYM_EQUIP, gymMachines: naim.machines };
  it('never offers a station that is not at Na\'im', () => {
    for (const x of available('gym', p)) if (x.machine) expect(naim.machines).toContain(x.machine);
    const ids = available('gym', p).map((x) => x.id);
    expect(ids).not.toContain('hackSquat');
    expect(ids).not.toContain('machineLateral');
    expect(ids).toContain('hipAbduction');
    expect(ids).toContain('hipAdduction');
    expect(ids).toContain('cableAdduction');
    expect(ids).toContain('assistedPullup');
  });
  it.each(MUSCLE_IDS)('%s has at least 2 options at Na\'im', (m) => {
    expect(available('gym', p).filter((x) => x.primary.includes(m)).length).toBeGreaterThanOrEqual(2);
  });
  it('full Na\'im workouts only use Na\'im machines and include a warm-up', () => {
    const plan = generateWorkout({ place: 'gym', minutes: 75, profile: p, sessions: [], now: NOW, force: true });
    expect(plan.warmup).toBeTruthy();
    for (const it of plan.items) { const m = EX_BY_ID[it.exerciseId].machine; if (m) expect(naim.machines).toContain(m); }
  });
  it('assisted machine: hitting the top lowers the assistance', () => {
    const t = nextTarget(EX_BY_ID.assistedPullup, [done(30, 12)], { place: 'gym', dumbbells: [] });
    expect(t.weight).toBe(25);
    const hard = nextTarget(EX_BY_ID.assistedPullup, [done(30, 3)], { place: 'gym', dumbbells: [] });
    expect(hard.weight).toBe(35);
  });
});

describe('balanced workouts (push / pull / legs)', () => {
  const PUSH = ['chest', 'frontDelt', 'triceps'];
  const PULL = ['lats', 'upperBack', 'rearDelt', 'biceps'];
  const LEGS = ['quads', 'hamstrings', 'glutes', 'calves'];
  const covers = (items: { exerciseId: string }[], group: string[]) =>
    items.some((it) => EX_BY_ID[it.exerciseId].primary.some((m) => group.includes(m)));
  it.each([
    ['gym', 45], ['gym', 60], ['gym', 75], ['home', 45], ['home', 60],
  ] as const)('a fresh %s workout of %i min hits push, pull and legs', (place, minutes) => {
    const p = generateWorkout({ place, minutes, profile, sessions: [], now: NOW });
    expect(covers(p.items, PUSH)).toBe(true);
    expect(covers(p.items, PULL)).toBe(true);
    expect(covers(p.items, LEGS)).toBe(true);
  });
  it('still leans wide: a back or side-delt muscle is in the focus', () => {
    const p = generateWorkout({ place: 'gym', minutes: 60, profile, sessions: [], now: NOW });
    expect(p.focus.some((f) => ['lats', 'upperBack', 'sideDelt'].includes(f.muscle))).toBe(true);
  });
  it('skips a group that is still recovering (legs trained yesterday)', () => {
    const hist = [session(20, [['squat', 5], ['romanianDeadlift', 4]])];
    const p = generateWorkout({ place: 'gym', minutes: 60, profile, sessions: hist, now: NOW });
    expect(p.items.some((it) => EX_BY_ID[it.exerciseId].primary.includes('quads'))).toBe(false);
  });
});

import { applyGym, syncGymPreset } from '../src/lib/gym';
describe('gym preset sync', () => {
  const naim = GYMS.find((g) => g.id === 'naim')!;
  const old = { ...profile, gymId: 'naim', gymMachines: naim.machines!.filter((m) => m !== 'abBench') };
  it('adds the ab bench once to an older Na\'im profile', () => {
    const p = syncGymPreset(old)!;
    expect(p.gymMachines).toContain('abBench');
    expect(syncGymPreset(p)).toBeNull();
  });
  it('does not re-add a machine the user switched off', () => {
    const p = syncGymPreset(old)!;
    const off = { ...p, gymMachines: p.gymMachines!.filter((m) => m !== 'abBench') };
    expect(syncGymPreset(off)).toBeNull();
  });
  it('a fresh Na\'im profile needs no sync; decline crunch is available there', () => {
    const p = applyGym(profile, 'naim');
    expect(syncGymPreset(p)).toBeNull();
    expect(available('gym', { ...p, gymEquip: GYM_EQUIP }).map((x) => x.id)).toContain('declineCrunch');
  });
});

describe('progressions', () => {
  it('never puts an exercise together with its easier/harder version', () => {
    const p = { ...profile, homeEquip: ['dumbbells', 'bench', 'bodyweight', 'pullupBar', 'bands'] as Profile['homeEquip'] };
    for (const exp of ['beginner', 'intermediate'] as const) for (let d = 0; d < 7; d++) {
      const plan = generateWorkout({ place: 'home', minutes: 75, profile: { ...p, experience: exp }, sessions: [], now: NOW + d * DAY });
      const ids = plan.items.map((i) => i.exerciseId);
      for (const id of ids) { const h = EX_BY_ID[id].harder; if (h) expect(ids).not.toContain(h); }
    }
  });
});

describe('quick workouts (5/10/15 min)', async () => {
  const { generateWorkout, QUICK_REST_SEC } = await import('../src/engine/generator');
  const profile = { name: 'x', age: 28, heightCm: 165, weightKg: 65, experience: 'intermediate', homeEquip: ['bodyweight', 'dumbbells', 'chair'], dumbbells: [5, 10], gymEquip: [], known: {}, favorites: [], restSec: { compound: 120, isolation: 75 } } as never;
  for (const [min, lo, hi] of [[5, 4, 4], [10, 7, 8], [15, 10, 12]] as const) {
    it(`${min} minutes → ${lo}–${hi} sets, at least 2 exercises, 30 s rest`, () => {
      const p = generateWorkout({ place: 'home', minutes: min, profile, sessions: [], now: Date.now(), force: true });
      const sets = p.items.reduce((a, b) => a + b.sets, 0);
      expect(sets).toBeGreaterThanOrEqual(lo);
      expect(sets).toBeLessThanOrEqual(hi);
      expect(p.items.length).toBeGreaterThanOrEqual(2);
      expect(p.quickRest).toBe(QUICK_REST_SEC);
      // time estimate: sets × (45 s work + 30 s rest) fits the budget
      expect((sets * 75) / 60).toBeLessThanOrEqual(min + 0.01);
    });
  }
  it('20+ minutes stay a normal workout', () => {
    const p = generateWorkout({ place: 'home', minutes: 20, profile, sessions: [], now: Date.now(), force: true });
    expect(p.quickRest).toBeUndefined();
  });
});

describe('90-day process focus areas', () => {
  it('chosen areas get more volume in the generated workout', () => {
    const count = (p: Profile, ids: string[]) => {
      let n = 0;
      for (let d = 0; d < 6; d++) {
        const plan = generateWorkout({ place: 'gym', minutes: 60, profile: p, sessions: [], now: NOW + d * 864e5 });
        n += plan.items.filter((it) => ids.some((m) => EX_BY_ID[it.exerciseId].primary.includes(m as never))).reduce((a, it) => a + it.sets, 0);
      }
      return n;
    };
    const arms = ['biceps', 'triceps'];
    const focused: Profile = { ...profile, plan: { start: '2026-12-01', aim: 'grow', areas: ['arms'], blockers: [], track: 'bulk', startKg: 70, milestones: [71, 72], unit: 'kg', checkins: [] } };
    expect(count(focused, arms)).toBeGreaterThan(count(profile, arms));
  });
});
