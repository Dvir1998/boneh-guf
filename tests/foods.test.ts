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
