import { describe, expect, it } from 'vitest';
import { FOODS } from '../src/content/foods';

describe('food database', () => {
  it('ids are unique', () => expect(new Set(FOODS.map((x) => x.id)).size).toBe(FOODS.length));
  it.each(FOODS.map((x) => [x.he, x] as const))('%s: energy matches macros (4/4/9 within 15% or 10 kcal)', (_, x) => {
    const { kcal, p, c, f } = x.per100;
    const calc = p * 4 + c * 4 + f * 9;
    expect(Math.abs(calc - kcal)).toBeLessThanOrEqual(Math.max(kcal * 0.15, 10));
    expect(p + c + f).toBeLessThanOrEqual(100.5);
    if (x.unit) expect(x.unit.g).toBeGreaterThan(0);
  });
});

import { FOOD_BY_ID } from '../src/content/foods';
import { ideaMacros, MEAL_IDEAS } from '../src/content/meals';

describe('protein meal ideas', () => {
  it.each(MEAL_IDEAS.map((m) => [m.he, m] as const))('%s uses real foods and is high in protein', (_, m) => {
    for (const [id, g] of m.items) {
      expect(FOOD_BY_ID[id], id).toBeDefined();
      expect(g).toBeGreaterThan(0);
    }
    expect(ideaMacros(m).p).toBeGreaterThanOrEqual(20);
  });
});
