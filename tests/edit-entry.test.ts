import { describe, expect, it } from 'vitest';
import { rescale } from '../src/components/EditFoodEntry';

describe('editing a logged food', () => {
  const entry = { grams: 250, macros: { kcal: 250, p: 27.5, c: 8.8, f: 12.5 } };
  it('uses the food itself when we still have it', () => {
    expect(rescale(entry, 100, { per100: { kcal: 100, p: 11, c: 3.5, f: 5 } })).toEqual({ kcal: 100, p: 11, c: 3.5, f: 5 });
  });
  it('scales what was logged when the food is gone', () => {
    expect(rescale(entry, 500, null)).toEqual({ kcal: 500, p: 55, c: 17.6, f: 25 });
  });
  it('quick entries without weight keep their numbers', () => {
    const q = { grams: 0, macros: { kcal: 600, p: 30, c: 50, f: 20 } };
    expect(rescale(q, 0, null)).toEqual(q.macros);
  });
});
