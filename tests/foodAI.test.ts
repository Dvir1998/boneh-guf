import { describe, expect, it } from 'vitest';
import { applyAnswers, totals, type PlateResult } from '../src/lib/foodAI';

const plate: PlateResult = {
  notFood: false, dish: 'שניצל עם אורז', note: '',
  items: [
    { name: 'שניצל', grams: 150, kcal: 400, p: 30, c: 20, f: 22 },
    { name: 'אורז לבן', grams: 200, kcal: 260, p: 5, c: 57, f: 0.6 },
  ],
  questions: [
    { q: 'כמה אורז?', options: [
      { label: 'כמו בתמונה', scale: [{ item: 1, factor: 1 }], extra: null },
      { label: 'כפול', scale: [{ item: 1, factor: 2 }], extra: null },
    ] },
    { q: 'טוגן בשמן עמוק?', options: [
      { label: 'כן', scale: [], extra: null },
      { label: 'במחבת עם כף שמן', scale: [], extra: { name: 'שמן', kcal: 120, p: 0, c: 0, f: 14 } },
    ] },
  ],
};

describe('plate answers', () => {
  it('unanswered questions use the best guess (first option)', () => {
    expect(totals(applyAnswers(plate, [-1, -1])).kcal).toBe(660);
  });
  it('scales the right item and adds hidden extras', () => {
    const items = applyAnswers(plate, [1, 1]);
    expect(items[1].grams).toBe(400);
    expect(items[1].kcal).toBe(520);
    expect(items[2]).toMatchObject({ name: 'שמן', kcal: 120, f: 14 });
    expect(totals(items).kcal).toBe(1040);
  });
  it('ignores answers that point at missing options or items', () => {
    const bad: PlateResult = { ...plate, questions: [{ q: 'x', options: [{ label: 'a', scale: [{ item: 9, factor: 3 }], extra: null }, { label: 'b', scale: [], extra: null }] }] };
    expect(totals(applyAnswers(bad, [5])).kcal).toBe(660);
  });
});
