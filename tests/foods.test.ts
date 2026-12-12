import { describe, expect, it } from 'vitest';
import { FOODS } from '../src/content/foods';

describe('food database', () => {
  it('ids are unique', () => expect(new Set(FOODS.map((x) => x.id)).size).toBe(FOODS.length));
  it.each(FOODS.map((x) => [x.he, x] as const))('%s: energy matches macros (4/4/9, alcohol 7, within 15% or 10 kcal)', (_, x) => {
    const { kcal, p, c, f } = x.per100;
    const calc = p * 4 + c * 4 + f * 9 + (x.alc ?? 0) * 7;
    expect(Math.abs(calc - kcal)).toBeLessThanOrEqual(Math.max(kcal * 0.15, 10));
    expect(p + c + f).toBeLessThanOrEqual(100.5);
    if (x.unit) expect(x.unit.g).toBeGreaterThan(0);
    for (const u of x.units ?? []) { expect(u.g).toBeGreaterThan(0); expect(u.he).toBeTruthy(); }
    if (x.cat === 'alcohol') expect(x.alc ?? -1).toBeGreaterThanOrEqual(0);
  });
  it('has a big choice, beers included', () => {
    expect(FOODS.length).toBeGreaterThanOrEqual(450);
    expect(FOODS.filter((x) => x.he.startsWith('בירה')).length).toBeGreaterThanOrEqual(12);
  });
  it('names are unique, so search results never look doubled', () => {
    expect(new Set(FOODS.map((x) => x.he)).size).toBe(FOODS.length);
  });
});

import { FOOD_BY_ID } from '../src/content/foods';
import { ideaMacros, ideasFor, MEAL_IDEAS } from '../src/content/meals';

describe('meal ideas', () => {
  it.each(MEAL_IDEAS.map((m) => [m.he, m] as const))('%s uses real foods with realistic weights', (_, m) => {
    for (const [id, g] of m.items) {
      expect(FOOD_BY_ID[id], id).toBeDefined();
      expect(g).toBeGreaterThan(0);
      expect(g).toBeLessThanOrEqual(500);
    }
    const k = ideaMacros(m).kcal;
    expect(k, 'kcal').toBeGreaterThanOrEqual(m.when.includes('snack') ? 100 : 200);
    expect(k, 'kcal').toBeLessThanOrEqual(1600);
  });
  it.each(['breakfast', 'lunch', 'dinner', 'snack'] as const)('%s has a real choice (≥12 ideas, home and out)', (w) => {
    const list = ideasFor(w);
    expect(list.length).toBeGreaterThanOrEqual(12);
    if (w !== 'snack') { expect(list.some((x) => x.out)).toBe(true); expect(list.some((x) => !x.out)).toBe(true); }
  });
  it('most ideas are protein-rich (≥20 g)', () => {
    const rich = MEAL_IDEAS.filter((m) => ideaMacros(m).p >= 20).length;
    expect(rich / MEAL_IDEAS.length).toBeGreaterThan(0.6);
  });
  it('ids are unique', () => expect(new Set(MEAL_IDEAS.map((m) => m.id)).size).toBe(MEAL_IDEAS.length));
});
