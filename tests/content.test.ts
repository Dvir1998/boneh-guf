import { HOME_EQUIP } from '../src/screens/Onboarding';
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { EXERCISES, EX_BY_ID } from '../src/content/exercises';
import { MUSCLES, MUSCLE_IDS } from '../src/content/muscles';

const EQUIP = ['dumbbells', 'pullupBar', 'bodyweight', 'bench', 'chair', 'barbell', 'machine', 'cable', 'bands', 'kettlebell', 'jumpRope', 'abWheel', 'dipBars', 'trx'];
const HOME_KIT = HOME_EQUIP as string[];

describe('exercise content', () => {
  it('ids are unique', () => {
    expect(new Set(EXERCISES.map((x) => x.id)).size).toBe(EXERCISES.length);
  });

  it('every exercise has an embedded demo video', () => {
    expect(EXERCISES.filter((x) => !x.video).map((x) => x.id)).toEqual([]);
    for (const x of EXERCISES) expect(x.video).toMatch(/^[\w-]{11}$/);
  });

  it.each(EXERCISES.map((x) => [x.id, x] as const))('%s is complete and valid', (_, x) => {
    expect(x.primary.length).toBeGreaterThan(0);
    for (const m of [...x.primary, ...x.secondary]) expect(MUSCLES[m]).toBeDefined();
    for (const q of x.equip) expect(EQUIP).toContain(q);
    expect(x.places.length).toBeGreaterThan(0);
    expect(x.repRange[0]).toBeLessThan(x.repRange[1]);
    expect(x.steps.length).toBeGreaterThanOrEqual(3);
    expect(x.mistakes.length).toBeGreaterThanOrEqual(2);
    if (x.harder) expect(EX_BY_ID[x.harder]).toBeDefined();
    if (x.img) {
      expect(existsSync(`public/ex/${x.img}-0.webp`)).toBe(true);
      expect(existsSync(`public/ex/${x.img}-1.webp`)).toBe(true);
    }
    // home exercises must only need equipment a user can tick in the home question
    if (x.places.includes('home')) for (const q of x.equip) expect(HOME_KIT).toContain(q);
  });

  it.each(MUSCLE_IDS)('%s has at least 2 exercises at home and 2 at the gym', (m) => {
    const hits = (p: 'home' | 'gym') => EXERCISES.filter((x) => x.places.includes(p) && x.primary.includes(m)).length;
    expect(hits('home')).toBeGreaterThanOrEqual(2);
    expect(hits('gym')).toBeGreaterThanOrEqual(2);
  });
});


describe('home equipment', () => {
  it.each(['bench', 'bands', 'kettlebell', 'dipBars', 'trx', 'abWheel'] as const)('%s unlocks at least one home exercise', (q) => {
    expect(EXERCISES.some((x) => x.places.includes('home') && x.equip.includes(q))).toBe(true);
  });
  it('every home equipment option has a Hebrew label', async () => {
    const { EQUIP_HE } = await import('../src/content/muscles');
    for (const q of HOME_EQUIP) expect(EQUIP_HE[q]).toBeTruthy();
  });
});
